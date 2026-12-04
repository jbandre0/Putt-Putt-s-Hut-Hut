import { useState } from 'react'
import { Link } from 'react-router'
import { getThemeChoice, setThemeChoice, type ThemeChoice } from '../app/theme'
import { APP } from '../config'
import { useCanWrite, useData, useReady } from '../data/DataProvider'
import { useInvalidateAll, useMembers, useRows, useSettings, useUpdateSettings } from '../data/hooks'
import { setWelcomeSeen } from './Welcome'
import { generateSeed, SEED_TAG } from '../domain/seed/generate'
import { loadMoneyFixture, removeMoneyFixture } from '../data/money'
import { Icon } from '../ui/Icon'
import { BackupStatus } from '../ui/BackupStatus'
import { OfflineCopyStatus } from '../ui/OfflineCopyStatus'

const TESTING_KEY = 'pphh.testing'

function testingUnlocked(): boolean {
  if (import.meta.env.DEV) return true
  try {
    return localStorage.getItem(TESTING_KEY) === '1'
  } catch {
    return false
  }
}

function ThemePicker() {
  const [choice, setChoice] = useState<ThemeChoice>(getThemeChoice())
  const pick = (c: ThemeChoice) => {
    setChoice(c)
    setThemeChoice(c)
  }
  return (
    <div className="segmented" role="group" aria-label="Theme">
      {(['dark', 'light', 'system'] as const).map((c) => (
        <button key={c} type="button" aria-pressed={choice === c} onClick={() => pick(c)}>
          {c === 'system' ? 'Auto' : c[0]!.toUpperCase() + c.slice(1)}
        </button>
      ))}
    </div>
  )
}

function PasswordChange() {
  const { changePassword } = useData()
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  if (!open) {
    return (
      <button className="btn" type="button" onClick={() => setOpen(true)}>
        Change password
      </button>
    )
  }
  return (
    <form
      className="stack"
      style={{ width: '100%', gap: 10 }}
      onSubmit={async (e) => {
        e.preventDefault()
        if (pw.length < 10) return setMsg('Use at least 10 characters.')
        setBusy(true)
        try {
          await changePassword(pw)
          setMsg('Password updated.')
          setPw('')
          setOpen(false)
        } catch (err) {
          setMsg(String((err as Error).message))
        } finally {
          setBusy(false)
        }
      }}
    >
      <div className="field">
        <label htmlFor="newpw">New password</label>
        <input
          id="newpw"
          className="input"
          type="password"
          autoComplete="new-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
        />
      </div>
      {msg && <p className="muted">{msg}</p>}
      <button className="btn btn-primary" disabled={busy}>
        Save password
      </button>
    </form>
  )
}

