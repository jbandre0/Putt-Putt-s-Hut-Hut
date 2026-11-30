import { useState } from 'react'
import { useReady } from '../../data/DataProvider'
import { bulkPatchDiscs, useRefreshAfterBulk } from '../../data/discOps'
import { useRows } from '../../data/hooks'
import { STATUS_LABEL } from '../../domain/discs'
import { parseTags } from '../../domain/discForm'
import { DISC_STATUSES, type Disc } from '../../domain/types'
import { Sheet } from '../../ui/Sheet'
import { useToast } from '../../ui/Toast'

type Action = 'status' | 'location' | 'intent' | 'tags' | null

export function BulkBar({
  selected,
  visible,
  onSelectAll,
  onClear,
  onDone,
}: {
  selected: Disc[]
  visible: number
  onSelectAll: () => void
  onClear: () => void
  onDone: () => void
}) {
  const { adapter } = useReady()
  const refresh = useRefreshAfterBulk()
  const locations = useRows('locations')
  const toast = useToast()
  const [action, setAction] = useState<Action>(null)
  const [tagText, setTagText] = useState('')
  const [busy, setBusy] = useState(false)
  const n = selected.length

  async function apply(label: string, patch: (d: Disc) => Partial<Disc>) {
    setBusy(true)
    try {
      const before = selected.map((d) => ({ ...d }))
      await bulkPatchDiscs(adapter, selected, patch)
      await refresh()
      setAction(null)
      onDone()
      toast({
        text: `${label} for ${n} disc${n === 1 ? '' : 's'}.`,
        action: {
          label: 'Undo',
          run: async () => {
            await bulkPatchDiscs(adapter, before, (d) => d)
            await refresh()
          },
        },
      })
    } catch (e) {
      toast({ text: `Couldn't update: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="bulk-bar" role="region" aria-label="Bulk actions">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>{n} selected</strong>
          <div className="row" style={{ gap: 4 }}>
            <button type="button" className="link-btn" onClick={n === visible ? onClear : onSelectAll}>
              {n === visible ? 'None' : `All ${visible}`}
            </button>
          </div>
        </div>
        <div className="bulk-actions">
          <button type="button" className="btn" disabled={!n || busy} onClick={() => setAction('status')}>
            Status
          </button>
          <button type="button" className="btn" disabled={!n || busy} onClick={() => setAction('location')}>
            Move
          </button>
          <button type="button" className="btn" disabled={!n || busy} onClick={() => setAction('intent')}>
            Keep/Flip
          </button>
          <button type="button" className="btn" disabled={!n || busy} onClick={() => setAction('tags')}>
            Tags
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={!n || busy}
            onClick={async () => {
              if (!confirm(`Remove ${n} disc${n === 1 ? '' : 's'} from the collection? You can undo right after.`)) return
              setBusy(true)
              const ids = selected.map((d) => d.id)
              await adapter.delete('discs', ids)
              await refresh()
              setBusy(false)
              onDone()
              toast({
                text: `${n} removed.`,
                action: {
                  label: 'Undo',
                  run: async () => {
                    await adapter.restore('discs', ids)
                    await refresh()
                  },
                },
              })
            }}
          >
            Remove
          </button>
        </div>
      </div>

      <Sheet open={action === 'status'} title={`Status for ${n}`} onClose={() => setAction(null)}>
        <div className="stack" style={{ gap: 8 }}>
          {DISC_STATUSES.map((s) => (
            <button key={s} type="button" className="btn btn-block" disabled={busy} onClick={() => apply(`Status set to ${STATUS_LABEL[s]}`, () => ({ status: s }))}>
              {STATUS_LABEL[s]}
            </button>
          ))}
          <p className="hint">To record a sale with money, use Business, Sold (it handles several discs at once).</p>
        </div>
      </Sheet>

      <Sheet open={action === 'location'} title={`Move ${n}`} onClose={() => setAction(null)}>
        <div className="stack" style={{ gap: 8 }}>
          {(locations.data ?? []).map((l) => (
            <button key={l.id} type="button" className="btn btn-block" disabled={busy} onClick={() => apply(`Moved to ${l.name}`, () => ({ location_id: l.id }))}>
              {l.name}
            </button>
          ))}
          <button type="button" className="btn btn-block" disabled={busy} onClick={() => apply('Location cleared', () => ({ location_id: null }))}>
            No location
          </button>
        </div>
      </Sheet>

      <Sheet open={action === 'intent'} title={`Keeper or flip for ${n}`} onClose={() => setAction(null)}>
        <div className="row">
          <button type="button" className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => apply('Marked keeper', () => ({ intent: 'keeper' }))}>
            Keeper
          </button>
          <button type="button" className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => apply('Marked flip', () => ({ intent: 'flip' }))}>
            Flip
          </button>
        </div>
      </Sheet>

      <Sheet open={action === 'tags'} title={`Tags for ${n}`} onClose={() => setAction(null)}>
        <div className="stack">
          <input className="input" placeholder="glow, tour series" value={tagText} onChange={(e) => setTagText(e.target.value)} aria-label="Tags" />
          <div className="row">
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1 }}
              disabled={busy || !tagText.trim()}
              onClick={() => {
                const add = parseTags(tagText)
                setTagText('')
                void apply('Tags added', (d) => ({ tags: parseTags([...d.tags, ...add].join(',')) }))
              }}
            >
              Add tags
            </button>
            <button
              type="button"
              className="btn"
              style={{ flex: 1 }}
              disabled={busy || !tagText.trim()}
              onClick={() => {
                const drop = new Set(parseTags(tagText).map((t) => t.toLowerCase()))
                setTagText('')
                void apply('Tags removed', (d) => ({ tags: d.tags.filter((t) => !drop.has(t.toLowerCase())) }))
              }}
            >
              Remove tags
            </button>
          </div>
        </div>
      </Sheet>
    </>
  )
}
