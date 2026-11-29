// Snap or pick a pile of photos; each one becomes a draft disc to fill in
// later. Good for a table full of discs.
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { useRefreshAfterBulk } from '../../data/discOps'
import { draft, newId } from '../../domain/defaults'
import { compressPhoto, thumbPath } from '../../lib/images'
import { setCollectionState } from '../collection/collectionState'
import { DEFAULT_FILTERS } from '../../domain/filters'
import { Segmented } from '../../ui/Form'
import { useToast } from '../../ui/Toast'

export function BatchPhotos() {
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const refresh = useRefreshAfterBulk()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [intent, setIntent] = useState<'keeper' | 'flip'>('keeper')
  const [progress, setProgress] = useState<{ done: number; total: number; failed: number } | null>(null)
  const [created, setCreated] = useState(0)

  if (!canWrite) return <p>You have view-only access, so adding is turned off.</p>

  async function run(files: File[]) {
    if (!files.length) return
    const state = { done: 0, total: files.length, failed: 0 }
    setProgress({ ...state })
    let made = 0
    for (const file of files) {
      try {
        const id = newId()
        const photo = await compressPhoto(file)
        const path = `${adapter.householdId}/${id}/${newId()}.${photo.ext}`
        await adapter.photos.upload(path, photo.main)
        await adapter.photos.upload(thumbPath(path), photo.thumb)
        await adapter.upsert('discs', draft('discs', { id, is_draft: true, intent, photo_paths: [path] }))
        made++
      } catch {
        state.failed++
      }
      state.done++
      setProgress({ ...state })
    }
    await refresh()
    setCreated((c) => c + made)
    setProgress(null)
    if (input.current) input.current.value = ''
    toast({ text: state.failed ? `${made} drafts made, ${state.failed} photos failed.` : `${made} drafts made.` })
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/collection" className="muted">
            ‹ Collection
          </Link>
          <h1>Add from photos</h1>
          <p>One photo becomes one draft disc. Fill in the details later.</p>
        </div>
      </header>

      <section className="card stack">
        <div className="field">
          <label>These discs are</label>
          <Segmented
            label="Keeper or flip"
            value={intent}
            options={[
              { value: 'keeper', label: 'Keepers' },
              { value: 'flip', label: 'Flips' },
            ]}
            onChange={setIntent}
          />
        </div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => void run([...(e.target.files ?? [])])}
        />
        <button type="button" className="btn btn-primary btn-block" disabled={!!progress} onClick={() => input.current?.click()}>
          Choose photos
        </button>
        {progress && (
          <div aria-live="polite">
            <div className="progress">
              <span style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
            <p className="muted" style={{ marginTop: 6 }}>
              Shrinking and saving {progress.done} of {progress.total}...
            </p>
          </div>
        )}
        <p className="hint">Tip: shoot each disc flat, top down, on a plain background. Photos are shrunk on this phone before upload.</p>
      </section>

      {created > 0 && (
        <section className="card stack">
          <p>
            <strong>{created}</strong> draft{created === 1 ? '' : 's'} waiting for details.
          </p>
          <Link
            to="/collection"
            className="btn"
            onClick={() => setCollectionState({ filters: { ...DEFAULT_FILTERS, drafts: true }, activeViewId: null })}
          >
            Fill in drafts
          </Link>
        </section>
      )}
    </div>
  )
}
