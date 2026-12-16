export const UI_TOKENS = {
  layout: {
    appHeader:
      'relative h-12 border-b border-border-main bg-surface flex items-center justify-between px-3 shrink-0 z-40 text-text-main select-none',
    leftPanelBase: 'flex flex-col bg-surface border-border-main z-10 text-text-main',
    rightPanelBase: 'bg-app flex flex-col overflow-hidden relative',
    sectionTitle: 'text-xs font-black uppercase tracking-[0.2em] text-text-faint',
    sectionTitleMini: 'text-[10px] font-black uppercase tracking-[0.2em] text-text-faint',
  },

  modal: {
    overlay:
      'fixed inset-0 z-[110] flex items-center justify-center p-4 bg-overlay-bg backdrop-blur-sm',
    overlayHeavy:
      'fixed inset-0 z-[100] flex items-center justify-center p-4 bg-overlay-heavy',
    containerSm:
      'bg-surface w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden border border-border-main text-text-main',
    containerMd:
      'bg-surface w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden border border-border-main text-text-main',
    containerLg:
      'bg-surface w-full max-w-4xl rounded-[2.5rem] shadow-2xl overflow-hidden border border-border-main text-text-main',
    header:
      'flex items-center justify-between px-4 py-3.5 md:px-5 md:py-4 border-b border-border-subtle bg-surface-subtle shrink-0 text-text-main',
    footer:
      'px-6 py-3 border-t border-border-subtle bg-surface-subtle flex justify-end shrink-0',
    title: 'text-lg font-bold text-text-main',
    description: 'text-sm text-text-muted mt-2',
  },

  dropdown: {
    menu: 'absolute top-full left-0 mt-2 w-48 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main divide-y divide-border-subtle',
    menuLeftWide:
      'absolute top-full left-0 mt-2 w-60 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main divide-y divide-border-subtle',
    menuRight:
      'absolute top-full right-0 mt-2 w-48 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main divide-y divide-border-subtle',
    menuWide:
      'absolute top-full right-0 mt-2 w-64 bg-surface rounded-xl shadow-xl border border-border-main overflow-hidden z-50 text-text-main divide-y divide-border-subtle',
    header: 'px-3 py-2 bg-surface-subtle border-b border-border-subtle flex items-center justify-between',
    headerText: 'text-[10px] font-semibold text-text-faint tracking-wider uppercase',
    item: 'w-full text-left px-3 py-2 text-xs font-medium hover:bg-surface-subtle flex items-center justify-between transition-colors text-text-body hover:text-text-main cursor-pointer',
    itemActive:
      'w-full text-left px-3 py-2 text-xs font-semibold bg-surface-muted text-text-main flex items-center justify-between transition-colors cursor-pointer',
  },

  button: {
    primary:
      'px-4 py-2 bg-btn-primary-bg text-btn-primary-text rounded-xl text-xs font-semibold hover:bg-btn-primary-hover transition-colors active:scale-95 shadow-xs cursor-pointer whitespace-nowrap shrink-0',
    secondary:
      'px-3.5 py-2 bg-btn-secondary-bg text-btn-secondary-text rounded-xl text-xs font-semibold hover:bg-btn-secondary-hover transition-colors active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0',
    danger:
      'px-4 py-2 bg-red-500 text-white rounded-xl text-xs font-semibold hover:bg-red-600 transition-colors active:scale-95 shadow-xs cursor-pointer whitespace-nowrap shrink-0',
    actionPill:
      'flex items-center gap-1.5 px-2.5 py-1.5 bg-surface hover:bg-surface-subtle text-text-body rounded-lg text-xs font-medium transition-colors active:scale-95 border border-border-main shadow-2xs cursor-pointer whitespace-nowrap shrink-0',
    compactPill:
      'inline-flex items-center gap-1 px-2 py-1 bg-surface hover:bg-surface-subtle text-text-body hover:text-text-main rounded-lg text-[11px] font-medium transition-colors active:scale-95 border border-border-main shadow-2xs cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed',
    actionPillActive:
      'flex items-center gap-1.5 px-2.5 py-1.5 bg-btn-primary-bg text-btn-primary-text rounded-lg text-xs font-medium transition-colors active:scale-95 border border-btn-primary-bg shadow-2xs cursor-pointer whitespace-nowrap shrink-0',
    filePill:
      'flex items-center gap-1.5 px-2.5 py-1.5 bg-surface hover:bg-surface-subtle text-text-body hover:text-text-main rounded-xl text-xs font-semibold transition-all active:scale-95 border border-border-main shadow-2xs cursor-pointer whitespace-nowrap shrink-0',
    filePillActive:
      'flex items-center gap-1.5 px-2.5 py-1.5 bg-surface-muted text-text-main rounded-xl text-xs font-semibold transition-all active:scale-95 border border-border-main shadow-inner cursor-pointer whitespace-nowrap shrink-0',
    responsiveFilePill:
      'inline-flex items-center justify-center h-[30px] w-[30px] lg:w-auto lg:gap-1.5 lg:px-2.5 bg-surface hover:bg-surface-subtle text-text-body hover:text-text-main rounded-xl text-xs font-semibold transition-all active:scale-95 border border-border-main shadow-2xs cursor-pointer whitespace-nowrap shrink-0',
    responsiveFilePillActive:
      'inline-flex items-center justify-center h-[30px] w-[30px] lg:w-auto lg:gap-1.5 lg:px-2.5 bg-surface-muted text-text-main rounded-xl text-xs font-semibold transition-all active:scale-95 border border-border-main shadow-inner cursor-pointer whitespace-nowrap shrink-0',
    iconPill:
      'inline-flex items-center justify-center h-[30px] w-[30px] bg-surface hover:bg-surface-subtle text-text-muted hover:text-text-main rounded-xl transition-all active:scale-95 border border-border-main shadow-2xs cursor-pointer shrink-0',
    iconPillActive:
      'inline-flex items-center justify-center h-[30px] w-[30px] bg-surface-muted text-text-main rounded-xl transition-all active:scale-95 border border-border-main shadow-inner cursor-pointer shrink-0',
    splitGroup:
      'inline-flex items-stretch h-[30px] bg-surface rounded-xl border border-border-main shadow-2xs overflow-hidden shrink-0',
    splitGroupActive:
      'inline-flex items-stretch h-[30px] bg-btn-primary-bg text-btn-primary-text rounded-xl border border-btn-primary-bg shadow-2xs overflow-hidden shrink-0',
    splitPrimary:
      'inline-flex items-center gap-1.5 pl-2.5 pr-2 text-xs font-medium text-text-body hover:text-text-main hover:bg-surface-subtle transition-colors active:bg-surface-muted cursor-pointer whitespace-nowrap',
    splitPrimaryActive:
      'inline-flex items-center gap-1.5 pl-2.5 pr-2 text-xs font-medium text-btn-primary-text hover:bg-btn-primary-hover transition-colors cursor-pointer whitespace-nowrap',
    splitPrimaryCompact:
      'inline-flex items-center lg:gap-1.5 pl-2 pr-1.5 lg:pl-2.5 lg:pr-2 text-xs font-medium text-text-body hover:text-text-main hover:bg-surface-subtle transition-colors active:bg-surface-muted cursor-pointer whitespace-nowrap',
    splitPrimaryCompactActive:
      'inline-flex items-center lg:gap-1.5 pl-2 pr-1.5 lg:pl-2.5 lg:pr-2 text-xs font-medium text-btn-primary-text hover:bg-btn-primary-hover transition-colors cursor-pointer whitespace-nowrap',
    splitChevron:
      'inline-flex items-center justify-center px-1.5 border-l border-border-main text-text-faint hover:text-text-main hover:bg-surface-subtle transition-colors cursor-pointer',
    splitChevronOpen:
      'inline-flex items-center justify-center px-1.5 border-l border-border-main bg-surface-muted text-text-main transition-colors cursor-pointer',
    splitChevronActive:
      'inline-flex items-center justify-center px-1.5 border-l border-btn-primary-text/25 text-btn-primary-text/80 hover:text-btn-primary-text hover:bg-btn-primary-hover transition-colors cursor-pointer',
    forkPill:
      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-surface-subtle hover:bg-surface-hover text-text-main border border-border-main shadow-2xs hover:shadow-xs transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0',
    segmentedGroup:
      'flex items-center bg-surface-muted p-0.5 rounded-xl border border-border-main shadow-2xs shrink-0',
    segmentedItem:
      'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-surface/60 transition-colors active:scale-95 cursor-pointer whitespace-nowrap shrink-0',
    segmentedItemActive:
      'flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-surface text-text-main shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0',
    segmentedCompactItem:
      'auteur-top-view-tab flex items-center py-1 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-surface/60 active:scale-95 cursor-pointer whitespace-nowrap shrink-0',
    segmentedCompactItemActive:
      'auteur-top-view-tab flex items-center py-1 rounded-lg text-xs font-semibold bg-surface text-text-main shadow-xs cursor-pointer whitespace-nowrap shrink-0',
    iconClose:
      'p-1.5 hover:bg-surface-muted rounded-full transition-colors active:scale-90 text-text-faint hover:text-text-main cursor-pointer',
    iconGhost:
      'inline-flex items-center justify-center p-1.5 rounded-lg text-text-muted hover:text-text-main hover:bg-surface-muted transition-colors active:scale-95 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-text-muted disabled:cursor-not-allowed cursor-pointer shrink-0',
  },

  input: {
    search:
      'w-full pl-9 pr-8 py-2 bg-surface-muted hover:bg-surface-subtle focus:bg-surface text-xs text-text-body placeholder-text-placeholder rounded-xl border border-transparent focus:border-border-main shadow-inner focus:shadow-none transition-all outline-none',
    numberBox:
      'w-full bg-surface border border-border-main text-text-main rounded-xl px-2 py-1.5 text-xs font-mono focus:outline-none',
    field:
      'w-full bg-surface-subtle hover:bg-surface focus:bg-surface border border-border-main text-text-main placeholder-text-placeholder rounded-xl px-3 py-2 text-xs transition-colors outline-none focus:ring-1 focus:ring-border-main',
    label: 'text-[10px] font-semibold uppercase tracking-[0.16em] text-text-faint ml-1',
    labelMini: 'text-[10px] font-semibold uppercase tracking-wider text-text-faint',
  },

  ai: {
    sidebarDesktop:
      'relative flex flex-col h-full bg-surface border-l border-border-main text-text-main shrink-0 min-w-0',
    sidebarHeader:
      'flex items-center justify-between gap-2 px-3.5 h-10 border-b border-border-subtle bg-surface-subtle shrink-0',
    statusChip:
      'inline-flex items-center gap-1.5 rounded-lg border border-border-main bg-surface px-2 py-1 text-[11px] font-medium text-text-body hover:bg-surface-hover hover:text-text-main transition-colors cursor-pointer whitespace-nowrap shrink-0',
    suggestionCard:
      'rounded-xl border border-border-main bg-surface-subtle overflow-hidden shadow-2xs',
    suggestionHeader:
      'flex items-start justify-between gap-2 px-3 py-2.5 border-b border-border-subtle bg-surface',
    pillButton:
      'inline-flex items-center gap-1 rounded-lg border border-border-main bg-surface px-2 py-1 text-[11px] font-medium text-text-muted hover:bg-surface-subtle hover:text-text-main transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed',
    diffContainer:
      'rounded-lg border border-border-subtle bg-app font-mono text-[11px] leading-relaxed overflow-x-auto max-h-60 overflow-y-auto auteur-pane-scroll',
  },

  topology: {
    oner: {
      badge: 'auteur-phase-aesthetic',
      textVar: 'var(--phase-aesthetic-text)',
    },
    multicam: {
      badge: 'auteur-phase-logic',
      textVar: 'var(--phase-logic-text)',
    },
    montage: {
      badge: 'auteur-phase-intent',
      textVar: 'var(--phase-intent-text)',
    },
    mixed: {
      badge: 'auteur-phase-continuity',
      textVar: 'var(--phase-continuity-text)',
    },
    empty: {
      badge: 'auteur-phase-slate',
      textVar: 'var(--phase-slate-text)',
    },
  },
} as const;
