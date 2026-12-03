// Fast entry for hundreds of discs. Brand, plastic, keeper or flip, condition
// and location carry over between discs. Enter saves and starts the next one.
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { saveNewDiscs, undoAddedDiscs, useMoldIndex, useRefreshAfterBulk } from '../../data/discOps'
import { useRows } from '../../data/hooks'
import { brandOptions, plasticFits, plasticOptions, sameBrand } from '../../domain/catalog/brandSuggest'
import { COLOR_PALETTE, hexForColorName } from '../../domain/colors'
import { draft } from '../../domain/defaults'
import { discToForm, formToDraft, type DiscFormErrors, type DiscFormValues } from '../../domain/discForm'
import { CONDITION_LABEL, discSubtitle, discTitle, TYPE_LABEL } from '../../domain/discs'
import { parseDollars } from '../../domain/money/format'
import { CONDITIONS, DISC_TYPES, type Disc } from '../../domain/types'
import { Field, Segmented, TextField } from '../../ui/Form'
import { MoldCombobox } from '../../ui/MoldCombobox'
import { SignedNumberInput } from '../../ui/SignedNumberInput'
import { SuggestInput } from '../../ui/SuggestInput'
import { useToast } from '../../ui/Toast'

const PREFS_KEY = 'pphh.quickadd'
type Remembered = Pick<DiscFormValues, 'manufacturer' | 'plastic' | 'intent' | 'condition' | 'location_id'>

function loadPrefs(): Partial<Remembered> {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Remembered>
  } catch {
    return {}
  }
}

function savePrefs(v: DiscFormValues) {
  const r: Remembered = {
    manufacturer: v.manufacturer,
    plastic: v.plastic,
    intent: v.intent,
    condition: v.condition,
    location_id: v.location_id,
  }
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(r))
  } catch {
    // ignore
  }
}

function blankFrom(prefs: Partial<Remembered>): DiscFormValues {
  return { ...discToForm(draft('discs')), ...prefs }
}

/** Copy a disc for "add another like this": everything but weight, photos, and history. */
function likeDisc(d: Disc): DiscFormValues {
  const base = draft('discs', {
    manufacturer: d.manufacturer, mold: d.mold, plastic: d.plastic, color: d.color, color_hex: d.color_hex,
    type: d.type, speed: d.speed, glide: d.glide, turn: d.turn, fade: d.fade, intent: d.intent,
    condition: d.condition, location_id: d.location_id, stamp: d.stamp, tags: d.tags,
  })
  return discToForm(base)
}

