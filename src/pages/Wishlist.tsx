// The hunt list. "Hunting" items come first. "Found it" creates the disc (as
// a draft to finish), records what he paid, and keeps the wish in history.
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useCanWrite, useReady } from '../data/DataProvider'
import { useMoldIndex } from '../data/discOps'
import { useRows } from '../data/hooks'
import { saveMoney, useMoney, useMoneyRefresh } from '../data/money'
import { brandOptions, plasticFits, plasticOptions, sameBrand } from '../domain/catalog/brandSuggest'
import { findMold } from '../domain/catalog/suggest'
import { draft, newId } from '../domain/defaults'
import { centsToInput, formatCentsShort } from '../domain/money/format'
import type { Intent, WishlistItem } from '../domain/types'
import { EmptyState } from '../ui/EmptyState'
import { Field, Segmented } from '../ui/Form'
import { Icon } from '../ui/Icon'
import { MoldCombobox } from '../ui/MoldCombobox'
import { Sheet } from '../ui/Sheet'
import { SuggestInput } from '../ui/SuggestInput'
import { useToast } from '../ui/Toast'
import { cents, DateField, MoneyField, PlatformSelect, today, usePlatforms } from './business/parts'

const wishTitle = (w: WishlistItem) => [w.mold, w.plastic].filter(Boolean).join(' ') || w.manufacturer || 'Something'

function WishForm({ item, onDone }: { item: WishlistItem | 'new'; onDone: () => void }) {
  const { adapter } = useReady()
  const refresh = useMoneyRefresh()
  const index = useMoldIndex()
  const init = item === 'new' ? null : item
  const [mold, setMold] = useState(init?.mold ?? '')
  const [brand, setBrand] = useState(init?.manufacturer ?? '')
  const [plastic, setPlastic] = useState(init?.plastic ?? '')
  const [target, setTarget] = useState(centsToInput(init?.target_price_cents))
  const [priority, setPriority] = useState<WishlistItem['priority']>(init?.priority ?? 'hunting')
  const [notes, setNotes] = useState(init?.notes ?? '')
  const mine = useRows('discs').data ?? []
  function chooseBrand(b: string) {
    setBrand(b)
    if (!plasticFits(b, plastic, mine)) setPlastic('')
  }
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!mold.trim() && !brand.trim()) return
        const fields = {
          mold: mold.trim() || null,
          manufacturer: brand.trim() || null,
          plastic: plastic.trim() || null,
          target_price_cents: target.trim() ? cents(target) : null,
          priority,
          notes: notes.trim() || null,
        }
        if (item === 'new') await adapter.upsert('wishlist_items', draft('wishlist_items', fields))
        else await adapter.update('wishlist_items', item.id, fields)
        await refresh()
        onDone()
      }}
    >
      <MoldCombobox
        label="Mold"
        value={mold}
        index={index}
        autoFocus
        onChange={setMold}
        onPick={(s) => {
          setMold(s.mold)
          if (s.manufacturer) chooseBrand(s.manufacturer)
        }}
      />
      <div className="form-grid">
        <SuggestInput label="Brand" value={brand} options={brandOptions(mine)} same={sameBrand} onChange={setBrand} onPick={chooseBrand} />
        <SuggestInput label="Plastic" value={plastic} options={plasticOptions(brand, mine)} onChange={setPlastic} placeholder="Any" />
      </div>
      <MoneyField label="Would pay up to" value={target} onChange={setTarget} />
      <Field label="How badly">
        <Segmented
          label="Priority"
          value={priority}
          options={[
            { value: 'hunting', label: 'Hunting now' },
            { value: 'someday', label: 'Someday' },
          ]}
          onChange={setPriority}
        />
      </Field>
      <Field label="Notes" htmlFor="wnotes">
        <input id="wnotes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Weight, color, stamp..." />
      </Field>
      <button className="btn btn-primary">{item === 'new' ? 'Add to the list' : 'Save'}</button>
    </form>
  )
}

