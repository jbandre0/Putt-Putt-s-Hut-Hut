// Spreadsheet import: file or paste, then match columns, preview, import.
import Papa from 'papaparse'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useCanWrite, useReady } from '../../data/DataProvider'
import { saveNewDiscs, undoAddedDiscs, useMoldIndex, useRefreshAfterBulk } from '../../data/discOps'
import { useRows } from '../../data/hooks'
import { draft, todayIso } from '../../domain/defaults'
import { discSubtitle, discTitle, flightLabel } from '../../domain/discs'
import { FIELD_LABELS, guessLocationKind, guessMapping, parseAll, type ImportField, type ParsedRow } from '../../domain/import/mapping'
import { formatCentsShort } from '../../domain/money/format'
import type { Disc } from '../../domain/types'
import { useToast } from '../../ui/Toast'

type Sheet = { headers: string[]; rows: Array<Record<string, string>> }

function parseText(text: string): Sheet {
  // Tabs when pasted from a spreadsheet, commas from a CSV file
  const res = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: 'greedy',
    delimiter: '',
    transformHeader: (h) => h.trim(),
  })
  const headers = (res.meta.fields ?? []).filter((h) => h !== '')
  return { headers, rows: res.data }
}

export function Import() {
  const { adapter } = useReady()
  const canWrite = useCanWrite()
  const toast = useToast()
  const index = useMoldIndex()
  const refresh = useRefreshAfterBulk()
  const locations = useRows('locations')

  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [mapping, setMapping] = useState<Record<string, ImportField>>({})
  const [paste, setPaste] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [done, setDone] = useState<{ discs: Disc[]; tag: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const parsed: ParsedRow[] = useMemo(() => (sheet ? parseAll(sheet.rows, mapping, index) : []), [sheet, mapping, index])
  const good = parsed.filter((p) => p.draft)
  const bad = parsed.filter((p) => !p.draft)
  const warned = good.filter((p) => p.warnings.length)
  const newLocations = useMemo(() => {
    const existing = new Set((locations.data ?? []).map((l) => l.name.toLowerCase()))
    return [...new Set(good.map((p) => p.locationName).filter((n): n is string => !!n && !existing.has(n.toLowerCase())))]
  }, [good, locations.data])
  const withPrice = good.filter((p) => p.pricePaidCents != null)

  if (!canWrite) return <p>You have view-only access, so importing is turned off.</p>

  function load(text: string) {
    setError(null)
    const s = parseText(text)
    if (!s.headers.length || !s.rows.length) {
      setError("Couldn't find a header row and data. The first row should be column names.")
      return
    }
    setSheet(s)
    setMapping(guessMapping(s.headers))
  }

  async function runImport() {
    setBusy('Creating locations...')
    try {
      const tag = `import-${todayIso()}`
      // Locations by name, created as needed
      const byName = new Map((locations.data ?? []).map((l) => [l.name.toLowerCase(), l.id]))
      if (newLocations.length) {
        const created = await adapter.upsert('locations', newLocations.map((name) => draft('locations', { name, kind: guessLocationKind(name) })))
        for (const l of created) byName.set(l.name.toLowerCase(), l.id)
      }
      const items = good.map((p) => {
        const d = { ...p.draft!, tags: [...new Set([...p.draft!.tags, tag])] }
        if (p.locationName) d.location_id = byName.get(p.locationName.toLowerCase()) ?? null
        if (d.condition && !d.condition_acquired) d.condition_acquired = d.condition
        return { draft: d, pricePaidCents: p.pricePaidCents, buyNotes: 'Imported from spreadsheet' }
      })
      setBusy(`Importing ${items.length} discs...`)
      // One call so new custom molds are learned once (the adapter chunks writes).
      const saved = await saveNewDiscs(adapter, items, index)
      await refresh()
      setDone({ discs: saved, tag })
      toast({ text: `${saved.length} discs imported.` })
    } catch (e) {
      toast({ text: `Import stopped: ${(e as Error).message}` })
    } finally {
      setBusy(null)
    }
  }

  if (done) {
    return (
      <div className="stack">
        <header className="page-header">
          <h1>Imported {done.discs.length} discs</h1>
        </header>
        <div className="card stack">
          <p>
            Every disc from this import is tagged <span className="chip">{done.tag}</span> so you can find them together.
          </p>
          <Link to="/collection" className="btn btn-primary">
            See the collection
          </Link>
          <button
            type="button"
            className="btn btn-danger"
            disabled={!!busy}
            onClick={async () => {
              if (!confirm(`Undo the whole import of ${done.discs.length} discs?`)) return
              setBusy('Undoing...')
              await undoAddedDiscs(adapter, done.discs.map((d) => d.id))
              await refresh()
              setBusy(null)
              setDone(null)
              setSheet(null)
              toast({ text: 'Import undone.' })
            }}
          >
            Undo this import
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <Link to="/collection" className="muted">
            ‹ Collection
          </Link>
          <h1>Import a spreadsheet</h1>
          <p>CSV file, or copy the cells from Excel, Numbers or Google Sheets and paste.</p>
        </div>
      </header>

      {!sheet ? (
        <section className="card stack">
          <label className="btn btn-primary btn-block">
            Choose a CSV file
            <input
              type="file"
              accept=".csv,text/csv,.tsv,.txt,text/plain"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) load(await f.text())
              }}
            />
          </label>
          <div className="field">
            <label htmlFor="paste">Or paste here (include the header row)</label>
            <textarea
              id="paste"
              className="input textarea"
              rows={6}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              placeholder={'Mold\tBrand\tPlastic\tWeight\nDestroyer\tInnova\tStar\t175'}
            />
          </div>
          <button type="button" className="btn" disabled={!paste.trim()} onClick={() => load(paste)}>
            Read pasted data
          </button>
          {error && <p className="error">{error}</p>}
          <p className="hint">
            Columns can be in any order and named however you like. You'll match them up next. Anything with flight
            numbers missing gets them from the mold catalog when the mold is known.
          </p>
        </section>
      ) : (
        <>
          <section className="card">
            <h2 style={{ marginBottom: 4 }}>1. Match the columns</h2>
            <p className="muted" style={{ marginBottom: 10 }}>
              {sheet.rows.length} rows found. Check the guesses.
            </p>
            {sheet.headers.map((h) => (
              <div key={h} className="settings-row map-row">
                <span className="map-col">
                  <strong>{h}</strong>
                  <span className="faint">{sheet.rows.slice(0, 3).map((r) => r[h]).filter(Boolean).join(', ') || '(empty)'}</span>
                </span>
                <select
                  className="select select-sm"
                  aria-label={`Column ${h} is`}
                  value={mapping[h] ?? 'ignore'}
                  onChange={(e) => {
                    const field = e.target.value as ImportField
                    const next = { ...mapping }
                    // one column per field
                    if (field !== 'ignore') for (const k of Object.keys(next)) if (next[k] === field) next[k] = 'ignore'
                    next[h] = field
                    setMapping(next)
                  }}
                >
                  {Object.entries(FIELD_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </section>

          <section className="card">
            <h2 style={{ marginBottom: 8 }}>2. Preview</h2>
            <div className="kpis" style={{ marginBottom: 12 }}>
              <div className="kpi">
                <span className="kpi-value">{good.length}</span>
                <span className="kpi-label">Ready</span>
              </div>
              <div className="kpi">
                <span className="kpi-value">{warned.length}</span>
                <span className="kpi-label">With notes</span>
              </div>
              <div className="kpi">
                <span className="kpi-value">{bad.length}</span>
                <span className="kpi-label">Skipped</span>
              </div>
              <div className="kpi">
                <span className="kpi-value">{withPrice.length}</span>
                <span className="kpi-label">With price paid</span>
              </div>
            </div>
            {newLocations.length > 0 && <p className="notice" style={{ marginBottom: 10 }}>New locations will be created: {newLocations.join(', ')}</p>}
            <div className="preview-list">
              {/* Problems first, so a skipped row deep in the sheet is never hidden */}
              {[...bad, ...warned, ...good.filter((p) => !p.warnings.length)].slice(0, 50).map((p) => (
                <div key={p.index} className={`preview-row ${p.draft ? '' : 'bad'}`}>
                  <span className="faint">Row {p.index + 2}</span>
                  {p.draft ? (
                    <div>
                      <strong>{discTitle(p.draft as Disc)}</strong> <span className="muted">{discSubtitle(p.draft as Disc)}</span>
                      <div className="flight">
                        {p.draft.type ?? 'no type'} · {flightLabel(p.draft)} · {p.draft.intent}
                        {p.pricePaidCents != null && ` · paid ${formatCentsShort(p.pricePaidCents)}`}
                        {p.locationName && ` · ${p.locationName}`}
                      </div>
                    </div>
                  ) : (
                    <div className="error">{p.errors.join('. ')}</div>
                  )}
                  {p.warnings.length > 0 && <div className="hint">{p.warnings.join('. ')}</div>}
                </div>
              ))}
              {parsed.length > 50 && <p className="faint">and {parsed.length - 50} more rows</p>}
            </div>
          </section>

          <div className="form-actions row">
            <button type="button" className="btn" onClick={() => setSheet(null)} disabled={!!busy}>
              Start over
            </button>
            <button type="button" className="btn btn-primary" style={{ flex: 1 }} disabled={!good.length || !!busy} onClick={runImport}>
              {busy ?? `Import ${good.length} discs`}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
