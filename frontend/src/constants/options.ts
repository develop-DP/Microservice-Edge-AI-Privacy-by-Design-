import type { LanguageCode, Sector } from '@/types/api'

export const SECTORS: Sector[] = ['RETAIL', 'HEALTH', 'TRANSPORT']

export const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'fr', label: 'Français' },
  { code: 'en', label: 'English' },
  { code: 'camfranglais', label: 'Camfranglais' },
  { code: 'pidgin', label: 'Pidgin' },
]
