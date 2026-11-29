import { useQueryClient } from '@tanstack/react-query'
import { strToU8, unzipSync, zipSync } from 'fflate'
import Papa from 'papaparse'
import { useState } from 'react'
import { Link } from 'react-router'
import { validateBundle, type ExportBundle } from '../../data/adapter'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { useRows, useSettings, useUpdateSettings } from '../../data/hooks'
import { todayIso } from '../../domain/defaults'
import { collectionRows, COLLECTION_HEADERS } from '../../domain/export/collectionCsv'
import { TABLE_ORDER } from '../../domain/types'
import { thumbPath } from '../../lib/images'
import { saveFile } from '../../lib/download'
import { useToast } from '../../ui/Toast'

function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null
  return Math.floor((Date.now() - new Date(iso).getTime()) / 864e5)
}

export function BackupStatus({ compact = false }: { compact?: boolean }) {
  const settings = useSettings()
  const days = daysSince(settings.data?.last_backup_at)
  const stale = days == null || days > 14
  if (settings.isLoading) return null
  if (compact && !stale) return null
  return (
    <Link to="/settings/backup" className={`backup-status ${stale ? 'stale' : ''}`}>
      <strong>
        {days == null ? 'Never backed up' : days === 0 ? 'Backed up today' : `Last backup ${days} day${days === 1 ? '' : 's'} ago`}
      </strong>
      {stale && <span>Tap to save a copy</span>}
    </Link>
  )
}

