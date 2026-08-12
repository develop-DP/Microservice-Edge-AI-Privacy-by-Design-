import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { generateIncentive } from '@/api/client'
import Modal from '@/components/Modal'
import { IconUpload } from '@/components/icons'
import { AGE_BUCKETS, CHANNELS, LANGUAGES, SECTORS, SEXES } from '@/constants/options'
import type { IncentiveRequest, IncentiveResponse } from '@/types/api'
import { runBatchPool } from '@/utils/batchRunner'
import {
  BATCH_CONCURRENCY,
  BATCH_MAX_ROWS,
  downloadBatchResultsCsv,
  downloadIncentiveCsvTemplate,
  emptyManualRow,
  INCENTIVE_CSV_HEADERS,
  parseIncentiveCsv,
  rowsFromManualTable,
  snippetMessage,
  type BatchResultExportRow,
  type IncentiveCsvHeader,
  type ParsedIncentiveRow,
} from '@/utils/incentiveCsv'
import type { IncentiveDefaults } from '@/utils/incentiveDefaults'
import { appendAudit } from '@/utils/auditLog'

export type BatchHistorySuccess = {
  form: IncentiveRequest
  result: IncentiveResponse
}

type ModalTab = 'csv' | 'manual'

type RowOutcome = {
  rowIndex: number
  ok: boolean
  error?: string
  score?: number
  latencyMs?: number
  uuid?: string
  uuidPrefix?: string
  sourceSector?: string
  targetSector?: string
  messageSnippet?: string
}

type Props = {
  open: boolean
  onClose: () => void
  defaults: IncentiveDefaults
  /** Append successful generations to session history. */
  onBatchComplete?: (successes: BatchHistorySuccess[]) => void
}