function TestingTools() {
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const invalidate = useInvalidateAll()
  const discs = useRows('discs')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const seeded = (discs.data ?? []).filter((d) => d.tags.includes(SEED_TAG)).length

  async function run(label: string, fn: () => Promise<string>) {
    setBusy(true)
    setStatus(`${label}...`)
    const t0 = performance.now()
    try {
      const msg = await fn()
      setStatus(`${msg} (${((performance.now() - t0) / 1000).toFixed(1)}s)`)
      await invalidate()
    } catch (e) {
      setStatus(`Failed: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card settings-section">
      <h2>Testing tools</h2>
      <p className="muted" style={{ marginBottom: 12 }}>
        Fake discs for speed testing. Every one is tagged "{SEED_TAG}" so they can be removed cleanly. Currently{' '}
        {seeded} test discs.
      </p>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <button
          className="btn"
          disabled={busy || !canWrite}
          onClick={() =>
            run('Generating 500 test discs', async () => {
              const seed = generateSeed(500, Date.now() % 100000)
              await adapter.upsert('locations', seed.locations)
              await adapter.upsert('discs', seed.discs)
              return 'Added 500 test discs'
            })
          }
        >
          Add 500 test discs
        </button>
        <button
          className="btn btn-danger"
          disabled={busy || !canWrite || seeded === 0}
          onClick={() =>
            run('Removing test data', async () => {
              const all = await adapter.list('discs')
              const ids = all.filter((d) => d.tags.includes(SEED_TAG)).map((d) => d.id)
              await adapter.delete('discs', ids)
              const locs = (await adapter.list('locations')).filter((l) => l.name.endsWith('(test)'))
              await adapter.delete('locations', locs.map((l) => l.id))
              return `Removed ${ids.length} test discs`
            })
          }
        >
          Remove test data
        </button>
      </div>
      <div className="row" style={{ flexWrap: 'wrap', marginTop: 10 }}>
        <button className="btn" disabled={busy || !canWrite} onClick={() => run('Loading the money example', async () => { await loadMoneyFixture(adapter); return 'Loaded 15 transactions (Sep to Nov 2026). All time should show profit $19.81' })}>
          Load money example
        </button>
        <button className="btn btn-danger" disabled={busy || !canWrite} onClick={() => run('Removing the money example', async () => `Removed ${await removeMoneyFixture(adapter)} transactions`)}>
          Remove money example
        </button>
      </div>
      {status && (
        <p className="muted" style={{ marginTop: 10 }} aria-live="polite">
          {status}
        </p>
      )}
    </section>
  )
}

function WelcomeSettings() {
  const { session } = useReady()
  const settings = useSettings()
  const update = useUpdateSettings()
  const canWrite = useCanWrite()
  const [note, setNote] = useState<string | null>(null)
  const isOwner = session.role === 'owner'
  return (
    <section className="card settings-section">
      <h2>Welcome screen</h2>
      {isOwner && canWrite && settings.data && (
        <div className="field" style={{ marginBottom: 10 }}>
          <label htmlFor="wnote">Welcome note</label>
          <textarea
            id="wnote"
            className="input textarea"
            rows={5}
            value={note ?? settings.data.welcome_note ?? ''}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Merry Christmas! ..."
          />
          <button
            type="button"
            className="btn"
            disabled={note == null}
            onClick={async () => {
              await update.mutateAsync({ welcome_note: note?.trim() || null })
              setNote(null)
            }}
          >
            Save note
          </button>
        </div>
      )}
      <div className="settings-row">
        <span className="muted">Show the welcome screen again next time</span>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setWelcomeSeen(session.userId, false)
            location.reload()
          }}
        >
          Show it
        </button>
      </div>
    </section>
  )
}

export function Settings() {
  const { session } = useReady()
  const { mode, signOut } = useData()
  const members = useMembers()
  const [taps, setTaps] = useState(0)
  const [testing, setTesting] = useState(testingUnlocked())

  return (
    <div className="stack">
      <header className="page-header">
        <h1>Settings</h1>
      </header>

      <section className="card settings-section">
        <h2>Appearance</h2>
        <div className="settings-row">
          <span>Theme</span>
          <ThemePicker />
        </div>
      </section>

      <section className="card settings-section">
        <h2>Account</h2>
        {mode === 'local' ? (
          <p className="notice">
            Running on this device only. Data is saved in this browser and nothing is synced. Connect Supabase to sign
            in and share with the household.
          </p>
        ) : (
          <>
            <div className="settings-row">
              <span className="muted">Signed in as</span>
              <span>{session.email}</span>
            </div>
            <div className="settings-row">
              <span className="muted">Role</span>
              <span className="chip">{session.role}</span>
            </div>
            <div className="settings-row">
              <PasswordChange />
            </div>
            <div className="settings-row">
              <button className="btn" type="button" onClick={() => signOut()}>
                Sign out
              </button>
            </div>
          </>
        )}
      </section>

      <section className="card settings-section more-list">
        <h2>Collection</h2>
        <Link to="/settings/locations">
          <Icon name="pin" />
          Locations
        </Link>
        <Link to="/settings/molds">
          <Icon name="disc" />
          Molds
        </Link>
        <Link to="/settings/business">
          <Icon name="dollar" />
          Platforms, fees and the summary card
        </Link>
      </section>

      <section className="card settings-section more-list">
        <h2>Backup</h2>
        <BackupStatus />
        <Link to="/settings/backup">
          <Icon name="stack" />
          Backup, restore and export
        </Link>
      </section>

      {mode === 'supabase' && (
        <section className="card settings-section">
          <h2>Offline copy</h2>
          <OfflineCopyStatus />
        </section>
      )}

      {mode === 'supabase' && (
        <section className="card settings-section">
          <h2>Household</h2>
          {(members.data ?? []).map((m) => (
            <div key={m.user_id} className="settings-row">
              <span>{m.display_name ?? 'Member'}</span>
              <span className="chip">{m.role}</span>
            </div>
          ))}
        </section>
      )}

      <WelcomeSettings />

      {testing && <TestingTools />}

      <p
        className="faint"
        style={{ textAlign: 'center', padding: 8, userSelect: 'none' }}
        onClick={() => {
          const n = taps + 1
          setTaps(n)
          if (n >= 5 && !testing) {
            try {
              localStorage.setItem(TESTING_KEY, '1')
            } catch {
              // ignore
            }
            setTesting(true)
          }
        }}
      >
        {APP.name} v{APP.version}
      </p>
    </div>
  )
}
