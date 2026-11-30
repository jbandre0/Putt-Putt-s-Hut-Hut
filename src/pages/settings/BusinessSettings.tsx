// Platform fee presets (only prefill a sale, never rewrite history), the
// stale listing threshold, and the summary card's name.
import { useState } from 'react'
import { Link } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useSettings, useUpdateSettings } from '../../data/hooks'
import { useMoney, useMoneyRefresh } from '../../data/money'
import { useReady } from '../../data/DataProvider'
import { draft } from '../../domain/defaults'
import { bpsToPercent, percentToBps } from '../../domain/money/business'
import { centsToInput, formatCents } from '../../domain/money/format'
import type { Platform } from '../../domain/types'
import { Field } from '../../ui/Form'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'
import { cents, MoneyField, usePlatforms } from '../business/parts'

function PlatformEditor({ platform, onDone }: { platform: Platform | 'new'; onDone: () => void }) {
  const { adapter } = useReady()
  const refresh = useMoneyRefresh()
  const init = platform === 'new' ? null : platform
  const [name, setName] = useState(init?.name ?? '')
  const [pct, setPct] = useState(init ? bpsToPercent(init.fee_bps) : '')
  const [fixed, setFixed] = useState(init ? centsToInput(init.fee_fixed_cents) : '')
  const [active, setActive] = useState(init?.is_active ?? true)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const bps = percentToBps(pct)
        const fx = cents(fixed)
        if (!name.trim()) return setError('Give it a name.')
        if (bps == null) return setError('Percent should be between 0 and 100.')
        if (fx == null) return setError('Fixed fee should be a dollar amount.')
        const fields = { name: name.trim(), fee_bps: bps, fee_fixed_cents: fx, is_active: active }
        if (platform === 'new') await adapter.upsert('platforms', draft('platforms', fields))
        else await adapter.update('platforms', platform.id, fields)
        await refresh()
        onDone()
      }}
    >
      <Field label="Name" htmlFor="pname">
        <input id="pname" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="eBay, a Facebook group, disc swap..." />
      </Field>
      <div className="form-grid">
        <Field label="Fee percent" htmlFor="ppct" hint="Of price plus shipping collected">
          <input id="ppct" className="input" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="0" />
        </Field>
        <MoneyField label="Fixed fee per sale" value={fixed} onChange={setFixed} />
      </div>
      <label className="row" style={{ minHeight: 44 }}>
        <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} style={{ width: 22, height: 22 }} />
        Show in the platform list
      </label>
      {error && <p className="error">{error}</p>}
      <p className="hint">Fees change. This only fills in the fee on new sales; what you actually paid is saved on each sale, so old sales never change.</p>
      <button className="btn btn-primary">{platform === 'new' ? 'Add platform' : 'Save'}</button>
    </form>
  )
}

export function BusinessSettings() {
  usePlatforms()
  const money = useMoney()
  const settings = useSettings()
  const update = useUpdateSettings()
  const canWrite = useCanWrite()
  const toast = useToast()
  const [editing, setEditing] = useState<Platform | 'new' | null>(null)
  const [stale, setStale] = useState<string | null>(null)
  const [cardName, setCardName] = useState<string | null>(null)
  const s = settings.data

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/settings" className="muted">
            ‹ Settings
          </Link>
          <h1>Business settings</h1>
        </div>
      </header>

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <h2>Platforms and fees</h2>
          {canWrite && (
            <button type="button" className="btn" onClick={() => setEditing('new')}>
              Add
            </button>
          )}
        </div>
        {money.platforms.map((p) => (
          <button key={p.id} type="button" className="settings-row link-row" disabled={!canWrite} onClick={() => setEditing(p)}>
            <span>
              {p.name}
              {!p.is_active && <span className="faint"> (hidden)</span>}
            </span>
            <span className={p.fee_bps || p.fee_fixed_cents ? '' : 'faint'}>
              {p.fee_bps || p.fee_fixed_cents ? `${bpsToPercent(p.fee_bps)}%${p.fee_fixed_cents ? ` + ${formatCents(p.fee_fixed_cents)}` : ''}` : 'No fee set'}
            </span>
          </button>
        ))}
      </section>

      {s && (
        <section className="card form-grid">
          <Field label="Listing counts as stale after (days)" htmlFor="stale" className="span-2">
            <input id="stale" className="input" type="number" inputMode="numeric" disabled={!canWrite} value={stale ?? String(s.stale_listing_days)} onChange={(e) => setStale(e.target.value)} />
          </Field>
          <Field label="Name of the summary card" htmlFor="cardname" className="span-2" hint="Shown at the top of the Business page">
            <input id="cardname" className="input" disabled={!canWrite} value={cardName ?? s.summary_card_name} onChange={(e) => setCardName(e.target.value)} />
          </Field>
          {canWrite && (
            <button
              type="button"
              className="btn btn-primary span-2"
              disabled={stale == null && cardName == null}
              onClick={async () => {
                const days = Number(stale ?? s.stale_listing_days)
                if (!Number.isInteger(days) || days < 1 || days > 365) return toast({ text: 'Stale days should be 1 to 365.' })
                await update.mutateAsync({ stale_listing_days: days, summary_card_name: (cardName ?? s.summary_card_name).trim() || 'The Rundown' })
                setStale(null)
                setCardName(null)
                toast({ text: 'Saved.' })
              }}
            >
              Save
            </button>
          )}
        </section>
      )}

      <Sheet open={editing != null} title={editing === 'new' ? 'New platform' : 'Edit platform'} onClose={() => setEditing(null)}>
        {editing && <PlatformEditor platform={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