export default function BatchIncentiveModal({
  open,
  onClose,
  defaults,
  onBatchComplete,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const [tab, setTab] = useState<ModalTab>('csv')
  const [csvText, setCsvText] = useState('')
  const [fileName, setFileName] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [manualRows, setManualRows] = useState(() => [
    emptyManualRow(defaults),
    emptyManualRow(defaults),
  ])

  const [useDefaults, setUseDefaults] = useState(true)
  const [fastMode, setFastMode] = useState(true)
  const [stopOnError, setStopOnError] = useState(false)

  const [parseErrors, setParseErrors] = useState<string[]>([])
  const [previewCount, setPreviewCount] = useState(0)

  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(0)
  const [total, setTotal] = useState(0)
  const [outcomes, setOutcomes] = useState<RowOutcome[]>([])
  const [finished, setFinished] = useState(false)

  const resetRunState = useCallback(() => {
    setParseErrors([])
    setPreviewCount(0)
    setDone(0)
    setTotal(0)
    setOutcomes([])
    setFinished(false)
  }, [])

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort()
      abortRef.current = null
      return
    }
    setTab('csv')
    setCsvText('')
    setFileName('')
    setManualRows([emptyManualRow(defaults), emptyManualRow(defaults)])
    setUseDefaults(true)
    setFastMode(true)
    setStopOnError(false)
    setRunning(false)
    resetRunState()
  }, [open, defaults, resetRunState])

  const buildOpts = useMemo(
    () => ({
      defaults,
      fastMode,
      useDefaultsForMissing: useDefaults,
    }),
    [defaults, fastMode, useDefaults],
  )

  function ingestCsvFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : ''
      setCsvText(text)
      setFileName(file.name)
      resetRunState()
    }
    reader.onerror = () => {
      setParseErrors(['Impossible de lire le fichier.'])
    }
    reader.readAsText(file)
  }

  function patchManual(
    index: number,
    key: IncentiveCsvHeader,
    value: string,
  ) {
    setManualRows(rows => rows.map((r, i) => (i === index ? { ...r, [key]: value } : r)))
    resetRunState()
  }

  function addManualRow() {
    if (manualRows.length >= BATCH_MAX_ROWS) return
    setManualRows(rows => [...rows, emptyManualRow(defaults)])
  }

  function removeManualRow(index: number) {
    setManualRows(rows => (rows.length <= 1 ? rows : rows.filter((_, i) => i !== index)))
    resetRunState()
  }

  function resolveRows(): ParsedIncentiveRow[] | null {
    const parsed =
      tab === 'csv'
        ? parseIncentiveCsv(csvText, buildOpts)
        : rowsFromManualTable(manualRows, buildOpts)

    setParseErrors(parsed.errors)
    setPreviewCount(parsed.rows.length)
    if (parsed.errors.length > 0 || parsed.rows.length === 0) return null
    return parsed.rows
  }

  function handlePreview() {
    resolveRows()
  }

  async function handleRun() {
    if (running) return
    const rows = resolveRows()
    if (!rows) return

    const ac = new AbortController()
    abortRef.current = ac
    setRunning(true)
    setFinished(false)
    setDone(0)
    setTotal(rows.length)
    setOutcomes([])

    const results = await runBatchPool(
      rows,
      async (parsed) => {
        const payload: IncentiveRequest = {
          ...parsed.request,
          channels: parsed.request.channels?.length
            ? parsed.request.channels
            : ['PUSH'],
          skipRag: parsed.request.fastMode ? true : !!parsed.request.skipRag,
          fastMode: !!parsed.request.fastMode,
        }
        const result = await generateIncentive(payload, { signal: ac.signal })
        return { payload, result, rowIndex: parsed.rowIndex }
      },
      {
        concurrency: BATCH_CONCURRENCY,
        stopOnError,
        signal: ac.signal,
        onProgress: (d, t, last) => {
          setDone(d)
          setTotal(t)
          const row = rows[last.index]
          let outcome: RowOutcome
          if (last.ok) {
            const val = last.value as {
              payload: IncentiveRequest
              result: IncentiveResponse
              rowIndex: number
            }
            outcome = {
              rowIndex: row.rowIndex,
              ok: true,
              score: val.result.incentiveScore,
              latencyMs: val.result.processingTimeMs,
              uuid: val.payload.userUuid,
              uuidPrefix: val.payload.userUuid.slice(0, 8),
              sourceSector: val.payload.sourceSector,
              targetSector: val.payload.targetSector,
              messageSnippet: snippetMessage(val.result.messageTemplate),
            }
          } else {
            outcome = {
              rowIndex: row.rowIndex,
              ok: false,
              error: last.error,
              uuid: row.request.userUuid,
              uuidPrefix: row.request.userUuid.slice(0, 8),
              sourceSector: row.request.sourceSector,
              targetSector: row.request.targetSector,
            }
          }
          setOutcomes(prev => {
            const next = [...prev]
            next[last.index] = outcome
            return next
          })
        },
      },
    )

    const successes: BatchHistorySuccess[] = []
    const finalOutcomes: RowOutcome[] = results.map((r, i) => {
      const row = rows[i]
      if (r.ok) {
        const val = r.value as {
          payload: IncentiveRequest
          result: IncentiveResponse
          rowIndex: number
        }
        successes.push({ form: val.payload, result: val.result })
        return {
          rowIndex: row.rowIndex,
          ok: true,
          score: val.result.incentiveScore,
          latencyMs: val.result.processingTimeMs,
          uuid: val.payload.userUuid,
          uuidPrefix: val.payload.userUuid.slice(0, 8),
          sourceSector: val.payload.sourceSector,
          targetSector: val.payload.targetSector,
          messageSnippet: snippetMessage(val.result.messageTemplate),
        }
      }
      return {
        rowIndex: row.rowIndex,
        ok: false,
        error: r.error,
        uuid: row.request.userUuid,
        uuidPrefix: row.request.userUuid.slice(0, 8),
        sourceSector: row.request.sourceSector,
        targetSector: row.request.targetSector,
      }
    })

    setOutcomes(finalOutcomes)
    setDone(
      finalOutcomes.filter(
        o => o.ok || (o.error !== 'Non traité (arrêt sur erreur)' && o.error !== 'Annulé'),
      ).length,
    )
    setRunning(false)
    setFinished(true)
    abortRef.current = null

    const okCount = finalOutcomes.filter(o => o.ok).length
    const failCount = finalOutcomes.filter(o => !o.ok).length
    appendAudit('incentive', `Lot incitations · ${okCount} OK / ${failCount} échec(s)`, {
      total: rows.length,
      ok: okCount,
      fail: failCount,
      fastMode,
      concurrency: BATCH_CONCURRENCY,
    })

    if (successes.length > 0) {
      onBatchComplete?.(successes)
    }
  }

  function handleAbort() {
    abortRef.current?.abort()
  }

  function handleClose() {
    if (running) handleAbort()
    onClose()
  }

  function handleExportResults() {
    const rows: BatchResultExportRow[] = outcomes
      .filter((o): o is RowOutcome => !!o)
      .map(o => ({
        uuid: o.uuid ?? '',
        sourceSector: o.sourceSector ?? '',
        targetSector: o.targetSector ?? '',
        status: o.ok ? 'OK' : 'ECHEC',
        latencyMs: o.latencyMs,
        score: o.score,
        messageSnippet: o.messageSnippet,
        error: o.error,
      }))
    downloadBatchResultsCsv(rows)
  }

  const okCount = outcomes.filter(o => o.ok).length
  const failCount = outcomes.filter(o => !o.ok).length
  const progressPct = total > 0 ? Math.round((done / total) * 100) : 0
  const remainingSlots =
    tab === 'manual'
      ? Math.max(0, BATCH_MAX_ROWS - manualRows.length)
      : previewCount > 0
        ? Math.max(0, BATCH_MAX_ROWS - previewCount)
        : BATCH_MAX_ROWS

  return (
    <Modal
      open={open}
      title="Traitement par lot"
      onClose={handleClose}
      width={720}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={handleClose}>
            {finished ? 'Fermer' : running ? 'Fermer & annuler' : 'Annuler'}
          </button>
          {running ? (
            <button type="button" className="btn btn-danger" onClick={handleAbort}>
              Arrêter
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleRun()}
              disabled={tab === 'csv' && !csvText.trim() && previewCount === 0}
            >
              Lancer le lot
            </button>
          )}
        </>
      }
    >
      <div className="batch-modal">
        <p className="batch-modal-lead">
          Importez plusieurs profils Zero-PII (UUID uniquement) et générez les incitations via{' '}
          <code>POST /api/v1/incentive</code>.
        </p>

        <div className="batch-quota" role="status" aria-label="Plafond du lot">
          <div className="batch-quota-item">
            <span className="batch-quota-label">Plafond</span>
            <strong>{BATCH_MAX_ROWS} lignes</strong>
          </div>
          <div className="batch-quota-item">
            <span className="batch-quota-label">Parallélisme</span>
            <strong>{BATCH_CONCURRENCY}</strong>
          </div>
          <div className="batch-quota-item">
            <span className="batch-quota-label">Restant</span>
            <strong>
              {running || finished
                ? `${Math.max(0, total - done)} / ${total || BATCH_MAX_ROWS}`
                : `${remainingSlots} / ${BATCH_MAX_ROWS}`}
            </strong>
          </div>
        </div>
        <p className="sim-note" style={{ marginTop: 0 }}>
          Quota soft (ops) — surcharge possible via <code>VITE_BATCH_MAX_ROWS</code> /
          <code>VITE_BATCH_CONCURRENCY</code> au build. Aucun téléphone ni e-mail.
        </p>

        <div className="batch-tabs" role="tablist" aria-label="Mode d'import">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'csv'}
            className={`batch-tab${tab === 'csv' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('csv')
              resetRunState()
            }}
            disabled={running}
          >
            Upload CSV
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'manual'}
            className={`batch-tab${tab === 'manual' ? ' is-active' : ''}`}
            onClick={() => {
              setTab('manual')
              resetRunState()
            }}
            disabled={running}
          >
            Saisie manuelle
          </button>
        </div>

        {tab === 'csv' && (
          <div className="batch-pane" role="tabpanel">
            <div
              className={`modal-dropzone${dragOver ? ' is-over' : ''}`}
              onDragOver={e => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => {
                e.preventDefault()
                setDragOver(false)
                const file = e.dataTransfer.files?.[0]
                if (file) ingestCsvFile(file)
              }}
              onClick={() => fileRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') fileRef.current?.click()
              }}
              aria-label="Zone de dépôt CSV"
            >
              <span className="modal-dropzone-icon" aria-hidden>
                <IconUpload size={28} />
              </span>
              <strong>
                {fileName ? fileName : 'Glissez-déposez un CSV ici'}
              </strong>
              <span>ou cliquez pour parcourir · max {BATCH_MAX_ROWS} lignes</span>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={e => {
                const file = e.target.files?.[0]
                if (file) ingestCsvFile(file)
                e.target.value = ''
              }}
            />

            <div className="batch-csv-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => downloadIncentiveCsvTemplate(defaults)}
                disabled={running}
              >
                Télécharger le modèle CSV
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handlePreview}
                disabled={running || !csvText.trim()}
              >
                Vérifier le fichier
              </button>
            </div>

            <label className="field">
              <span className="field-label-text">Ou coller les lignes CSV</span>
              <textarea
                className="input batch-csv-paste"
                rows={5}
                value={csvText}
                onChange={e => {
                  setCsvText(e.target.value)
                  setFileName('')
                  resetRunState()
                }}
                disabled={running}
                placeholder={`${INCENTIVE_CSV_HEADERS.join(',')}\n,RETAIL,HEALTH,500,fr,CM,PUSH,NA,NA`}
                spellCheck={false}
              />
            </label>

            <div className="modal-info">
              <strong>Colonnes</strong> : {INCENTIVE_CSV_HEADERS.join(', ')}.
              <br />
              <strong>Zero-PII</strong> : pas de téléphone, e-mail ni nom — UUID seulement
              (vide → généré). Canaux séparés par <code>|</code> (ex. <code>SMS|PUSH</code>).
            </div>
          </div>
        )}

        {tab === 'manual' && (
          <div className="batch-pane" role="tabpanel">
            <div className="batch-manual-scroll">
              <table className="data-table batch-manual-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>UUID</th>
                    <th>Source</th>
                    <th>Cible</th>
                    <th>Points</th>
                    <th>Langue</th>
                    <th>Aire</th>
                    <th>Canaux</th>
                    <th>Sexe</th>
                    <th>Âge</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {manualRows.map((row, i) => (
                    <tr key={i}>
                      <td className="data-table-muted">{i + 1}</td>
                      <td>
                        <input
                          className="input input-xs"
                          value={row.userUuid ?? ''}
                          onChange={e => patchManual(i, 'userUuid', e.target.value)}
                          placeholder="auto"
                          disabled={running}
                          aria-label={`UUID ligne ${i + 1}`}
                        />
                      </td>
                      <td>
                        <select
                          className="input input-xs"
                          value={row.sourceSector ?? ''}
                          onChange={e => patchManual(i, 'sourceSector', e.target.value)}
                          disabled={running}
                        >
                          {SECTORS.map(s => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="input input-xs"
                          value={row.targetSector ?? ''}
                          onChange={e => patchManual(i, 'targetSector', e.target.value)}
                          disabled={running}
                        >
                          {SECTORS.map(s => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          className="input input-xs"
                          type="number"
                          min={0}
                          value={row.availablePoints ?? ''}
                          onChange={e => patchManual(i, 'availablePoints', e.target.value)}
                          disabled={running}
                        />
                      </td>
                      <td>
                        <select
                          className="input input-xs"
                          value={row.languageCode ?? ''}
                          onChange={e => patchManual(i, 'languageCode', e.target.value)}
                          disabled={running}
                        >
                          {LANGUAGES.map(l => (
                            <option key={l.code} value={l.code}>
                              {l.code}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="input input-xs"
                          value={row.region ?? 'CM'}
                          onChange={e => patchManual(i, 'region', e.target.value)}
                          disabled={running}
                          aria-label={`Aire culturelle ligne ${i + 1}`}
                        >
                          <option value="CM">CM</option>
                          <option value="SN">SN</option>
                          <option value="NG">NG</option>
                          <option value="GQ">GQ</option>
                        </select>
                      </td>
                      <td>
                        <input
                          className="input input-xs"
                          value={row.channels ?? ''}
                          onChange={e => patchManual(i, 'channels', e.target.value)}
                          placeholder={CHANNELS.join('|')}
                          disabled={running}
                          title="Séparez par | — SMS|PUSH"
                        />
                      </td>
                      <td>
                        <select
                          className="input input-xs"
                          value={row.sex ?? 'NA'}
                          onChange={e => patchManual(i, 'sex', e.target.value)}
                          disabled={running}
                        >
                          {SEXES.map(s => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          className="input input-xs"
                          value={row.ageBucket ?? 'NA'}
                          onChange={e => patchManual(i, 'ageBucket', e.target.value)}
                          disabled={running}
                        >
                          {AGE_BUCKETS.map(a => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => removeManualRow(i)}
                          disabled={running || manualRows.length <= 1}
                          aria-label={`Supprimer ligne ${i + 1}`}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="batch-csv-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={addManualRow}
                disabled={running || manualRows.length >= BATCH_MAX_ROWS}
              >
                + Ajouter une ligne
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handlePreview}
                disabled={running}
              >
                Vérifier
              </button>
            </div>
          </div>
        )}

        <fieldset className="batch-options" disabled={running}>
          <legend>Options du lot</legend>
          <label className="batch-option">
            <input
              type="checkbox"
              checked={useDefaults}
              onChange={e => setUseDefaults(e.target.checked)}
            />
            Compléter les colonnes manquantes avec les presets opérateur
          </label>
          <label className="batch-option">
            <input
              type="checkbox"
              checked={fastMode}
              onChange={e => setFastMode(e.target.checked)}
            />
            Mode rapide (recommandé pour les lots)
          </label>
          <label className="batch-option">
            <input
              type="checkbox"
              checked={stopOnError}
              onChange={e => setStopOnError(e.target.checked)}
            />
            Arrêter à la première erreur
          </label>
        </fieldset>

        {parseErrors.length > 0 && (
          <div className="alert alert-error" role="alert">
            <ul className="batch-error-list">
              {parseErrors.slice(0, 8).map((err, i) => (
                <li key={i}>{err}</li>
              ))}
              {parseErrors.length > 8 && (
                <li>… et {parseErrors.length - 8} autre(s)</li>
              )}
            </ul>
          </div>
        )}

        {previewCount > 0 && !running && !finished && parseErrors.length === 0 && (
          <p className="modal-info" role="status">
            {previewCount} ligne(s) prête(s) — cliquez « Lancer le lot ».
          </p>
        )}

        {(running || finished) && total > 0 && (
          <div className="batch-progress" aria-live="polite">
            <div className="progress-row">
              <div className="batch-progress-meta">
                <span>
                  {done}/{total} traité(s)
                  {finished && (
                    <>
                      {' '}
                      · <strong className="batch-ok">{okCount} OK</strong>
                      {' / '}
                      <strong className="batch-fail">{failCount} échec(s)</strong>
                    </>
                  )}
                </span>
                <span>{progressPct}%</span>
              </div>
              <div className="progress-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
                <div className="progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            {outcomes.length > 0 && (
              <>
                {finished && (
                  <div className="batch-csv-actions" style={{ marginTop: '0.75rem' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleExportResults}
                    >
                      Export CSV résultats
                    </button>
                  </div>
                )}
                <div className="batch-results-scroll">
                <table className="data-table batch-results-table">
                  <thead>
                    <tr>
                      <th>Ligne</th>
                      <th>UUID</th>
                      <th>Statut</th>
                      <th>Score</th>
                      <th>Latence</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outcomes.map((o, i) =>
                      o ? (
                        <tr key={i}>
                          <td>{o.rowIndex}</td>
                          <td className="data-table-muted">
                            <code>{o.uuidPrefix ?? '—'}…</code>
                          </td>
                          <td>
                            {o.ok ? (
                              <span className="batch-ok">OK</span>
                            ) : (
                              <span className="batch-fail" title={o.error}>
                                Échec
                              </span>
                            )}
                          </td>
                          <td>{o.ok ? o.score?.toFixed(2) ?? '—' : '—'}</td>
                          <td className="data-table-muted">
                            {o.ok && o.latencyMs != null ? `${o.latencyMs} ms` : o.error ?? '—'}
                          </td>
                        </tr>
                      ) : null,
                    )}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