export function QuickAdd() {
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const discs = useRows('discs')
  const locations = useRows('locations')
  const index = useMoldIndex()
  const refresh = useRefreshAfterBulk()
  const moldRef = useRef<HTMLInputElement>(null)

  const likeId = params.get('like')
  const likeSource = likeId ? discs.data?.find((d) => d.id === likeId) : undefined
  const [v, setV] = useState<DiscFormValues | null>(null)
  const [paid, setPaid] = useState('')
  const [errors, setErrors] = useState<DiscFormErrors & { paid?: string }>({})
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState<Disc[]>([])

  const brands = useMemo(() => brandOptions(discs.data ?? []), [discs.data])
  if (!canWrite) return <p>You have view-only access, so adding is turned off.</p>
  if (likeId && discs.isLoading) return <p className="muted pulse">Loading...</p>

  const values = v ?? (likeSource ? likeDisc(likeSource) : blankFrom(loadPrefs()))
  const set = <K extends keyof DiscFormValues>(k: K, val: DiscFormValues[K]) => setV({ ...values, [k]: val })
  const mine = discs.data ?? []
  const keptPlastic = (brand: string) => (plasticFits(brand, values.plastic, mine) ? values.plastic : '')

  async function save(mode: 'next' | 'same') {
    const { draft: d, errors: errs } = formToDraft(values, draft('discs'))
    const p = parseDollars(paid)
    const allErrs: typeof errors = { ...errs }
    if (Number.isNaN(p)) allErrs.paid = 'Enter a dollar amount like 15 or 14.99'
    if (!d.mold && !d.manufacturer) allErrs.mold = 'Type a mold (or at least a brand)'
    setErrors(allErrs)
    if (Object.keys(allErrs).length) return
    if (d.condition) d.condition_updated_at = new Date().toISOString()
    if (d.condition && !d.condition_acquired) d.condition_acquired = d.condition
    if (p != null && !d.acquired_on) d.acquired_on = new Date().toISOString().slice(0, 10)
    setBusy(true)
    try {
      const [row] = await saveNewDiscs(adapter, [{ draft: d, pricePaidCents: p ?? null }], index)
      await refresh()
      savePrefs(values)
      setAdded((a) => [row!, ...a])
      toast({ text: `${discTitle(row!)} added.` })
      if (mode === 'next') {
        setV(blankFrom({ manufacturer: values.manufacturer, plastic: values.plastic, intent: values.intent, condition: values.condition, location_id: values.location_id }))
        setPaid('')
      } else {
        setV({ ...values, weight_g: '' })
      }
      moldRef.current?.focus()
    } catch (e) {
      toast({ text: `Couldn't save: ${(e as Error).message}` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack quick-add">
      <header className="page-header">
        <div>
          <Link to="/collection" className="muted">
            ‹ Collection
          </Link>
          <h1>Quick add</h1>
          <p>
            {added.length === 0 ? 'Enter saves and starts the next disc.' : `${added.length} added this session. Keep them coming.`}
          </p>
        </div>
        <Link to="/collection/photos" className="btn">
          From photos
        </Link>
      </header>

      <form
        className="card form-grid"
        onSubmit={(e) => {
          e.preventDefault()
          void save('next')
        }}
        noValidate
      >
        <div className="span-2">
          <MoldCombobox
            ref={moldRef}
            autoFocus
            value={values.mold}
            index={index}
            onChange={(x) => set('mold', x)}
            onPick={(s) =>
              setV({
                ...values,
                mold: s.mold,
                manufacturer: s.manufacturer ?? values.manufacturer,
                type: s.type ?? '',
                speed: s.speed == null ? '' : String(s.speed),
                glide: s.glide == null ? '' : String(s.glide),
                turn: s.turn == null ? '' : String(s.turn),
                fade: s.fade == null ? '' : String(s.fade),
                plastic: keptPlastic(s.manufacturer ?? values.manufacturer),
              })
            }
          />
          {errors.mold && <span className="error">{errors.mold}</span>}
        </div>
        <SuggestInput
          label="Brand"
          value={values.manufacturer}
          options={brands}
          same={sameBrand}
          onChange={(x) => set('manufacturer', x)}
          onPick={(x) => setV({ ...values, manufacturer: x, plastic: keptPlastic(x) })}
        />
        <SuggestInput label="Plastic" value={values.plastic} options={plasticOptions(values.manufacturer, mine)} onChange={(x) => set('plastic', x)} />
        <TextField label="Weight (g)" value={values.weight_g} onChange={(x) => set('weight_g', x)} error={errors.weight_g} type="number" inputMode="numeric" />
        <TextField label="Paid ($)" value={paid} onChange={setPaid} error={errors.paid} inputMode="decimal" placeholder="Optional" />

        <Field label="Color" className="span-2">
          <div className="color-picks compact" role="group" aria-label="Color">
            {COLOR_PALETTE.map((c) => (
              <button
                key={c.name}
                type="button"
                className="color-pick"
                aria-pressed={values.color.toLowerCase() === c.name.toLowerCase()}
                aria-label={c.name}
                title={c.name}
                style={{ ['--swatch' as string]: c.hex }}
                onClick={() => setV({ ...values, color: c.name, color_hex: c.hex })}
              />
            ))}
          </div>
          <input
            className="input"
            placeholder="Or type a color"
            aria-label="Color name"
            value={values.color}
            onChange={(e) => setV({ ...values, color: e.target.value, color_hex: hexForColorName(e.target.value) ?? '' })}
          />
        </Field>

        <Field label="Type and flight" className="span-2" hint="Filled in when you pick a mold. Change anything.">
          <Segmented
            label="Type"
            value={values.type}
            options={DISC_TYPES.filter((t) => t !== 'other').map((t) => ({ value: t, label: TYPE_LABEL[t]! }))}
            onChange={(t) => set('type', values.type === t ? '' : t)}
          />
          <div className="flight-inputs" style={{ marginTop: 8 }}>
            {(['speed', 'glide', 'turn', 'fade'] as const).map((k) =>
              k === 'turn' || k === 'fade' ? (
                <SignedNumberInput
                  key={k}
                  label={k}
                  placeholder={k[0]!.toUpperCase() + k.slice(1)}
                  value={values[k]}
                  onChange={(x) => set(k, x)}
                  defaultNegative={k === 'turn'}
                />
              ) : (
                <input
                  key={k}
                  className="input input-num"
                  type="number"
                  step="0.5"
                  inputMode="decimal"
                  aria-label={k}
                  placeholder={k[0]!.toUpperCase() + k.slice(1)}
                  value={values[k]}
                  onChange={(e) => set(k, e.target.value)}
                />
              ),
            )}
          </div>
          {(['speed', 'glide', 'turn', 'fade'] as const).map((k) => errors[k] && <span key={k} className="error">{errors[k]}</span>)}
        </Field>

        <Field label="Keeper or flip" className="span-2">
          <Segmented
            label="Keeper or flip"
            value={values.intent}
            options={[
              { value: 'keeper', label: 'Keeper' },
              { value: 'flip', label: 'Flip' },
            ]}
            onChange={(x) => set('intent', x)}
          />
        </Field>
        <Field label="Condition" htmlFor="qa-cond">
          <select id="qa-cond" className="select" value={values.condition} onChange={(e) => set('condition', e.target.value as DiscFormValues['condition'])}>
            <option value="">Not set</option>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Location" htmlFor="qa-loc">
          <select id="qa-loc" className="select" value={values.location_id} onChange={(e) => set('location_id', e.target.value)}>
            <option value="">None</option>
            {(locations.data ?? []).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="span-2 row" style={{ flexWrap: 'wrap' }}>
          <button className="btn btn-primary" style={{ flex: '2 1 180px' }} disabled={busy}>
            {busy ? 'Saving...' : 'Save and next'}
          </button>
          <button type="button" className="btn" style={{ flex: '1 1 140px' }} disabled={busy} onClick={() => void save('same')}>
            Save, same again
          </button>
        </div>
      </form>

      {added.length > 0 && (
        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <h2>Added this session</h2>
            <button type="button" className="btn" onClick={() => navigate('/collection')}>
              Done
            </button>
          </div>
          {added.slice(0, 8).map((d, i) => (
            <div key={d.id} className="settings-row">
              <Link to={`/collection/${d.id}`} className="row" style={{ color: 'inherit', textDecoration: 'none', minWidth: 0 }}>
                <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 28, height: 28 }} />
                <span className="disc-main">
                  <span className="disc-title">{discTitle(d)}</span>
                  <span className="disc-sub">{discSubtitle(d)}</span>
                </span>
              </Link>
              {i === 0 && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={async () => {
                    await undoAddedDiscs(adapter, [d.id])
                    await refresh()
                    setAdded((a) => a.slice(1))
                    toast({ text: 'Removed the last one.' })
                  }}
                >
                  Undo
                </button>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
