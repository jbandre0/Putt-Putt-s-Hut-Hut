// Custom molds: his own flight numbers for molds, used by autocomplete and
// import ahead of the starter catalog. New molds are also learned
// automatically when he saves a disc the catalog doesn't know.
import { useState } from 'react'
import { Link } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useRows } from '../../data/hooks'
import { useSoftDelete, useUpdate, useUpsert } from '../../data/mutations'
import { brandOptions, sameBrand } from '../../domain/catalog/brandSuggest'
import { CATALOG } from '../../domain/catalog/molds'
import { draft } from '../../domain/defaults'
import { flightLabel, TYPE_LABEL } from '../../domain/discs'
import { DISC_TYPES, type DiscType, type MoldCatalogEntry } from '../../domain/types'
import { EmptyState } from '../../ui/EmptyState'
import { Field, TextField } from '../../ui/Form'
import { SignedNumberInput } from '../../ui/SignedNumberInput'
import { Sheet } from '../../ui/Sheet'
import { SuggestInput } from '../../ui/SuggestInput'
import { useToast } from '../../ui/Toast'

type Editing = MoldCatalogEntry | 'new' | null

function MoldEditor({ mold, onDone }: { mold: MoldCatalogEntry | 'new'; onDone: () => void }) {
  const save = useUpsert('mold_catalog')
  const update = useUpdate('mold_catalog')
  const init = mold === 'new' ? null : mold
  const [manufacturer, setManufacturer] = useState(init?.manufacturer ?? '')
  const [name, setName] = useState(init?.mold ?? '')
  const [type, setType] = useState<DiscType>(init?.type ?? 'fairway')
  const [nums, setNums] = useState(['speed', 'glide', 'turn', 'fade'].map((k) => (init?.[k as 'speed'] ?? '') + ''))
  const [error, setError] = useState<string | null>(null)
  const discs = useRows('discs')

  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!name.trim()) return setError('Give the mold a name.')
        const [speed, glide, turn, fade] = nums.map((x) => (x.trim() === '' ? null : Math.round(Number(x) * 10) / 10))
        if ([speed, glide, turn, fade].some((x) => x != null && !Number.isFinite(x))) return setError('Flight numbers must be numbers.')
        const fields = { manufacturer: manufacturer.trim(), mold: name.trim(), type, speed: speed ?? null, glide: glide ?? null, turn: turn ?? null, fade: fade ?? null }
        try {
          if (mold === 'new') await save.mutateAsync(draft('mold_catalog', fields))
          else await update.mutateAsync({ id: mold.id, patch: fields })
          onDone()
        } catch (err) {
          setError(/duplicate|unique/i.test((err as Error).message) ? 'That mold is already saved.' : (err as Error).message)
        }
      }}
    >
      <SuggestInput label="Brand" value={manufacturer} options={brandOptions(discs.data ?? [])} same={sameBrand} onChange={setManufacturer} />
      <TextField label="Mold" value={name} onChange={setName} />
      <Field label="Type" htmlFor="mtype">
        <select id="mtype" className="select" value={type} onChange={(e) => setType(e.target.value as DiscType)}>
          {DISC_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </Field>
      <div className="flight-inputs">
        {['Speed', 'Glide', 'Turn', 'Fade'].map((label, i) => (
          <Field key={label} label={label} htmlFor={`mf-${i}`}>
            {i >= 2 ? (
              <SignedNumberInput
                id={`mf-${i}`}
                label={label}
                value={nums[i]!}
                onChange={(x) => setNums(nums.map((n, j) => (j === i ? x : n)))}
                defaultNegative={i === 2}
              />
            ) : (
              <input
                id={`mf-${i}`}
                className="input input-num"
                type="number"
                step="0.5"
                inputMode="decimal"
                value={nums[i]}
                onChange={(e) => setNums(nums.map((x, j) => (j === i ? e.target.value : x)))}
              />
            )}
          </Field>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <button className="btn btn-primary">{mold === 'new' ? 'Add mold' : 'Save'}</button>
    </form>
  )
}

export function Molds() {
  const molds = useRows('mold_catalog')
  const del = useSoftDelete('mold_catalog')
  const canWrite = useCanWrite()
  const toast = useToast()
  const [editing, setEditing] = useState<Editing>(null)
  const custom = (molds.data ?? []).filter((m) => m.household_id != null).sort((a, b) => a.mold.localeCompare(b.mold))

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/settings" className="muted">
            ‹ Settings
          </Link>
          <h1>Molds</h1>
          <p>
            Your own mold numbers. These beat the built-in list of {CATALOG.length} common molds when you type a mold.
          </p>
        </div>
        {canWrite && (
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            Add
          </button>
        )}
      </header>

      {custom.length === 0 ? (
        <EmptyState icon="disc" title="No custom molds yet">
          New molds you add to the collection are remembered here automatically. Add one by hand to fix numbers you disagree
          with.
        </EmptyState>
      ) : (
        <div className="card">
          {custom.map((m) => (
            <div key={m.id} className="settings-row">
              <div>
                <div style={{ fontWeight: 700 }}>
                  {m.mold} <span className="muted">{m.manufacturer}</span>
                </div>
                <div className="flight">
                  {TYPE_LABEL[m.type]} · {flightLabel(m)}
                </div>
              </div>
              {canWrite && (
                <div className="row">
                  <button type="button" className="btn" onClick={() => setEditing(m)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={async () => {
                      const undo = await del.mutateAsync([m.id])
                      toast({ text: `${m.mold} removed.`, action: { label: 'Undo', run: undo } })
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Sheet open={editing != null} title={editing === 'new' ? 'New mold' : 'Edit mold'} onClose={() => setEditing(null)}>
        {editing && <MoldEditor mold={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </div>
  )
}