export function Backup() {
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const toast = useToast()
  const qc = useQueryClient()
  const discs = useRows('discs')
  const locations = useRows('locations')
  const updateSettings = useUpdateSettings()
  const [busy, setBusy] = useState<string | null>(null)
  const [pending, setPending] = useState<ExportBundle | null>(null)

  async function step<T>(label: string, fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(label)
    try {
      return await fn()
    } catch (e) {
      toast({ text: `${label.replace(/\.\.\.$/, '')} failed: ${(e as Error).message}` })
      return undefined
    } finally {
      setBusy(null)
    }
  }

  async function exportJson() {
    await step('Building backup...', async () => {
      const bundle = await adapter.exportAll()
      const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' })
      await saveFile(blob, `pphh-backup-${todayIso()}.json`)
      if (canWrite) await updateSettings.mutateAsync({ last_backup_at: new Date().toISOString() })
      const n = Object.values(bundle.tables).reduce((s, rows) => s + rows.length, 0)
      toast({ text: `Backup saved: ${n} records.` })
    })
  }

  async function exportPhotos() {
    await step('Collecting photos...', async () => {
      const all = await adapter.list('discs', { includeDeleted: true })
      const paths = [...new Set(all.flatMap((d) => d.photo_paths.flatMap((p) => [p, thumbPath(p)])))]
      if (!paths.length) {
        toast({ text: 'No photos to back up yet.' })
        return
      }
      const files: Record<string, Uint8Array> = {}
      let missing = 0
      for (const [i, p] of paths.entries()) {
        setBusy(`Collecting photos ${i + 1} of ${paths.length}...`)
        try {
          const res = await fetch(await adapter.photos.url(p))
          if (!res.ok) throw new Error(String(res.status))
          files[p] = new Uint8Array(await res.arrayBuffer())
        } catch {
          missing++
        }
      }
      files['README.txt'] = strToU8("Photos from Putt Putt's Hut Hut. Restore them from Settings > Backup > Restore photos.\n")
      // Photos are already compressed, so store them without zipping again.
      const zipped = zipSync(files, { level: 0 })
      await saveFile(new Blob([zipped as BlobPart], { type: 'application/zip' }), `pphh-photos-${todayIso()}.zip`)
      toast({ text: missing ? `Photos saved. ${missing} could not be fetched.` : `${paths.length} photo files saved.` })
    })
  }

  async function exportCsv() {
    const rows = collectionRows(discs.data ?? [], locations.data ?? [])
    const csv = Papa.unparse({ fields: [...COLLECTION_HEADERS], data: rows })
    await saveFile(new Blob([csv], { type: 'text/csv' }), `pphh-collection-${todayIso()}.csv`)
  }

  async function restore(mode: 'merge' | 'replace') {
    if (!pending) return
    if (mode === 'replace' && !confirm('Replace everything? Anything not in this backup will be removed (it stays in history).')) return
    await step('Restoring...', async () => {
      const report = await adapter.importAll(pending, { mode })
      // The file he restored from is itself a backup, so count it.
      const prev = (await adapter.getSettings()).last_backup_at
      if (!prev || prev < pending.exportedAt) await adapter.updateSettings({ last_backup_at: pending.exportedAt })
      await qc.invalidateQueries()
      setPending(null)
      toast({ text: `Restored. ${report.inserted} added, ${report.updated} updated${report.softDeleted ? `, ${report.softDeleted} removed` : ''}.` })
    })
  }

  async function restorePhotos(file: File) {
    await step('Restoring photos...', async () => {
      const entries = unzipSync(new Uint8Array(await file.arrayBuffer()))
      const names = Object.keys(entries).filter((n) => /\.(webp|jpe?g)$/i.test(n))
      for (const [i, name] of names.entries()) {
        setBusy(`Restoring photos ${i + 1} of ${names.length}...`)
        // Paths start with the old household id. Put them under this one.
        const rest = name.split('/').slice(1).join('/')
        const type = /\.webp$/i.test(name) ? 'image/webp' : 'image/jpeg'
        await adapter.photos.upload(`${adapter.householdId}/${rest}`, new Blob([entries[name]! as BlobPart], { type }))
      }
      await qc.invalidateQueries({ queryKey: ['photo-url'] })
      toast({ text: `${names.length} photo files restored.` })
    })
  }

  const counts = pending ? TABLE_ORDER.map((t) => [t, pending.tables[t]?.length ?? 0] as const).filter(([, n]) => n > 0) : []

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/settings" className="muted">
            ‹ Settings
          </Link>
          <h1>Backup and restore</h1>
          <p>Keep a copy somewhere safe, like iCloud Drive or a computer.</p>
        </div>
      </header>

      <BackupStatus />

      <section className="card stack" style={{ gap: 10 }}>
        <h2>Save a copy</h2>
        <button type="button" className="btn btn-primary btn-block" disabled={!!busy} onClick={exportJson}>
          Full backup (JSON)
        </button>
        <p className="hint">Every disc, bag, transaction, setting and their history. This is the one that restores everything except photos.</p>
        <button type="button" className="btn btn-block" disabled={!!busy} onClick={exportPhotos}>
          Photos (.zip)
        </button>
        <p className="hint">All photo files. Large, so best done on Wi-Fi or a computer.</p>
        <button type="button" className="btn btn-block" disabled={!!busy || !discs.data?.length} onClick={exportCsv}>
          Collection spreadsheet (CSV)
        </button>
        <p className="hint">Opens in Excel, Numbers or Google Sheets. Can be imported back.</p>
      </section>

      {canWrite && (
        <section className="card stack" style={{ gap: 10 }}>
          <h2>Restore</h2>
          <label className="btn btn-block">
            Choose a backup (JSON)
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (!f) return
                try {
                  setPending(validateBundle(JSON.parse(await f.text())))
                } catch (err) {
                  toast({ text: (err as Error).message.includes('JSON') ? "That file isn't readable JSON." : (err as Error).message })
                }
              }}
            />
          </label>
          {pending && (
            <div className="notice stack" style={{ gap: 8 }}>
              <strong>Backup from {new Date(pending.exportedAt).toLocaleString()}</strong>
              <span>{counts.map(([t, n]) => `${n} ${t.replace(/_/g, ' ')}`).join(', ')}</span>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <button type="button" className="btn" style={{ flex: 1 }} disabled={!!busy} onClick={() => restore('merge')}>
                  Merge in
                </button>
                <button type="button" className="btn btn-danger" style={{ flex: 1 }} disabled={!!busy} onClick={() => restore('replace')}>
                  Replace everything
                </button>
              </div>
              <span className="hint">Merge adds and updates. Replace also removes anything not in the backup.</span>
            </div>
          )}
          <label className="btn btn-block">
            Restore photos (.zip)
            <input
              type="file"
              accept="application/zip,.zip"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void restorePhotos(f)
              }}
            />
          </label>
        </section>
      )}

      {busy && (
        <p className="muted pulse" aria-live="polite">
          {busy}
        </p>
      )}
    </div>
  )
}
