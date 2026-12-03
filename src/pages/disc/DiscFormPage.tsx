import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useCanWrite } from '../../data/DataProvider'
import { useRows } from '../../data/hooks'
import { useUpsert } from '../../data/mutations'
import { brandOptions, plasticFits, plasticOptions, sameBrand } from '../../domain/catalog/brandSuggest'
import { COLOR_PALETTE, hexForColorName } from '../../domain/colors'
import { draft } from '../../domain/defaults'
import { CONDITION_LABEL, STATUS_LABEL, TYPE_LABEL } from '../../domain/discs'
import { discToForm, formToDraft, learnFromCollection, type DiscFormErrors, type DiscFormValues } from '../../domain/discForm'
import { facets } from '../../domain/filters'
import { CONDITIONS, DISC_STATUSES, DISC_TYPES, type Disc, type LocationKind } from '../../domain/types'
import { Field, FormSection, Segmented, TextField } from '../../ui/Form'
import { SignedNumberInput } from '../../ui/SignedNumberInput'
import { SuggestInput } from '../../ui/SuggestInput'
import { useToast } from '../../ui/Toast'

const SOURCE_LABEL: Record<string, string> = {
  retailer: 'Store or retailer',
  tournament: 'Tournament',
  individual: 'Individual',
  trade: 'Trade',
  gift: 'Gift',
  other: 'Other',
  unknown: "Don't know",
}

function FlightInputs({
  prefix,
  v,
  set,
  errors,
}: {
  prefix: '' | 'personal_'
  v: DiscFormValues
  set: (k: keyof DiscFormValues, val: string) => void
  errors: DiscFormErrors
}) {
  const fields = ['speed', 'glide', 'turn', 'fade'] as const
  return (
    <div className="flight-inputs">
      {fields.map((f) => {
        const key = `${prefix}${f}` as keyof DiscFormValues
        const signed = f === 'turn' || f === 'fade'
        return (
          <Field key={key} label={f[0]!.toUpperCase() + f.slice(1)} error={errors[key]} htmlFor={key}>
            {signed ? (
              <SignedNumberInput
                id={key}
                label={`${prefix ? 'Your ' : ''}${f}`}
                value={v[key] as string}
                onChange={(x) => set(key, x)}
                defaultNegative={f === 'turn'}
              />
            ) : (
              <input
                id={key}
                className="input input-num"
                type="number"
                step="0.5"
                inputMode="decimal"
                value={v[key] as string}
                onChange={(e) => set(key, e.target.value)}
              />
            )}
          </Field>
        )
      })}
    </div>
  )
}

