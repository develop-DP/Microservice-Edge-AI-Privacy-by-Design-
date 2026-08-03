/**
 * Platform design tokens — alignés sur frontend/Front-End/platformStyles.ts (RegTech).
 * Retourne des noms de classes CSS custom (variables :root) — pas de Tailwind.
 * Utilisé par DashboardLayout et les composants shell.
 */

export type ThemeMode = 'light' | 'dark'

type NavLinkState = 'active' | 'idle'

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ')
}

export const platform = {
  // ── Shell ──────────────────────────────────────────────────────────────────

  /** Classe racine de la grille shell (data-theme est géré par ThemeProvider sur <html>). */
  page: (_mode: ThemeMode) => 'dash',

  /** Sidebar — s'ouvre en mobile avec is-open. */
  sidebar: (isOpen: boolean) => cx('dash-sidebar', isOpen && 'is-open'),

  /** Lien de navigation actif / inactif. */
  navLink: (state: NavLinkState) => cx('dash-nav-link', state === 'active' && 'active'),

  // ── Topbar ─────────────────────────────────────────────────────────────────

  /** Bouton icône dans la topbar (notifs, thème). */
  topbarIconButton: 'dash-icon-btn',

  /** Bouton bascule de thème — amber en mode sombre. */
  themeToggle: (isDark: boolean) => cx('dash-theme-toggle', isDark && 'is-dark'),

  // ── Panels ─────────────────────────────────────────────────────────────────

  /** Lien texte dans un panel header (ex. « Voir tout »). */
  panelButton: 'dash-panel-link',

  /** Carte panel de base. */
  panel: 'panel dash-panel',

  /** Carte panel avec fond de formulaire. */
  formCard: 'form-card dash-panel',

  /** Carte panel résultat. */
  resultCard: 'result-card dash-panel',

  // ── Badges ─────────────────────────────────────────────────────────────────

  /** Badge de service (status pill compact). */
  svcBadge: (state: 'ok' | 'warn' | 'off' | 'muted') => `dash-svc-badge is-${state}`,

  /** Pill de statut colorée. */
  statusBadge: (
    tone: 'green' | 'amber' | 'red' | 'blue' | 'violet' | 'muted',
  ) => `status-badge status-badge--${tone}`,

  /** Pill générique. */
  pill: (tone: 'ok' | 'warn' | 'muted' | 'indigo') => `pill pill-${tone}`,

  // ── Boutons ────────────────────────────────────────────────────────────────

  /** Bouton primaire (indigo). */
  btnPrimary: 'btn btn-primary',

  /** Bouton secondaire transparent. */
  btnGhost: 'btn btn-ghost',

  /** Bouton destructif. */
  btnDanger: 'btn btn-danger',

  /** Bouton xs. */
  btnXs: (variant: 'primary' | 'ghost' | 'danger' = 'ghost') =>
    `btn btn-${variant} btn-xs`,

  // ── Formulaires ────────────────────────────────────────────────────────────

  /** Input standard. */
  input: 'input',

  /** Input monospace. */
  inputMono: 'input input-mono',

  /** Textarea redimensionnable. */
  textarea: 'input textarea',

  // ── Feedback ───────────────────────────────────────────────────────────────

  /** Alerte d'erreur. */
  alertError: 'alert alert-error',

  /** Alerte douce (info). */
  alertSoft: 'alert alert-soft',

  // ── KPI ────────────────────────────────────────────────────────────────────

  /** Grille KPI 4 colonnes. */
  kpiGrid4: 'kpi-grid kpi-grid--4',

  /** Grille KPI benchmark. */
  kpiGridBench: 'kpi-grid kpi-grid--bench',

  // ── Compliance / ops ───────────────────────────────────────────────────────

  /** Dot de conformité coloré. */
  complianceDot: (state: 'ok' | 'warn' | 'muted') =>
    `ops-compliance-item ${state === 'ok' ? 'is-ok' : state === 'warn' ? 'is-warn' : 'is-muted'}`,
} as const