function FoundIt({ item, onDone }: { item: WishlistItem; onDone: () => void }) {
  usePlatforms()
  const { adapter } = useReady()
  const refresh = useMoneyRefresh()
  const money = useMoney()
  const index = useMoldIndex()
  const toast = useToast()
  const [paid, setPaid] = useState('')
  const [shipping, setShipping] = useState('')
  const [date, setDate] = useState(today())
  const [platformId, setPlatformId] = useState('')
  const [seller, setSeller] = useState('')
  const [intent, setIntent] = useState<Intent>('keeper')
  const [busy, setBusy] = useState(false)
  const p = cents(paid)
  const s = cents(shipping)
  return (
    <div className="stack">
      <p>
        Nice find. This adds <strong>{wishTitle(item)}</strong> to the collection as a draft (add color and weight later) and records what you paid.
      </p>
      <div className="form-grid">
        <MoneyField label="Paid" value={paid} onChange={setPaid} autoFocus />
        <MoneyField label="Shipping" value={shipping} onChange={setShipping} />
        <DateField value={date} onChange={setDate} />
        <Field label="Seller" htmlFor="fseller">
          <input id="fseller" className="input" value={seller} onChange={(e) => setSeller(e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      <PlatformSelect platforms={money.platforms} value={platformId} onChange={setPlatformId} />
      <Segmented
        label="Keeper or flip"
        value={intent}
        options={[
          { value: 'keeper', label: 'Keeper' },
          { value: 'flip', label: 'Flip' },
        ]}
        onChange={setIntent}
      />
      {item.target_price_cents != null && p != null && p > 0 && (
        <p className={p <= item.target_price_cents ? 'pos' : 'muted'}>
          {p <= item.target_price_cents ? `Under your ${formatCentsShort(item.target_price_cents)} target.` : `Over your ${formatCentsShort(item.target_price_cents)} target, but who's counting.`}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || p == null || s == null}
        onClick={async () => {
          setBusy(true)
          try {
            const hit = item.mold ? findMold(index, item.manufacturer, item.mold) : null
            const discId = newId()
            const source = seller.trim() || money.platformById.get(platformId)?.name || null
            const disc = draft('discs', {
              id: discId,
              mold: item.mold,
              manufacturer: item.manufacturer ?? hit?.manufacturer ?? null,
              plastic: item.plastic,
              type: hit?.type ?? null,
              speed: hit?.speed ?? null,
              glide: hit?.glide ?? null,
              turn: hit?.turn ?? null,
              fade: hit?.fade ?? null,
              intent,
              is_draft: true,
              acquired_on: date,
              acquired_source_name: source,
              notes: item.notes,
            })
            let txId: string | null = null
            if (p! > 0 || s! > 0) {
              const tx = draft('transactions', { type: 'buy', occurred_on: date, amount_cents: p!, shipping_paid_cents: s!, platform_id: platformId || null, counterparty: seller.trim() || null, notes: 'From the wishlist' })
              txId = tx.id
              await saveMoney(adapter, { tx, lines: [{ disc_id: discId, direction: 'in', allocated_cents: p! }], newDiscs: [disc] })
            } else {
              await adapter.upsert('discs', disc)
            }
            await adapter.update('wishlist_items', item.id, { status: 'acquired', acquired_disc_id: discId, acquired_transaction_id: txId })
            await refresh()
            toast({ text: `${wishTitle(item)} is in the hut.` })
            onDone()
          } catch (e) {
            toast({ text: `Couldn't save: ${(e as Error).message}` })
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? 'Saving...' : 'Add it to the collection'}
      </button>
    </div>
  )
}

export function Wishlist() {
  const items = useRows('wishlist_items')
  const canWrite = useCanWrite()
  const { adapter } = useReady()
  const refresh = useMoneyRefresh()
  const toast = useToast()
  const [editing, setEditing] = useState<WishlistItem | 'new' | null>(null)
  const [found, setFound] = useState<WishlistItem | null>(null)

  const { hunting, someday, done } = useMemo(() => {
    const all = items.data ?? []
    const wanted = all.filter((w) => w.status === 'wanted')
    return {
      hunting: wanted.filter((w) => w.priority === 'hunting'),
      someday: wanted.filter((w) => w.priority === 'someday'),
      done: all.filter((w) => w.status !== 'wanted').sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    }
  }, [items.data])

  const row = (w: WishlistItem) => (
    <div key={w.id} className="settings-row">
      <button type="button" className="link-row" style={{ flex: 1, textAlign: 'left' }} disabled={!canWrite} onClick={() => setEditing(w)}>
        <span className="disc-title">{wishTitle(w)}</span>
        <span className="disc-sub">
          {[w.manufacturer, w.target_price_cents != null ? `up to ${formatCentsShort(w.target_price_cents)}` : null, w.notes].filter(Boolean).join(' · ')}
        </span>
      </button>
      {canWrite && (
        <button type="button" className="btn btn-primary" onClick={() => setFound(w)}>
          Found it
        </button>
      )}
    </div>
  )

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <h1>Wishlist</h1>
          <p>{hunting.length} hunting · {someday.length} someday</p>
        </div>
        {canWrite && (
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            <Icon name="plus" size={18} /> Add
          </button>
        )}
      </header>

      {hunting.length + someday.length === 0 && (
        <EmptyState icon="heart" title="Wanting nothing? Impossible.">
          Add the discs you're chasing. Mark the ones you're actively hunting so they stay on top.
        </EmptyState>
      )}
      {hunting.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 4 }}>Hunting now</h2>
          {hunting.map(row)}
        </section>
      )}
      {someday.length > 0 && (
        <section className="card">
          <h2 style={{ marginBottom: 4 }}>Someday</h2>
          {someday.map(row)}
        </section>
      )}
      {done.length > 0 && (
        <details className="card">
          <summary style={{ fontWeight: 800, cursor: 'pointer' }}>Found and dropped ({done.length})</summary>
          {done.map((w) => (
            <div key={w.id} className="settings-row">
              <span>
                {wishTitle(w)} <span className="chip">{w.status === 'acquired' ? 'Found' : 'Dropped'}</span>
              </span>
              {w.acquired_disc_id ? (
                <Link to={`/collection/${w.acquired_disc_id}`}>See disc</Link>
              ) : (
                canWrite && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={async () => {
                      await adapter.update('wishlist_items', w.id, { status: 'wanted' })
                      await refresh()
                    }}
                  >
                    Want again
                  </button>
                )
              )}
            </div>
          ))}
        </details>
      )}

      <Sheet open={editing != null} title={editing === 'new' ? 'Add to the wishlist' : 'Edit wish'} onClose={() => setEditing(null)}>
        {editing && (
          <div className="stack">
            <WishForm item={editing} onDone={() => setEditing(null)} />
            {editing !== 'new' && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={async () => {
                  const w = editing
                  await adapter.update('wishlist_items', w.id, { status: 'dropped' })
                  await refresh()
                  setEditing(null)
                  toast({
                    text: 'Dropped from the list.',
                    action: { label: 'Undo', run: async () => { await adapter.update('wishlist_items', w.id, { status: 'wanted' }); await refresh() } },
                  })
                }}
              >
                Not wanted anymore
              </button>
            )}
          </div>
        )}
      </Sheet>
      <Sheet open={found != null} title="Found it" onClose={() => setFound(null)}>
        {found && <FoundIt item={found} onDone={() => setFound(null)} />}
      </Sheet>
    </div>
  )
}