function NewLocation({ onCreated }: { onCreated: (id: string) => void }) {
  const save = useUpsert('locations')
  const [name, setName] = useState('')
  const [kind, setKind] = useState<LocationKind>('shelf')
  return (
    <div className="row" style={{ flexWrap: 'wrap', gridColumn: '1 / -1' }}>
      <input
        className="input"
        style={{ flex: '2 1 160px' }}
        placeholder="New location name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label="New location name"
      />
      <select className="select" style={{ flex: '1 1 110px' }} value={kind} onChange={(e) => setKind(e.target.value as LocationKind)} aria-label="Location kind">
        {(['shelf', 'car', 'bag', 'storage', 'shipped', 'other'] as const).map((k) => (
          <option key={k} value={k}>
            {k[0]!.toUpperCase() + k.slice(1)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="btn"
        disabled={!name.trim() || save.isPending}
        onClick={async () => {
          const [row] = await save.mutateAsync(draft('locations', { name: name.trim(), kind }))
          onCreated(row!.id)
        }}
      >
        Add
      </button>
    </div>
  )
}

export function DiscFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const canWrite = useCanWrite()
  const discs = useRows('discs')
  const locations = useRows('locations')
  const save = useUpsert('discs')
  const conditionLog = useUpsert('disc_condition_log')

  const existing: Disc | undefined = id ? discs.data?.find((d) => d.id === id) : undefined
  const base = useMemo(() => existing ?? draft('discs'), [existing])
  const [v, setV] = useState<DiscFormValues | null>(null)
  const [errors, setErrors] = useState<DiscFormErrors>({})
  const [addingLocation, setAddingLocation] = useState(false)
  const [learned, setLearned] = useState<string | null>(null)

  const fac = useMemo(() => facets(discs.data ?? []), [discs.data])
  const molds = useMemo(
    () => [...new Set((discs.data ?? []).map((d) => d.mold).filter((m): m is string => !!m))].sort(),
    [discs.data],
  )

  if (discs.isLoading) return <p className="muted pulse">Loading...</p>
  if (id && !existing) return <p>That disc wandered off. <Link to="/collection">Back to collection</Link></p>
  if (!canWrite) return <p>You have view-only access, so editing is turned off.</p>

  const values = v ?? discToForm(base)
  const set = (k: keyof DiscFormValues, val: DiscFormValues[keyof DiscFormValues]) => setV({ ...values, [k]: val })

  function learn() {
    if (values.speed || values.type) return
    const hit = learnFromCollection(values.mold, values.manufacturer, discs.data ?? [])
    if (!hit) return
    // Merge onto the newest values: leaving the Brand box may have just tidied them
    setV((now) => ({
      ...(now ?? values),
      manufacturer: (now ?? values).manufacturer || (hit.manufacturer ?? ''),
      type: hit.type ?? '',
      speed: hit.speed == null ? '' : String(hit.speed),
      glide: hit.glide == null ? '' : String(hit.glide),
      turn: hit.turn == null ? '' : String(hit.turn),
      fade: hit.fade == null ? '' : String(hit.fade),
    }))
    setLearned(`Filled from your other ${values.mold.trim()}`)
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    const { draft: d, errors: errs } = formToDraft(values, base)
    setErrors(errs)
    if (Object.keys(errs).length) {
      toast({ text: 'A few fields need a look.' })
      return
    }
    const conditionChanged = existing && existing.condition !== d.condition
    if (conditionChanged || (!existing && d.condition)) d.condition_updated_at = new Date().toISOString()
    try {
      const [row] = await save.mutateAsync(d)
      if (conditionChanged) {
        await conditionLog.mutateAsync(
          draft('disc_condition_log', { disc_id: row!.id, condition: d.condition, wear_notes: d.wear_notes }),
        )
      }
      toast({ text: existing ? 'Saved.' : 'Disc added to the hut.' })
      navigate(`/collection/${row!.id}`, { replace: true })
    } catch (err) {
      toast({ text: `Couldn't save: ${(err as Error).message}` })
    }
  }

  const mine = discs.data ?? []

  return (
    <form className="stack disc-form" onSubmit={onSubmit} noValidate>
      <header className="page-header">
        <div>
          <Link to={existing ? `/collection/${existing.id}` : '/collection'} className="muted">
            ‹ {existing ? 'Back to disc' : 'Collection'}
          </Link>
          <h1>{existing ? 'Edit disc' : 'Add a disc'}</h1>
        </div>
      </header>

      <section className="card form-grid">
        <TextField label="Mold" value={values.mold} onChange={(x) => set('mold', x)} onBlur={learn} suggestions={molds} autoComplete="off" autoCapitalize="words" autoFocus={!existing} enterKeyHint="next" className="span-2" />
        <SuggestInput
          label="Brand"
          value={values.manufacturer}
          options={brandOptions(mine)}
          same={sameBrand}
          onChange={(x) => set('manufacturer', x)}
          onPick={(x) => setV({ ...values, manufacturer: x, plastic: plasticFits(x, values.plastic, mine) ? values.plastic : '' })}
          onBlur={learn}
        />
        <SuggestInput label="Plastic" value={values.plastic} options={plasticOptions(values.manufacturer, mine)} onChange={(x) => set('plastic', x)} />
        <TextField label="Weight (g)" value={values.weight_g} onChange={(x) => set('weight_g', x)} error={errors.weight_g} type="number" inputMode="numeric" min={100} max={200} />
        <Field label="Type" className="span-2">
          <Segmented
            label="Type"
            value={values.type}
            options={DISC_TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t]! }))}
            onChange={(t) => set('type', values.type === t ? '' : t)}
          />
        </Field>
        <div className="span-2">
          <FlightInputs prefix="" v={values} set={set} errors={errors} />
          {learned && <p className="hint">{learned}</p>}
        </div>
        <Field label="Color" className="span-2" error={errors.color_hex}>
          <div className="color-picks" role="group" aria-label="Color">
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
          <div className="row">
            <input
              className="input"
              placeholder="Or type a color"
              value={values.color}
              aria-label="Color name"
              onChange={(e) => setV({ ...values, color: e.target.value, color_hex: hexForColorName(e.target.value) ?? values.color_hex })}
            />
            <input
              type="color"
              className="color-input"
              aria-label="Custom color"
              value={values.color_hex || '#8a8a8a'}
              onChange={(e) => set('color_hex', e.target.value)}
            />
          </div>
        </Field>
      </section>

      <section className="card form-grid">
        <Field label="Keeper or flip?" className="span-2">
          <Segmented
            label="Intent"
            value={values.intent}
            options={[
              { value: 'keeper', label: 'Keeper' },
              { value: 'flip', label: 'Flip (for sale)' },
            ]}
            onChange={(x) => set('intent', x)}
          />
        </Field>
        <Field label="Condition" htmlFor="condition">
          <select id="condition" className="select" value={values.condition} onChange={(e) => set('condition', e.target.value)}>
            <option value="">Not set</option>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status" htmlFor="status">
          <select id="status" className="select" value={values.status} onChange={(e) => set('status', e.target.value)}>
            {DISC_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Location" htmlFor="location" className="span-2">
          <select
            id="location"
            className="select"
            value={addingLocation ? '__new' : values.location_id}
            onChange={(e) => {
              if (e.target.value === '__new') setAddingLocation(true)
              else {
                setAddingLocation(false)
                set('location_id', e.target.value)
              }
            }}
          >
            <option value="">No location</option>
            {(locations.data ?? [])
              .slice()
              .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            <option value="__new">+ New location...</option>
          </select>
        </Field>
        {addingLocation && (
          <NewLocation
            onCreated={(locId) => {
              setAddingLocation(false)
              set('location_id', locId)
            }}
          />
        )}
      </section>

      <FormSection title="Condition and wear" summary="When acquired, wear notes">
        <Field label="Condition when acquired" htmlFor="cond_acq">
          <select id="cond_acq" className="select" value={values.condition_acquired} onChange={(e) => set('condition_acquired', e.target.value)}>
            <option value="">Not set</option>
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>
        <TextField label="Wear notes" value={values.wear_notes} onChange={(x) => set('wear_notes', x)} placeholder="Tree hit on the rim, flatter now" className="span-2" />
      </FormSection>

      <FormSection title="How it flies for you" summary="Your own flight numbers">
        <p className="hint span-2">Leave blank to use the manufacturer numbers. The flight chart uses yours when they are set.</p>
        <div className="span-2">
          <FlightInputs prefix="personal_" v={values} set={set} errors={errors} />
        </div>
      </FormSection>

      <FormSection title="Where it came from" summary="Date, source, new or used">
        <TextField label="Date acquired" value={values.acquired_on} onChange={(x) => set('acquired_on', x)} type="date" error={errors.acquired_on} />
        <Field label="Source" htmlFor="src">
          <select id="src" className="select" value={values.acquired_source_type} onChange={(e) => set('acquired_source_type', e.target.value)}>
            <option value="">Not set</option>
            {Object.entries(SOURCE_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <TextField label="Where exactly" value={values.acquired_source_name} onChange={(x) => set('acquired_source_name', x)} placeholder="Store, event, or seller" />
        <Field label="New or used">
          <Segmented
            label="New or used"
            value={values.acquired_new}
            options={[
              { value: 'new', label: 'New' },
              { value: 'used', label: 'Used' },
              { value: '', label: 'Not sure' },
            ]}
            onChange={(x) => set('acquired_new', x)}
          />
        </Field>
        <TextField label="Previous owner" value={values.previous_owner} onChange={(x) => set('previous_owner', x)} />
        <TextField label="Acquisition notes" value={values.acquisition_notes} onChange={(x) => set('acquisition_notes', x)} className="span-2" />
        <p className="hint span-2">What you paid gets recorded as a purchase once the Business section is built.</p>
      </FormSection>

      <FormSection title="Extras" summary="Stamp, tags, special, value, notes">
        <TextField label="Stamp" value={values.stamp} onChange={(x) => set('stamp', x)} placeholder="Tour Series, first run, misprint" />
        <TextField label="Tags" value={values.tags} onChange={(x) => set('tags', x)} hint="Separate with commas" suggestions={fac.tags} />
        <Field label="Special disc?" className="span-2">
          <Segmented
            label="Special disc"
            value={values.is_special ? 'yes' : 'no'}
            options={[
              { value: 'no', label: 'Regular' },
              { value: 'yes', label: 'Special' },
            ]}
            onChange={(x) => set('is_special', x === 'yes')}
          />
        </Field>
        {values.is_special && (
          <TextField label="What makes it special" value={values.special_notes} onChange={(x) => set('special_notes', x)} className="span-2" />
        )}
        <TextField label="Estimated value ($)" value={values.estimated_value} onChange={(x) => set('estimated_value', x)} error={errors.estimated_value} inputMode="decimal" hint="Your guess. Shown as an estimate." />
        <Field label="Notes" htmlFor="notes" className="span-2">
          <textarea id="notes" className="input textarea" value={values.notes} onChange={(e) => set('notes', e.target.value)} rows={3} />
        </Field>
      </FormSection>

      <div className="form-actions">
        <button className="btn btn-primary btn-block" disabled={save.isPending}>
          {save.isPending ? 'Saving...' : existing ? 'Save changes' : 'Add to the hut'}
        </button>
      </div>
    </form>
  )
}
