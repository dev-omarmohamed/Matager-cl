/* ═══════════════════════════════════════════════════════════════════════════
   DASHBOARD CLASS TOKENS — Ledger system
   All colour comes from CSS variables so light/dark parity is automatic.
   ═══════════════════════════════════════════════════════════════════════════ */

export const surface =
  "bg-[var(--color-surface)] border border-[var(--color-border)] rounded-[10px] shadow-[var(--shadow-glass-card)] transition-[border-color,box-shadow,background-color] duration-200 ease-out hover:border-[var(--color-border-hover)]";

export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--color-primary-light)_55%,transparent)] focus-visible:ring-offset-0";

export const divider = "border-[var(--color-border-subtle)]";

export const eyebrow =
  "text-[10px] font-semibold ltr:uppercase ltr:tracking-[0.11em] text-[var(--color-text-muted)] font-ui";

export const numeric =
  "font-mono tabular-nums tracking-[-0.03em]";

const btnBase = `inline-flex items-center justify-center gap-1.5 rounded-md font-ui font-semibold whitespace-nowrap select-none transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out active:translate-y-px disabled:opacity-45 disabled:pointer-events-none disabled:translate-y-0 ${focusRing}`;

export const btnPrimary = `${btnBase} px-3 py-2 text-xs text-[var(--color-btn-primary-text)] bg-[var(--color-btn-primary-bg)] border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-[var(--color-primary-dark)]`;

export const btnGhost = `${btnBase} px-2.5 py-1.5 text-[11px] text-[var(--color-text-secondary)] bg-transparent border border-[var(--color-border)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] hover:border-[var(--color-border-hover)]`;

export const btnGhostSolid = `${btnBase} px-2.5 py-1.5 text-[11px] text-[var(--color-text-secondary)] bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border)]`;

export const btnIcon = `${btnBase} w-8 h-8 sm:w-7 sm:h-7 text-[12px] text-[var(--color-text-secondary)] bg-[var(--color-surface-elevated)] border border-[var(--color-border-subtle)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-border)]`;

export const btnIconDanger = `${btnBase} w-8 h-8 sm:w-7 sm:h-7 text-[12px] text-[var(--color-status-red)] bg-[var(--color-status-red-bg)] border border-[var(--color-status-red-border)] hover:bg-[var(--color-status-red)] hover:text-white`;

export const inputCls = `w-full rounded-md bg-[var(--color-surface-elevated)] border border-[var(--color-border)] px-3 py-2 text-[16px] sm:text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] font-ui transition-[border-color,box-shadow,background-color] duration-150 focus:outline-none focus:border-[var(--color-primary-light)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--color-primary-light)_18%,transparent)] hover:border-[var(--color-border-hover)] disabled:opacity-60`;

export const selectCls = `${inputCls} appearance-none pe-7`;

export const scrollNone =
  "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

export const tableWrap =
  "overflow-auto rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)]";

export const table =
  "w-full text-xs tabular-nums [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-[1] [&_thead_th]:bg-[var(--color-surface-elevated)] [&_thead_th]:px-3.5 [&_thead_th]:py-2.5 [&_thead_th]:text-start [&_thead_th]:text-[10px] [&_thead_th]:font-semibold ltr:[&_thead_th]:uppercase ltr:[&_thead_th]:tracking-[0.09em] [&_thead_th]:text-[var(--color-text-muted)] [&_thead_th]:border-b [&_thead_th]:border-[var(--color-border)] [&_tbody_td]:px-3.5 [&_tbody_td]:py-2.5 [&_tbody_td]:border-b [&_tbody_td]:border-[var(--color-border-subtle)] [&_tbody_tr]:transition-colors [&_tbody_tr]:duration-150 [&_tbody_tr:hover]:bg-[var(--color-surface-hover)] [&_tbody_tr:last-child_td]:border-b-0";
