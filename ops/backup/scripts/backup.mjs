// Nightly backup for Putt Putt's Hut Hut. Runs in a PRIVATE repo's GitHub
// Actions with the Supabase service key from that repo's secrets.
//
//   data/<table>.json        every row of every table (stable order, easy diffs)
//   data/pphh-backup.json    a file the app restores directly (Settings > Backup)
//   photos/<path>            every photo file (new ones downloaded each night)
//   data/last-run.txt        a timestamp, so there is a commit every day
//
// It also reads every table and updates "last backup" in the app, which is
// real database activity and doubles as the keep-alive.
//
// Needs Node 20+ (global fetch). No dependencies.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const URL_ = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '')
const KEY = process.env.SUPABASE_SERVICE_KEY ?? ''
const OUT = process.env.BACKUP_DIR ?? '.'
const BUCKET = 'pphh-disc-photos'
// The Supabase project is shared with other apps: this app's tables are
// prefixed in the database. Files and the restore bundle use the short names.
const DB = (t) => `pphh_${t}`
const PAGE = 1000

if (!URL_ || !KEY) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_KEY (repo secrets).')
  process.exit(1)
}

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` }

// App tables in foreign-key order (matches src/domain/types.ts TABLE_ORDER)
const APP_TABLES = [
  'locations', 'platforms', 'mold_catalog', 'discs', 'disc_condition_log', 'bags', 'bag_slots',
  'transactions', 'transaction_discs', 'wishlist_items', 'inventory_audits', 'inventory_audit_items', 'saved_views',
]
const ALL_TABLES = ['households', 'household_members', 'household_settings', ...APP_TABLES, 'audit_log']
const ORDER = { household_members: 'household_id,user_id', household_settings: 'household_id', audit_log: 'id' }

async function http(path, init = {}) {
  const res = await fetch(`${URL_}${path}`, { ...init, headers: { ...headers, ...(init.headers ?? {}) } })
  if (!res.ok) throw new Error(`${init.method ?? 'GET'} ${path} -> ${res.status} ${await res.text()}`)
  return res
}

async function readTable(table) {
  const rows = []
  for (let offset = 0; ; offset += PAGE) {
    const order = ORDER[table] ?? 'id'
    const res = await http(`/rest/v1/${DB(table)}?select=*&order=${order}&limit=${PAGE}&offset=${offset}`)
    const page = await res.json()
    rows.push(...page)
    if (page.length < PAGE) break
  }
  return rows
}

async function writeJson(rel, value) {
  const p = join(OUT, rel)
  await mkdir(dirname(p), { recursive: true })
  await writeFile(p, `${JSON.stringify(value, null, 1)}\n`)
}

async function exists(p) {
  try {
    await stat(p)
    return true
  } catch {
    return false
  }
}

/** Every object path in the photo bucket (walks folders). */
async function listObjects(prefix = '') {
  const out = []
  for (let offset = 0; ; offset += 100) {
    const res = await http(`/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix, limit: 100, offset, sortBy: { column: 'name', order: 'asc' } }),
    })
    const items = await res.json()
    for (const it of items) {
      const path = prefix ? `${prefix}/${it.name}` : it.name
      if (it.id == null) out.push(...(await listObjects(path))) // a folder
      else out.push(path)
    }
    if (items.length < 100) break
  }
  return out
}

async function main() {
  const started = new Date().toISOString()
  const data = {}
  for (const t of ALL_TABLES) {
    data[t] = await readTable(t)
    await writeJson(`data/${t}.json`, data[t])
    console.log(`${t}: ${data[t].length} rows`)
  }

  // One restorable bundle per household (normally exactly one)
  for (const h of data.households) {
    const settings = data.household_settings.find((s) => s.household_id === h.id) ?? null
    const tables = {}
    for (const t of APP_TABLES) tables[t] = data[t].filter((r) => r.household_id === h.id)
    const bundle = {
      format: 'putt-putts-hut-hut',
      schemaVersion: 1,
      exportedAt: started,
      sourceHouseholdId: h.id,
      settings,
      tables,
    }
    const name = data.households.length === 1 ? 'data/pphh-backup.json' : `data/pphh-backup-${h.id}.json`
    await writeJson(name, bundle)
  }

  // Photos: download anything not already in the repo (paths are unique, files never change)
  let fetched = 0
  let failed = 0
  const paths = await listObjects()
  for (const p of paths) {
    const local = join(OUT, 'photos', p)
    if (await exists(local)) continue
    try {
      const res = await http(`/storage/v1/object/${BUCKET}/${p.split('/').map(encodeURIComponent).join('/')}`)
      await mkdir(dirname(local), { recursive: true })
      await writeFile(local, Buffer.from(await res.arrayBuffer()))
      fetched++
    } catch (e) {
      failed++
      console.error(`photo ${p}: ${e.message}`)
    }
  }
  console.log(`photos: ${paths.length} in storage, ${fetched} new, ${failed} failed`)

  // Tell the app a backup happened (also a real write: keep-alive)
  for (const h of data.households) {
    await http(`/rest/v1/${DB('household_settings')}?household_id=eq.${h.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ last_backup_at: started }),
    })
  }

  await mkdir(join(OUT, 'data'), { recursive: true })
  await writeFile(join(OUT, 'data', 'last-run.txt'), `${started}\n`)
  if (failed) {
    console.error(`${failed} photos failed to download`)
    process.exitCode = 1
  }
}

main().catch(async (e) => {
  console.error(e)
  try {
    const prev = await readFile(join(OUT, 'data', 'last-run.txt'), 'utf8')
    console.error(`Last good run: ${prev.trim()}`)
  } catch {
    // first run
  }
  process.exit(1)
})
