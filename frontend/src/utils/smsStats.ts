/** Compteur caractères / segments SMS (GSM-7 vs Unicode simplifié). */
export function smsStats(text: string): {
  chars: number
  segments: number
  encoding: 'GSM-7' | 'Unicode'
  perSegment: number
  overLimit: boolean
} {
  const chars = text.length
  const hasUnicode = Array.from(text).some(c => (c.codePointAt(0) ?? 0) > 0x7f)
  const encoding = hasUnicode ? 'Unicode' : 'GSM-7'
  const single = encoding === 'GSM-7' ? 160 : 70
  const multi = encoding === 'GSM-7' ? 153 : 67

  let segments = chars === 0 ? 0 : 1
  if (chars > single) {
    segments = Math.ceil(chars / multi)
  }

  return {
    chars,
    segments,
    encoding,
    perSegment: chars <= single ? single : multi,
    overLimit: segments > 3,
  }
}
