import { describe, expect, it } from 'vitest'
import {
  BATCH_MAX_ROWS,
  buildBatchResultsCsv,
  buildIncentiveCsvTemplate,
  findForbiddenPiiHeaders,
  parseIncentiveCsv,
  rowsFromManualTable,
  snippetMessage,
} from '@/utils/incentiveCsv'
import { DEFAULT_INCENTIVE_PRESET } from '@/utils/incentiveDefaults'
import { runBatchPool } from '@/utils/batchRunner'

const opts = {
  defaults: DEFAULT_INCENTIVE_PRESET,
  fastMode: true,
  useDefaultsForMissing: true,
}

describe('incentiveCsv — Zero-PII batch', () => {
  it('rejette les colonnes téléphone / e-mail', () => {
    expect(findForbiddenPiiHeaders(['userUuid', 'phone', 'email'])).toEqual([
      'phone',
      'email',
    ])
    const csv = 'userUuid,phone,sourceSector\n,677123456,RETAIL\n'
    const parsed = parseIncentiveCsv(csv, opts)
    expect(parsed.rows).toHaveLength(0)
    expect(parsed.errors[0]).toMatch(/Zero-PII/)
  })

  it('parse un CSV valide et génère un UUID si vide', () => {
    const csv = [
      'userUuid,sourceSector,targetSector,availablePoints,languageCode,region,channels,sex,ageBucket',
      ',BANKING,TELCO,850,fr,CM,SMS|PUSH,H,AGE_26_35',
    ].join('\n')
    const parsed = parseIncentiveCsv(csv, opts)
    expect(parsed.errors).toHaveLength(0)
    expect(parsed.rows).toHaveLength(1)
    expect(parsed.rows[0].request.sourceSector).toBe('BANKING')
    expect(parsed.rows[0].request.channels).toEqual(['SMS', 'PUSH'])
    expect(parsed.rows[0].request.fastMode).toBe(true)
    expect(parsed.rows[0].request.userUuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    )
  })

  it('complète les colonnes manquantes avec les presets', () => {
    const csv = 'sourceSector,targetSector\nRETAIL,HEALTH\n'
    const parsed = parseIncentiveCsv(csv, opts)
    expect(parsed.errors).toHaveLength(0)
    expect(parsed.rows[0].request.availablePoints).toBe(
      DEFAULT_INCENTIVE_PRESET.availablePoints,
    )
    expect(parsed.rows[0].request.languageCode).toBe(
      DEFAULT_INCENTIVE_PRESET.languageCode,
    )
  })

  it('refuse au-delà de BATCH_MAX_ROWS', () => {
    const header = 'sourceSector,targetSector'
    const lines = Array.from({ length: BATCH_MAX_ROWS + 1 }, () => 'RETAIL,HEALTH')
    const parsed = parseIncentiveCsv([header, ...lines].join('\n'), opts)
    expect(parsed.rows).toHaveLength(0)
    expect(parsed.errors[0]).toMatch(/Maximum/)
  })

  it('produit un modèle CSV téléchargeable', () => {
    const tpl = buildIncentiveCsvTemplate(DEFAULT_INCENTIVE_PRESET)
    expect(tpl).toContain('userUuid,sourceSector,targetSector')
    expect(tpl.split('\n').length).toBeGreaterThan(2)
  })

  it('accepte la saisie manuelle', () => {
    const parsed = rowsFromManualTable(
      [
        {
          sourceSector: 'TELCO',
          targetSector: 'RETAIL',
          availablePoints: '320',
          languageCode: 'camfranglais',
          region: 'CM',
          channels: 'SMS',
          sex: 'F',
          ageBucket: 'AGE_18_25',
        },
      ],
      opts,
    )
    expect(parsed.errors).toHaveLength(0)
    expect(parsed.rows[0].request.languageCode).toBe('camfranglais')
  })
})

describe('batchRunner — concurrency pool', () => {
  it('respecte la concurrence et l’ordre des résultats', async () => {
    const started: number[] = []
    const results = await runBatchPool(
      [10, 20, 30, 40],
      async (n, i) => {
        started.push(i)
        await new Promise(r => setTimeout(r, 15))
        return n * 2
      },
      { concurrency: 2 },
    )
    expect(results.map(r => (r.ok ? r.value : null))).toEqual([20, 40, 60, 80])
  })

  it('stopOnError laisse les suivants non traités', async () => {
    const results = await runBatchPool(
      [1, 2, 3],
      async (n) => {
        if (n === 2) throw new Error('boom')
        await new Promise(r => setTimeout(r, 5))
        return n
      },
      { concurrency: 1, stopOnError: true },
    )
    expect(results[0].ok).toBe(true)
    expect(results[1].ok).toBe(false)
    expect(results[2].ok).toBe(false)
    if (!results[2].ok) {
      expect(results[2].error).toMatch(/Non traité|Annulé/)
    }
  })
})

describe('batch results CSV export', () => {
  it('exporte uuid, secteurs, statut, latence et snippet sans PII', () => {
    const csv = buildBatchResultsCsv([
      {
        uuid: '550e8400-e29b-41d4-a716-446655440000',
        sourceSector: 'RETAIL',
        targetSector: 'HEALTH',
        status: 'OK',
        latencyMs: 1200,
        score: 0.82,
        messageSnippet: '[CIVILITE], vos [SOLDE_POINTS] points',
      },
      {
        uuid: '660e8400-e29b-41d4-a716-446655440001',
        sourceSector: 'BANKING',
        targetSector: 'TELCO',
        status: 'ECHEC',
        error: 'timeout',
      },
    ])
    expect(csv).toContain('userUuid,sourceSector,targetSector,status,latencyMs,score,messageSnippet,error')
    expect(csv).toContain('550e8400-e29b-41d4-a716-446655440000')
    expect(csv).toContain('RETAIL')
    expect(csv).toContain('OK')
    expect(csv).toContain('1200')
    expect(csv).toContain('timeout')
    expect(csv.toLowerCase()).not.toMatch(/phone|email|677/)
  })

  it('tronque le message pour le snippet', () => {
    expect(snippetMessage('abc')).toBe('abc')
    expect(snippetMessage('x'.repeat(200)).length).toBe(120)
    expect(snippetMessage(null)).toBe('')
  })

  it('expose un plafond BATCH_MAX_ROWS positif', () => {
    expect(BATCH_MAX_ROWS).toBeGreaterThanOrEqual(1)
    expect(BATCH_MAX_ROWS).toBeLessThanOrEqual(500)
  })
})
