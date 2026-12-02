/**
 * Row Level Security tests.
 *
 * Runs the real migrations against an embedded Postgres (PGlite) with small
 * Supabase stand-ins, then acts as different users:
 *   owner    (household A, owner)
 *   partner  (household A, editor)
 *   viewer   (household A, viewer)
 *   outsider (household B, owner)
 *
 * These tests prove the policy logic. supabase/tests/rls_check.sql repeats
 * the key checks against the real Supabase project.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { beforeAll, describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')

const U = {
  owner: '11111111-1111-4111-8111-111111111111',
  partner: '22222222-2222-4222-8222-222222222222',
  viewer: '33333333-3333-4333-8333-333333333333',
  outsider: '44444444-4444-4444-8444-444444444444',
}
const H_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const H_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const DISC_A = 'dddddddd-0000-4000-8000-00000000000a'
const DISC_B = 'dddddddd-0000-4000-8000-00000000000b'

let db: PGlite

async function as<T>(user: keyof typeof U | 'anon', fn: () => Promise<T>): Promise<T> {
  if (user === 'anon') {
    await db.exec(`set role anon; select set_config('request.jwt.claims', '', false);`)
  } else {
    await db.exec(
      `set role authenticated; select set_config('request.jwt.claims', '{"sub":"${U[user]}","role":"authenticated"}', false);`,
    )
  }
  try {
    return await fn()
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`)
  }
}

async function count(sql: string): Promise<number> {
  const r = await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`)
  return r.rows[0]!.n
}

const appTables = [
  'pphh_households', 'pphh_household_members', 'pphh_household_settings', 'pphh_locations', 'pphh_platforms',
  'pphh_discs', 'pphh_disc_condition_log', 'pphh_bags', 'pphh_bag_slots', 'pphh_transactions', 'pphh_transaction_discs',
  'pphh_wishlist_items', 'pphh_inventory_audits', 'pphh_inventory_audit_items', 'pphh_saved_views', 'pphh_audit_log',
]

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(readFileSync(join(root, 'tests/supabase-stubs.sql'), 'utf8'))
  // Pretend another app already lives in this shared project
  await db.exec(`
    create table public.transactions (id int primary key, note text);
    grant select on public.transactions to anon;
    create schema private;
    create function private.is_member(x uuid) returns boolean language sql as 'select true';
  `)
  const migrations = readdirSync(join(root, 'migrations')).filter((f) => f.endsWith('.sql')).sort()
  for (const f of migrations) {
    await db.exec(readFileSync(join(root, 'migrations', f), 'utf8'))
  }

  // Seed as superuser (like running bootstrap.sql in the SQL editor)
  await db.exec(`
    insert into auth.users (id, email) values
      ('${U.owner}', 'owner@example.test'), ('${U.partner}', 'partner@example.test'),
      ('${U.viewer}', 'viewer@example.test'), ('${U.outsider}', 'outsider@example.test');
    insert into pphh_households (id, name) values ('${H_A}', 'Household A'), ('${H_B}', 'Household B');
    insert into pphh_household_members (household_id, user_id, role) values
      ('${H_A}', '${U.owner}', 'owner'), ('${H_A}', '${U.partner}', 'editor'),
      ('${H_A}', '${U.viewer}', 'viewer'), ('${H_B}', '${U.outsider}', 'owner');
    insert into pphh_household_settings (household_id) values ('${H_A}'), ('${H_B}');
    insert into pphh_discs (id, household_id, manufacturer, mold) values
      ('${DISC_A}', '${H_A}', 'Innova', 'Destroyer'), ('${DISC_B}', '${H_B}', 'Discraft', 'Zone');
    insert into pphh_mold_catalog (manufacturer, mold, type, speed, glide, turn, fade)
      values ('Innova', 'Aviar', 'putter', 2, 3, 0, 1);
    insert into storage.objects (bucket_id, name) values
      ('pphh-disc-photos', '${H_A}/${DISC_A}/a.webp'), ('pphh-disc-photos', '${H_B}/${DISC_B}/b.webp');
  `)
})

describe('sharing the project with other apps', () => {
  it('creates nothing in public without the pphh_ prefix', async () => {
    const r = await db.query<{ name: string; kind: string }>(`
      select c.relname as name, c.relkind::text as kind from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname not like 'pphh\\_%'
      union all
      select p.proname, 'function' from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
    `)
    // Only the other app's table (and its primary key index) may be unprefixed
    expect(r.rows.map((x) => x.name).sort()).toEqual(['transactions', 'transactions_pkey'])
  })

  it("leaves the other app's table and functions alone", async () => {
    const grants = await db.query<{ ok: boolean }>(`select has_table_privilege('anon', 'public.transactions', 'select') as ok`)
    expect(grants.rows[0]!.ok).toBe(true)
    const f = await db.query<{ v: boolean }>(`select private.is_member('${H_A}') as v`)
    expect(f.rows[0]!.v).toBe(true)
    const anonOnOurs = await db.query<{ ok: boolean }>(`select has_table_privilege('anon', 'public.pphh_discs', 'select') as ok`)
    expect(anonOnOurs.rows[0]!.ok).toBe(false)
  })

  it('grants the signed-in role exactly what the app needs and nothing more', async () => {
    const r = await db.query<{ table_name: string; privs: string }>(`
      select c.relname as table_name,
             coalesce(string_agg(p.priv, ',' order by p.priv) filter (where has_table_privilege('authenticated', c.oid, p.priv)), '') as privs
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p(priv)
      where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'pphh\\_%'
      group by c.relname order by c.relname`)
    const got = Object.fromEntries(r.rows.map((x) => [x.table_name, x.privs]))
    expect(Object.keys(got)).toHaveLength(17)
    for (const [table, privs] of Object.entries(got)) {
      if (table === 'pphh_audit_log') expect(privs, table).toBe('SELECT')
      else if (table === 'pphh_households' || table === 'pphh_household_settings') expect(privs, table).toBe('SELECT,UPDATE')
      else if (table === 'pphh_household_members') expect(privs, table).toBe('DELETE,INSERT,SELECT,UPDATE')
      else expect(privs, table).toBe('INSERT,SELECT,UPDATE')
    }
    // Not signed in: nothing. Backup key: everything on our tables.
    const anon = await db.query<{ n: number }>(`select count(*)::int n from pg_class c join pg_namespace s on s.oid = c.relnamespace
      where s.nspname = 'public' and c.relname like 'pphh\\_%' and c.relkind = 'r' and has_table_privilege('anon', c.oid, 'SELECT')`)
    expect(anon.rows[0]!.n).toBe(0)
    const svc = await db.query<{ n: number }>(`select count(*)::int n from pg_class c join pg_namespace s on s.oid = c.relnamespace
      where s.nspname = 'public' and c.relname like 'pphh\\_%' and c.relkind = 'r' and has_table_privilege('service_role', c.oid, 'SELECT')`)
    expect(svc.rows[0]!.n).toBe(17)
  })

  it('uses its own photo bucket', async () => {
    const b = await db.query<{ id: string }>(`select id from storage.buckets`)
    expect(b.rows.map((x) => x.id)).toEqual(['pphh-disc-photos'])
  })
})

describe('isolation between households', () => {
  it('outsider sees none of household A in any table', async () => {
    await as('outsider', async () => {
      for (const t of appTables) {
        const col = t === 'pphh_households' ? 'id' : 'household_id'
        expect(await count(`select 1 from ${t} where ${col} = '${H_A}'`), t).toBe(0)
      }
    })
  })

  it('members see their own household only', async () => {
    await as('owner', async () => {
      expect(await count('select 1 from pphh_discs')).toBe(1)
      expect(await count(`select 1 from pphh_discs where id = '${DISC_B}'`)).toBe(0)
      expect(await count('select 1 from pphh_households')).toBe(1)
    })
  })

  it('outsider cannot insert into household A', async () => {
    await as('outsider', async () => {
      await expect(
        db.query(`insert into pphh_discs (household_id, mold) values ('${H_A}', 'Sneaky')`),
      ).rejects.toThrow(/row-level security/)
    })
  })

  it('outsider cannot update household A rows (0 rows affected)', async () => {
    await as('outsider', async () => {
      const r = await db.query(`update pphh_discs set mold = 'Hacked' where id = '${DISC_A}'`)
      expect(r.affectedRows).toBe(0)
    })
    const check = await db.query<{ mold: string }>(`select mold from pphh_discs where id = '${DISC_A}'`)
    expect(check.rows[0]!.mold).toBe('Destroyer')
  })

  it('cannot link a row to another household disc (composite FK)', async () => {
    await as('outsider', async () => {
      await db.query(`insert into pphh_bags (id, household_id, name) values ('cccccccc-0000-4000-8000-00000000000b', '${H_B}', 'B bag')`)
      await expect(
        db.query(
          `insert into pphh_bag_slots (household_id, bag_id, disc_id) values ('${H_B}', 'cccccccc-0000-4000-8000-00000000000b', '${DISC_A}')`,
        ),
      ).rejects.toThrow(/foreign key/)
    })
  })

  it('anon sees and writes nothing', async () => {
    await as('anon', async () => {
      await expect(db.query('select * from pphh_discs')).rejects.toThrow(/permission denied/)
      await expect(db.query(`insert into pphh_discs (household_id) values ('${H_A}')`)).rejects.toThrow(/permission denied/)
    })
  })
})

describe('roles inside a household', () => {
  it('editor can insert and update', async () => {
    await as('partner', async () => {
      await db.query(`insert into pphh_discs (household_id, mold) values ('${H_A}', 'Buzzz')`)
      const r = await db.query(`update pphh_discs set notes = 'nice' where mold = 'Buzzz'`)
      expect(r.affectedRows).toBe(1)
    })
  })

  it('viewer can read but not write', async () => {
    await as('viewer', async () => {
      expect(await count('select 1 from pphh_discs')).toBeGreaterThan(0)
      await expect(
        db.query(`insert into pphh_discs (household_id, mold) values ('${H_A}', 'Nope')`),
      ).rejects.toThrow(/row-level security/)
      const r = await db.query(`update pphh_discs set notes = 'x' where id = '${DISC_A}'`)
      expect(r.affectedRows).toBe(0)
    })
  })

  it('nobody can hard delete app rows through the API', async () => {
    await as('owner', async () => {
      await expect(db.query(`delete from pphh_discs where id = '${DISC_A}'`)).rejects.toThrow(/permission denied/)
    })
    expect(await count(`select 1 from pphh_discs where id = '${DISC_A}'`)).toBe(1)
  })

  it('soft delete works and is logged', async () => {
    await as('owner', async () => {
      await db.query(`update pphh_discs set deleted_at = now() where mold = 'Buzzz'`)
      expect(await count(`select 1 from pphh_audit_log where table_name = 'pphh_discs' and action = 'soft_delete'`)).toBe(1)
    })
  })

  it('only owners manage members, and the last owner cannot be demoted', async () => {
    await as('partner', async () => {
      const r = await db.query(`update pphh_household_members set role = 'owner' where user_id = '${U.partner}'`)
      expect(r.affectedRows).toBe(0)
    })
    await as('owner', async () => {
      await expect(
        db.query(`update pphh_household_members set role = 'editor' where user_id = '${U.owner}'`),
      ).rejects.toThrow(/at least one owner/)
    })
  })
})

describe('triggers', () => {
  it('bumps version and updated_at on update', async () => {
    const before = await db.query<{ version: number }>(`select version from pphh_discs where id = '${DISC_A}'`)
    await as('owner', () => db.query(`update pphh_discs set color = 'Purple' where id = '${DISC_A}'`))
    const after = await db.query<{ version: number }>(`select version from pphh_discs where id = '${DISC_A}'`)
    expect(after.rows[0]!.version).toBe(before.rows[0]!.version + 1)
  })

  it('household_id is immutable', async () => {
    await expect(db.query(`update pphh_discs set household_id = '${H_B}' where id = '${DISC_A}'`)).rejects.toThrow(
      /cannot be changed/,
    )
  })

  it('audit log is readable by members and not writable by anyone', async () => {
    await as('owner', async () => {
      expect(await count('select 1 from pphh_audit_log')).toBeGreaterThan(0)
      await expect(
        db.query(`insert into pphh_audit_log (household_id, table_name, action) values ('${H_A}', 'x', 'insert')`),
      ).rejects.toThrow(/permission denied/)
      await expect(db.query(`delete from pphh_audit_log`)).rejects.toThrow(/permission denied/)
    })
  })
})

describe('mold catalog', () => {
  it('global rows readable by everyone signed in, never writable', async () => {
    await as('outsider', async () => {
      expect(await count('select 1 from pphh_mold_catalog where household_id is null')).toBe(1)
      const r = await db.query(`update pphh_mold_catalog set speed = 9 where household_id is null`)
      expect(r.affectedRows).toBe(0)
      await expect(
        db.query(`insert into pphh_mold_catalog (manufacturer, mold, type) values ('X', 'Y', 'putter')`),
      ).rejects.toThrow(/row-level security/)
    })
  })

  it('custom molds stay inside their household', async () => {
    await as('owner', () =>
      db.query(`insert into pphh_mold_catalog (household_id, manufacturer, mold, type) values ('${H_A}', 'Custom', 'One', 'midrange')`),
    )
    await as('outsider', async () => {
      expect(await count(`select 1 from pphh_mold_catalog where mold = 'One'`)).toBe(0)
    })
  })
})

describe('photo storage', () => {
  it('members see only their household folder', async () => {
    await as('owner', async () => {
      expect(await count(`select 1 from storage.objects`)).toBe(1)
    })
    await as('outsider', async () => {
      expect(await count(`select 1 from storage.objects where name like '${H_A}/%'`)).toBe(0)
    })
  })

  it('outsider cannot upload into another household folder', async () => {
    await as('outsider', async () => {
      await expect(
        db.query(`insert into storage.objects (bucket_id, name) values ('pphh-disc-photos', '${H_A}/x/evil.webp')`),
      ).rejects.toThrow(/row-level security/)
    })
  })

  it('viewer cannot upload, garbage paths are rejected', async () => {
    await as('viewer', async () => {
      await expect(
        db.query(`insert into storage.objects (bucket_id, name) values ('pphh-disc-photos', '${H_A}/x/v.webp')`),
      ).rejects.toThrow(/row-level security/)
    })
    await as('owner', async () => {
      await expect(
        db.query(`insert into storage.objects (bucket_id, name) values ('pphh-disc-photos', 'not-a-uuid/x.webp')`),
      ).rejects.toThrow(/row-level security/)
    })
  })
})
