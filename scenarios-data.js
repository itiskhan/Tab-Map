/*
 * Tab Map — scenario definitions.
 *
 * Exposes `window.TabMapData = { wcag, scenarios }`. The engine in app.js never
 * hard-codes a scenario: it renders `scenario.render(ctx)` into the wireframe
 * stage, then derives the live Tab sequence from the resulting DOM.
 *
 * Scenario schema (append to `scenarios` to add one):
 *   id          string   Stable key, used for tabs, session state and DOM ids.
 *   name        string   Scenario tab label.
 *   challenge   string   What goes wrong for a real person without a mouse.
 *   context     string   Enterprise context cue.
 *   caption     string   One 12–15 word line under the scenario tabs (challenge + context combined).
 *                        `challenge` and `context` stay separate in the handoff report.
 *   landmarks   Array<{ tag, label, depth }>  Semantic landmark tree for the report.
 *   render(ctx) => HTML  ctx = { broken: boolean, overlay: string | null }. Markup contract:
 *       [data-tm-stop="key"]       page-level focusable element or composite container.
 *       [data-tm-composite="kind"] composite container ("toolbar" | "grid" | "tabs" | "tree" | "radiogroup").
 *       [data-tm-focus="row"]      on a grid: rows (not cells) take roving focus.
 *       [data-tm-item="key"]       composite child that takes part in roving tabindex.
 *       [data-tm-flat]             composite child that becomes its own Tab stop when roving is removed.
 *       [data-tm-label="text"]     human label for a composite child or unlabelled field.
 *       [data-tm-excluded="text"]  static element that must never receive focus.
 *       [data-tm-pointer-only="t"] mouse-only control that keyboard users cannot reach.
 *       [data-tm-landmark="tag"]   region outlined by the Landmarks toggle.
 *       [data-tm-landmark-label]   text shown on the landmark outline.
 *       [data-tm-scroll]           scroll container (Focus Overlay clips to it).
 *       [data-tm-sticky="name"]    floating bar that can obscure focus (WCAG 2.4.11 / 2.4.12).
 *       [data-tm-overlay="name"]   drawer or dialog; [hidden] when closed.
 *       [data-tm-opens="name"]     trigger that opens an overlay; focus returns here.
 *       [data-tm-close]            closes its overlay (value "confirm" marks the commit action).
 *       [data-tm-initial]          receives focus when its overlay opens.
 *       [data-tm-destructive]      irreversible action.
 *       [data-tm-trap]             Tab wraps inside this overlay.
 *       [data-tm-return]           closing this overlay returns focus to its trigger.
 *       [data-tm-noesc]            this overlay ignores Esc.
 *       [data-tm-background]       made `inert` while an `aria-modal` overlay is open.
 *       [data-tm-scrim]            dimming layer shown with the modal overlay.
 *       [data-tm-slot="overlay-state"]  header slot that hosts the Overlay State control.
 *       [data-tm-disclosure]       button[aria-expanded][aria-controls] that shows / hides a panel.
 *       [data-tm-selcount]         live "N selected" text for the multi-select grid.
 *       [data-tm-clear-selection]  clears every checkbox in the multi-select grid.
 *       [data-tm-loads] / [data-tm-title-value]  row that loads into [data-tm-detail-key],
 *                                  [data-tm-detail-head], [data-tm-detail-field] and [data-tm-status].
 *       [data-tm-column] / [data-tm-column-name] / [data-tm-cards] / [data-tm-card] /
 *       [data-tm-count] / [data-tm-move-to]
 *                                  board lanes and the menu items that move a card between them.
 *       [data-tm-skip] / [data-tm-main] / [data-tm-banner] / [data-tm-dismiss] / [data-tm-sort]
 *   stops       { [key]: StopDef }  Engineering definition for each data-tm-stop key.
 *       StopDef = { label, pattern, keys[], contract, std (ref | ref[]; ref = '2.4.3' | 'APG'),
 *                   spec: { aria, keys, focus, note? }, issue?: { std, fix, why? },
 *                   composite?: { kind, role, itemPattern, report[] } }
 *                 Accessible name/description sources are measured from the rendered stop
 *                 (aria-label, aria-labelledby, label, visible text, aria-describedby, or none).
 *   broken      { failing: string[], issues: Array<{ std, text }>, caption?,
 *                 flatten?: string[] }  Composite keys the Broken spec flattens (default: all).
 *   qa          Array<{ level: 'A' | 'AA' | 'AAA benchmark' | 'APG', text }>
 *   contracts?  Array<{ title, std: ref[], lines[] }>  Overlay and placement contracts for the report.
 *   hops?       Array<{ label, from, to, overlay? }>  Selectors; the report measures Tab presses between them.
 *   arcs?       Array<{ spec?, kind: 'loop' | 'return' | 'leak' | 'pass' | 'pad', from, to?, label, tone? }>
 *                 Extra Focus Overlay annotations, drawn only when both selectors are visible.
 *   overlayStates?  Array<{ id, label, caption }>, defaultOverlay?: id
 *
 * Copy strings may wrap code in backticks; the engine renders them as <code>
 * in the UI and leaves them as-is in the Markdown report.
 */
(function (global) {
  'use strict';

  var WCAG = {
    '2.1.1': { name: 'Keyboard', level: 'A', plain: 'Everything works with a keyboard alone.' },
    '2.1.2': { name: 'No Keyboard Trap', level: 'A', plain: 'Keyboard users can always move away again.' },
    '2.1.4': { name: 'Character Key Shortcuts', level: 'A', plain: 'Single-letter shortcuts never fire while typing.' },
    '2.4.1': { name: 'Bypass Blocks', level: 'A', plain: 'Users can skip repeated menus and jump to the content.' },
    '2.4.3': { name: 'Focus Order', level: 'A', plain: 'Tab moves through the page in an order that makes sense.' },
    '3.2.1': { name: 'On Focus', level: 'A', plain: 'Landing on something never triggers a surprise change.' },
    '4.1.2': { name: 'Name, Role, Value', level: 'A', plain: 'Screen readers can tell what it is, what it is called, and its state.' },
    '2.4.7': { name: 'Focus Visible', level: 'AA', plain: 'You can always see where keyboard focus is.' },
    '2.4.11': { name: 'Focus Not Obscured (Minimum)', level: 'AA', plain: 'The focused item is never fully hidden behind sticky bars.' },
    '2.5.7': { name: 'Dragging Movements', level: 'AA', plain: 'Anything you can drag also works without dragging.' },
    '2.4.12': { name: 'Focus Not Obscured (Enhanced)', level: 'AAA', plain: 'The focused item is never even partly hidden.' },
    '2.4.13': { name: 'Focus Appearance', level: 'AAA', plain: 'The focus ring is thick and high-contrast.' }
  };

  var ICON = {
    bell: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3L4 11Z"/><path d="M6.5 14a1.5 1.5 0 0 0 3 0"/></svg>',
    alert: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M8 2 14.5 13.5h-13L8 2Z"/><path d="M8 6.5v3"/><path d="M8 11.75v.01"/></svg>',
    info: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6"/><path d="M8 7.25V11"/><path d="M8 5v.01"/></svg>',
    more: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="3.5" cy="8" r="1.25"/><circle cx="8" cy="8" r="1.25"/><circle cx="12.5" cy="8" r="1.25"/></svg>',
    close: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
    caret: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 6.5 8 9.5l3-3"/></svg>',
    sort: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5.5 6 8 3.5 10.5 6"/><path d="M5.5 10 8 12.5 10.5 10"/></svg>',
    chevR: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M6.5 4.5 10 8l-3.5 3.5"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M8 3.5v9M3.5 8h9"/></svg>',
    grip: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/></svg>'
  };

  function menu(id, label, items) {
    return '<ul class="tm-w-menu" role="menu" id="tm-w-menu-' + id + '" aria-label="' + label + '" hidden>' +
      items.map(function (t) {
        var text = typeof t === 'string' ? t : t.text;
        var attrs = typeof t === 'string' ? '' : ' ' + t.attrs;
        return '<li role="none"><button type="button" role="menuitem" tabindex="-1"' + attrs + '>' + text + '</button></li>';
      }).join('') + '</ul>';
  }

  /* ---------------------------------------------------------------------- */
  /* Scenario 1 · Operations Dashboard                                       */
  /* ---------------------------------------------------------------------- */

  var KPIS = [
    { id: 'kpi1', title: 'Uptime', metric: '99.94%', status: 'Healthy', tone: 'ok', tip: 'Rolling 30-day availability across regions.' },
    { id: 'kpi2', title: 'Error rate', metric: '1.4%', status: 'Degraded', tone: 'fail', tip: 'Share of 5xx responses in the last hour.' },
    { id: 'kpi3', title: 'Latency', metric: '410ms', status: 'Warning', tone: 'warn', tip: 'p95 response time in the last hour.' }
  ];

  var ROWS = [
    { id: 'r1', service: 'api-gateway', status: 'Healthy', tone: 'ok', updated: '2m ago' },
    { id: 'r2', service: 'billing-worker', status: 'Degraded', tone: 'fail', updated: '6m ago' },
    { id: 'r3', service: 'search-index', status: 'Queued', tone: 'neutral', updated: '12m ago' }
  ];

  function kpiCard(k, broken) {
    var head =
      '<div class="tm-w-kpi-head">' +
        '<h3 class="tm-w-kpi-h"><a href="#" class="tm-w-kpi-title" id="tm-w-' + k.id + '-title" data-tm-stop="' + k.id + '-title">' + k.title + '</a></h3>' +
        '<span class="tm-w-kpi-tools">' +
          '<span class="tm-w-tipwrap">' +
            '<button type="button" class="tm-w-icon tm-w-info" aria-label="About ' + k.title + '" aria-describedby="' + (broken && k.id === 'kpi1' ? 'tm-w-tip-missing' : 'tm-w-tip-' + k.id) + '" data-tm-stop="' + k.id + '-info">' + ICON.info + '</button>' +
            '<span role="tooltip" id="tm-w-tip-' + k.id + '" class="tm-w-tip">' + k.tip + '</span>' +
          '</span>' +
          '<span class="tm-w-menuwrap">' +
            '<button type="button" class="tm-w-icon" aria-label="' + k.title + ' actions" aria-haspopup="menu" aria-expanded="false" aria-controls="tm-w-menu-' + k.id + '" data-tm-stop="' + k.id + '-more">' + ICON.more + '</button>' +
            menu(k.id, k.title + ' actions', ['Pin to top', 'Set alert', 'Export CSV']) +
          '</span>' +
        '</span>' +
      '</div>';
    var body =
      '<p class="tm-w-metric" data-tm-excluded="' + k.title + ' metric value">' + k.metric + '</p>' +
      '<span class="tm-w-pill tm-w-pill--' + k.tone + '" data-tm-excluded="' + k.title + ' status pill"' +
        (broken ? ' tabindex="0" data-tm-stop="' + k.id + '-pill"' : '') + '>' + k.status + '</span>';

    if (broken) {
      return '<div class="tm-w-kpi is-clickable" role="link" tabindex="0" aria-label="Open ' + k.title + '" data-tm-stop="' + k.id + '-card">' + head + body + '</div>';
    }
    return '<article class="tm-w-kpi" aria-labelledby="tm-w-' + k.id + '-title">' + head + body + '</article>';
  }

  function gridRow(r, i) {
    return '<div role="row" class="tm-w-row" aria-rowindex="' + (i + 2) + '" aria-selected="false">' +
      '<div role="gridcell" class="tm-w-cell"><input type="checkbox" class="tm-w-check" aria-label="Select ' + r.service + '" data-tm-item="g-' + r.id + '-select" data-tm-label="Select ' + r.service + '"></div>' +
      '<div role="gridcell" class="tm-w-cell" data-tm-item="g-' + r.id + '-service" data-tm-label="' + r.service + '">' + r.service + '</div>' +
      '<div role="gridcell" class="tm-w-cell" data-tm-item="g-' + r.id + '-status" data-tm-label="' + r.service + ' status: ' + r.status + '"><span class="tm-w-pill tm-w-pill--' + r.tone + '">' + r.status + '</span></div>' +
      '<div role="gridcell" class="tm-w-cell tm-w-cell--split"><span class="tm-w-muted">' + r.updated + '</span>' +
        '<button type="button" class="tm-w-btn tm-w-btn--sm" aria-label="Inspect ' + r.service + '" data-tm-item="g-' + r.id + '-inspect" data-tm-label="Inspect ' + r.service + '">Inspect</button></div>' +
    '</div>';
  }

  function renderOps(ctx) {
    var broken = !!(ctx && ctx.broken);
    return '' +
      '<div class="tm-w-skiprow">' +
        '<a href="#tm-w-main" class="tm-w-skip" data-tm-stop="skip" data-tm-skip>Skip to main content<span class="tm-w-skip-note" aria-hidden="true">sr-only (focus-revealed)</span></a>' +
      '</div>' +
      '<header class="tm-w-header" data-tm-landmark="header" data-tm-landmark-label="<header>">' +
        '<span class="tm-w-brand"><span class="tm-w-logo" aria-hidden="true"></span>Ops Console</span>' +
        '<nav class="tm-w-nav" aria-label="Wireframe primary" data-tm-landmark="nav" data-tm-landmark-label="<nav> Primary">' +
          '<a href="#" class="tm-w-navlink" aria-current="page" data-tm-stop="nav-overview">Overview</a>' +
          '<a href="#" class="tm-w-navlink" data-tm-stop="nav-systems">Systems</a>' +
          '<a href="#" class="tm-w-navlink" data-tm-stop="nav-incidents">Incidents</a>' +
        '</nav>' +
        '<span class="tm-w-header-tools">' +
          '<button type="button" class="tm-w-icon"' + (broken ? '' : ' aria-label="Notifications"') + ' data-tm-stop="bell">' + ICON.bell + '</button>' +
          '<span class="tm-w-menuwrap">' +
            '<button type="button" class="tm-w-btn tm-w-profile" aria-haspopup="menu" aria-expanded="false" aria-controls="tm-w-menu-profile" data-tm-stop="profile">' +
              '<span class="tm-w-avatar" aria-hidden="true">JR</span>Profile' + ICON.caret + '</button>' +
            menu('profile', 'Profile', ['Account', 'Preferences', 'Sign out']) +
          '</span>' +
        '</span>' +
      '</header>' +
      '<section class="tm-w-banner" role="region" aria-label="Incident" data-tm-banner data-tm-landmark="section" data-tm-landmark-label="<section> Incident">' +
        '<span class="tm-w-banner-icon">' + ICON.alert + '</span>' +
        '<p class="tm-w-banner-text">Degraded API latency</p>' +
        '<a href="#" class="tm-w-link" data-tm-stop="banner-log">View log</a>' +
        '<button type="button" class="tm-w-icon tm-w-banner-close" aria-label="Dismiss incident banner" data-tm-stop="banner-close" data-tm-dismiss>' + ICON.close + '</button>' +
      '</section>' +
      '<div class="tm-w-main" id="tm-w-main" tabindex="-1" data-tm-main data-tm-landmark="main" data-tm-landmark-label="<main>">' +
        '<h2 class="tm-w-h" data-tm-excluded="Operations overview heading">Operations overview</h2>' +
        '<div class="tm-w-kpis">' + KPIS.map(function (k) { return kpiCard(k, broken); }).join('') + '</div>' +
        '<div class="tm-w-filters">' +
          '<label class="tm-w-search"><span class="tm-w-sr">Search services</span>' +
            '<input type="search" class="tm-w-input" placeholder="Search services" data-tm-stop="search"></label>' +
          '<div role="toolbar" aria-label="Filters" class="tm-w-toolbar" data-tm-composite="toolbar" data-tm-stop="toolbar">' +
            '<span class="tm-w-menuwrap"><button type="button" class="tm-w-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="tm-w-menu-region" data-tm-item="tb-region" data-tm-label="Region ▾">Region' + ICON.caret + '</button>' +
              menu('region', 'Region', ['All regions', 'us-east-1', 'eu-west-1']) + '</span>' +
            '<span class="tm-w-menuwrap"><button type="button" class="tm-w-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="tm-w-menu-status" data-tm-item="tb-status" data-tm-label="Status ▾">Status' + ICON.caret + '</button>' +
              menu('status', 'Status', ['Any status', 'Healthy', 'Degraded', 'Queued']) + '</span>' +
            '<button type="button" class="tm-w-btn" data-tm-item="tb-refresh" data-tm-label="Refresh">Refresh</button>' +
          '</div>' +
        '</div>' +
        '<h3 class="tm-w-h3" id="tm-w-grid-caption" data-tm-excluded="Services grid heading">Services</h3>' +
        '<div role="grid" class="tm-w-grid" aria-labelledby="tm-w-grid-caption" aria-rowcount="4" aria-colcount="4" aria-multiselectable="true" data-tm-composite="grid" data-tm-stop="grid">' +
          '<div role="row" class="tm-w-row tm-w-row--head" aria-rowindex="1">' +
            '<div role="columnheader" class="tm-w-cell" data-tm-item="g-h-select" data-tm-label="Select column header">Select</div>' +
            '<div role="columnheader" class="tm-w-cell" data-tm-item="g-h-service" data-tm-label="Service column header">Service</div>' +
            '<div role="columnheader" class="tm-w-cell" data-tm-item="g-h-status" data-tm-label="Status column header">Status</div>' +
            '<div role="columnheader" class="tm-w-cell" aria-sort="none"><button type="button" class="tm-w-sort" data-tm-sort data-tm-item="g-h-updated" data-tm-label="Sort by Updated">Updated' + ICON.sort + '</button></div>' +
          '</div>' +
          ROWS.map(gridRow).join('') +
        '</div>' +
        '<nav class="tm-w-pager" aria-label="Wireframe pagination" data-tm-landmark="nav" data-tm-landmark-label="<nav> Pagination">' +
          '<a href="#" class="tm-w-pagelink" data-tm-stop="page-prev">Previous</a>' +
          '<a href="#" class="tm-w-pagelink" aria-current="page" data-tm-stop="page-1">1</a>' +
          '<a href="#" class="tm-w-pagelink" data-tm-stop="page-2">2</a>' +
          '<a href="#" class="tm-w-pagelink" data-tm-stop="page-next">Next</a>' +
        '</nav>' +
      '</div>';
  }

  var GUARD_NAV = 'Linear DOM order, left to right. No `tabindex` attribute needed on native links.';

  var opsStops = {
    'skip': {
      label: 'Skip to main content', pattern: 'Skip link', keys: ['Tab', 'Enter'],
      contract: 'a[href="#main"] · sr-only (focus-revealed)', std: '2.4.1',
      spec: {
        aria: 'Native `<a href="#main">` as the first focusable element; target is `<main id="main" tabindex="-1">`.',
        keys: '`Tab` #1 reveals it; `Enter` moves focus to `<main>`.',
        focus: 'Visually hidden until `:focus`, never `display: none` (it must stay focusable).'
      }
    },
    'nav-overview': {
      label: 'Overview', pattern: 'Link', keys: ['Tab'], contract: 'nav > a[aria-current="page"]', std: '2.4.3',
      spec: { aria: '`<nav aria-label="Primary">` with native links; `aria-current="page"` on the active link.', keys: '`Tab` / `Shift+Tab`; `Enter` follows the link.', focus: GUARD_NAV }
    },
    'nav-systems': {
      label: 'Systems', pattern: 'Link', keys: ['Tab'], contract: 'nav > a[href]', std: '2.4.3',
      spec: { aria: 'Native `<a href>` inside the primary `<nav>`.', keys: '`Tab` / `Shift+Tab`; `Enter` follows the link.', focus: GUARD_NAV }
    },
    'nav-incidents': {
      label: 'Incidents', pattern: 'Link', keys: ['Tab'], contract: 'nav > a[href]', std: '2.4.3',
      spec: { aria: 'Native `<a href>` inside the primary `<nav>`.', keys: '`Tab` / `Shift+Tab`; `Enter` follows the link.', focus: GUARD_NAV }
    },
    'bell': {
      label: 'Notifications', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'button[aria-label="Notifications"]', std: '4.1.2',
      spec: { aria: 'Icon-only `<button>` with `aria-label`; never a bare clickable `<div>`.', keys: '`Enter` / `Space` opens notifications.', focus: 'If a panel opens, `Esc` closes it and returns focus to this button.' }
    },
    'profile': {
      label: 'Profile menu', pattern: 'Menu', keys: ['Tab', 'Enter', '↓', 'Esc'], contract: 'button[aria-haspopup="menu"][aria-expanded]', std: '2.1.2',
      spec: {
        aria: 'Menu button: `aria-haspopup="menu"`, `aria-expanded` toggles; popup is `role="menu"` with `role="menuitem"` children.',
        keys: '`Enter` / `Space` / `↓` opens and focuses the first item; `↑` `↓` move; `Esc` closes.',
        focus: '`Esc` or `Tab` closes the menu and returns focus to the trigger. Never trap focus.'
      }
    },
    'banner-log': {
      label: 'View log', pattern: 'Link', keys: ['Tab'], contract: 'section[role="region"] a[href]', std: '2.4.3',
      spec: { aria: 'Banner is `<section role="region" aria-label="Incident">`; the alert icon is decorative (`aria-hidden="true"`).', keys: '`Enter` follows the link.', focus: 'Reached after the header, before `<main>`. The skip link bypasses it.' }
    },
    'banner-close': {
      label: 'Dismiss incident banner', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'button[aria-label="Dismiss incident banner"]', std: '2.4.3',
      spec: { aria: 'Icon-only `<button>` with an explicit accessible name.', keys: '`Enter` / `Space` dismisses.', focus: 'On dismiss, move focus to the next logical stop. Never drop focus to `<body>`.' }
    },
    'search': {
      label: 'Search services', pattern: 'Input', keys: ['Tab', 'type'], contract: 'input[type="search"] · outside role="toolbar"', std: '2.1.1',
      spec: {
        aria: 'Labelled `<input type="search">`, placed as its own Tab stop right before the toolbar.',
        keys: '`←` `→` edit text; `Tab` moves on to the Filter toolbar.',
        focus: 'Keep the text input OUTSIDE `role="toolbar"` so arrow keys edit text instead of moving focus.'
      }
    },
    'toolbar': {
      label: 'Filter toolbar', pattern: 'Toolbar', keys: ['Tab', '← →', 'Home', 'End'], contract: 'role="toolbar" · roving tabindex="0/-1"', std: 'APG',
      composite: {
        kind: 'toolbar', role: 'toolbar', itemPattern: 'Toolbar item',
        report: [
          '`role="toolbar"` with `aria-label="Filters"` wrapping `Region ▾`, `Status ▾`, `Refresh`.',
          'Roving tabindex: exactly one button has `tabindex="0"`; the others have `tabindex="-1"`.',
          'Keys: `←` / `→` move between buttons (wrapping); `Home` / `End` jump to first / last; `↓` opens the Region / Status menus.',
          'Re-entry: `Tab` returns to the last-focused button; the next `Tab` exits the toolbar.',
          'Keep the `Search` text `<input>` OUTSIDE `role="toolbar"` so `←` / `→` keep editing text.'
        ]
      },
      spec: {
        aria: '`role="toolbar" aria-label="Filters"`; one child has `tabindex="0"`, the rest `tabindex="-1"`.',
        keys: '`←` `→` move between Region, Status and Refresh (wrap); `Home` / `End` jump to first / last; `↓` opens a filter menu.',
        focus: 'One Tab stop. `Tab` re-enters on the last-focused button; the next `Tab` exits the toolbar.'
      }
    },
    'grid': {
      label: 'Services data grid', pattern: 'Grid', keys: ['Tab', '↑ ↓ ← →', 'Home', 'End'], contract: 'role="grid" · roving tabindex="0/-1"', std: 'APG',
      composite: {
        kind: 'grid', role: 'grid', itemPattern: 'Grid cell',
        report: [
          '`role="grid"` with `role="row"`, `role="columnheader"` and `role="gridcell"`; `aria-sort` on the `Updated` header; `aria-selected` on rows.',
          'Roving tabindex: exactly one cell (or the single control inside it) has `tabindex="0"`; every other cell or control has `tabindex="-1"`. Static cells use `tabindex="-1"` so arrows can inspect them without adding page Tab stops.',
          'Keys: `↑` `↓` `←` `→` move one cell and stop at grid edges; `Home` / `End` go to row ends; `Ctrl+Home` / `Ctrl+End` go to grid corners; `Shift+Space` selects the row.',
          'Re-entry: `Tab` restores the last-focused cell; the next `Tab` exits straight to Pagination.',
          'Use role="grid" only for interactive cell/row workflows; use a native <table> for read-only data.'
        ]
      },
      spec: {
        aria: '`role="grid"` → `role="row"` → `role="columnheader"` / `role="gridcell"`; `aria-sort` on Updated; `aria-selected` on rows.',
        keys: '`↑` `↓` `←` `→` move one cell (stop at edges); `Home` / `End` row ends; `Ctrl+Home` / `Ctrl+End` grid corners; `Shift+Space` selects the row.',
        focus: 'One Tab stop. Re-entry restores the last-focused cell; the next `Tab` exits to Pagination.',
        note: 'Use role="grid" only for interactive cell/row workflows; use a native <table> for read-only data.'
      }
    },
    'page-prev': {
      label: 'Previous page', pattern: 'Link', keys: ['Tab'], contract: 'nav[aria-label="Pagination"] > a', std: '2.4.3',
      spec: { aria: '`<nav aria-label="Pagination">` with native links.', keys: '`Enter` follows the link.', focus: 'Reached directly after the grid: one `Tab` from any grid cell.' }
    },
    'page-1': {
      label: 'Page 1', pattern: 'Link', keys: ['Tab'], contract: 'a[aria-current="page"]', std: '4.1.2',
      spec: { aria: '`aria-current="page"` exposes the current page; give the link a name such as "Page 1".', keys: '`Enter` follows the link.', focus: GUARD_NAV }
    },
    'page-2': {
      label: 'Page 2', pattern: 'Link', keys: ['Tab'], contract: 'nav[aria-label="Pagination"] > a', std: '2.4.3',
      spec: { aria: 'Native `<a href>`.', keys: '`Enter` follows the link.', focus: GUARD_NAV }
    },
    'page-next': {
      label: 'Next page', pattern: 'Link', keys: ['Tab'], contract: 'nav[aria-label="Pagination"] > a', std: '2.4.3',
      spec: { aria: 'Native `<a href>`.', keys: '`Enter` follows the link.', focus: 'Last page-level stop.' }
    }
  };

  KPIS.forEach(function (k) {
    opsStops[k.id + '-title'] = {
      label: k.title + ' card title', pattern: 'Link', keys: ['Tab'], contract: 'h3 > a · stretched ::after click area', std: '4.1.2',
      spec: {
        aria: 'The title link is the card\u2019s primary action; a CSS `::after` stretches its pointer target. The card wrapper stays a plain `<article>`.',
        keys: '`Enter` follows the link.',
        focus: 'The metric value and status pill are static text and never receive focus.'
      }
    };
    opsStops[k.id + '-info'] = {
      label: k.title + ' info', pattern: 'Tooltip', keys: ['Tab', 'Esc'], contract: 'button[aria-describedby] + [role="tooltip"]', std: '3.2.1',
      spec: {
        aria: '`<button aria-label="About ' + k.title + '" aria-describedby="…">` referencing a `role="tooltip"` element.',
        keys: 'Tooltip shows on focus and hover; `Esc` dismisses it without moving focus.',
        focus: 'Showing the tooltip must not move focus or change context.'
      }
    };
    opsStops[k.id + '-more'] = {
      label: k.title + ' actions', pattern: 'Menu', keys: ['Tab', 'Enter', 'Esc'], contract: 'button[aria-haspopup="menu"] · sibling of title link', std: '4.1.2',
      spec: {
        aria: 'Menu button with `aria-haspopup="menu"` and `aria-expanded`; a sibling of the title link, never nested inside a clickable card wrapper.',
        keys: '`Enter` / `Space` / `↓` opens; `↑` `↓` move; `Esc` closes.',
        focus: '`Esc` returns focus to this button.'
      }
    };
    opsStops[k.id + '-card'] = {
      label: k.title + ' card wrapper', pattern: 'Clickable div', keys: ['Tab'], contract: 'div[role="link"][tabindex="0"] wraps ⋯ button', std: '4.1.2',
      issue: { std: '4.1.2', fix: 'Use a plain `<article>` and keep the title link (stretched `::after`) and the `⋯` button as siblings.' },
      spec: {
        aria: 'Fails: a clickable wrapper around the title link, info and `⋯` buttons nests interactive controls with conflicting names and roles.',
        keys: 'Adds an extra `Tab` press per card, and `Enter` on a `div[role="link"]` needs scripted support.',
        focus: 'Remove `tabindex="0"` and `role="link"` from the wrapper.'
      }
    };
    opsStops[k.id + '-pill'] = {
      label: k.title + ' status pill', pattern: 'Static text', keys: ['Tab'], contract: 'span[tabindex="0"]', std: '2.4.3',
      issue: { std: '2.4.3', fix: 'Remove `tabindex="0"`. Status text is read in context and never receives focus.' },
      spec: {
        aria: 'Fails: a non-interactive status pill has `tabindex="0"`, so focus lands on something that does nothing.',
        keys: 'Adds a dead `Tab` press.',
        focus: 'Status pills stay out of the Tab order.'
      }
    };
  });

  var operationsDashboard = {
    id: 'ops',
    name: 'Operations Dashboard',
    challenge: 'Tab has to cross every icon, filter, and cell.',
    context: 'Dense metrics, filters, and a data grid.',
    caption: 'Dense metrics and a data grid, where Tab would otherwise cross every icon.',
    landmarks: [
      { tag: '<a href="#main">', label: 'Skip link (sr-only, focus-revealed)', depth: 0 },
      { tag: '<header>', label: 'App bar: brand, notifications, profile menu', depth: 0 },
      { tag: '<nav aria-label="Primary">', label: 'Overview · Systems · Incidents', depth: 1 },
      { tag: '<section role="region" aria-label="Incident">', label: 'Dismissible incident banner', depth: 0 },
      { tag: '<main id="main" tabindex="-1">', label: 'KPI cards, search, Filter toolbar, Services grid', depth: 0 },
      { tag: '<nav aria-label="Pagination">', label: 'Previous · 1 · 2 · Next', depth: 1 }
    ],
    render: renderOps,
    stops: opsStops,
    broken: {
      failing: ['2.4.3', '4.1.2'],
      issues: [
        { std: '2.4.3', text: 'KPI status pills are tabbable (`tabindex="0"`) although they are static text.' },
        { std: '4.1.2', text: 'The `⋯` menu and info buttons are nested inside clickable card wrappers (`div[role="link"]`).' },
        { std: '4.1.2', text: 'The Notifications icon button has no accessible name, and Uptime info points `aria-describedby` at a missing id.' },
        { std: 'APG', text: 'Roving `tabindex` removed from the Filter toolbar and Services grid, so every control is its own Tab stop.' }
      ]
    },
    qa: [
      { level: 'A', text: 'Tab #1 reveals "Skip to main content"; Enter moves focus to `<main>` (2.4.1).' },
      { level: 'A', text: 'KPI metrics and status pills never receive focus, and `⋯` menus are siblings of the title link, not nested in a clickable card (2.4.3, 4.1.2).' },
      { level: 'A', text: 'Every icon button and composite has an accessible name; `aria-describedby` targets exist (4.1.2).' },
      { level: 'APG', text: 'The Filter toolbar and Services grid are one Tab stop each: arrow keys move inside, and the next Tab exits.' },
      { level: 'A', text: 'Esc closes the Profile and `⋯` menus and returns focus to the trigger; focus is never trapped (2.1.2).' },
      { level: 'AA', text: 'Every focused control shows a visible indicator that is not hidden by sticky bars (2.4.7, 2.4.11).' },
      { level: 'AAA benchmark', text: 'The focus indicator is at least a 2px solid perimeter with a 3:1 or greater contrast change (2.4.13).' }
    ]
  };

  /* ---------------------------------------------------------------------- */
  /* Scenario 2 · Master-Detail Triage                                       */
  /* ---------------------------------------------------------------------- */

  var QUEUE = [
    { id: 'q1', key: 'ED-201', title: 'Homepage hero copy', status: 'Review', tone: 'warn', sel: true },
    { id: 'q2', key: 'OP-318', title: 'Refund policy update', status: 'Blocked', tone: 'fail', sel: true },
    { id: 'q3', key: 'ED-204', title: 'Release notes draft', status: 'Review', tone: 'warn' },
    { id: 'q4', key: 'OP-322', title: 'Vendor contract renewal', status: 'Queued', tone: 'neutral' },
    { id: 'q5', key: 'ED-209', title: 'Accessibility statement', status: 'Ready', tone: 'ok' },
    { id: 'q6', key: 'OP-330', title: 'Status page wording', status: 'Queued', tone: 'neutral' }
  ];

  function queueRow(q, i) {
    return '<div role="row" class="tm-w-qrow" aria-rowindex="' + (i + 1) + '" aria-selected="' + !!q.sel + '"' + (i === 0 ? ' aria-current="true"' : '') +
      ' data-tm-item="q-' + q.id + '" data-tm-flat data-tm-label="' + q.key + ' · ' + q.title + '" data-tm-loads="' + q.key + '" data-tm-title-value="' + q.title + '">' +
      '<span role="gridcell" class="tm-w-qcell tm-w-qcell--check"><input type="checkbox" class="tm-w-check" aria-label="Select ' + q.key + '"' + (q.sel ? ' checked' : '') +
        ' data-tm-item="q-' + q.id + '-check" data-tm-label="Select ' + q.key + '"></span>' +
      '<span role="gridcell" class="tm-w-qcell tm-w-qtitle"><span class="tm-w-qkey">' + q.key + '</span>' + q.title + '</span>' +
      '<span role="gridcell" class="tm-w-qcell tm-w-qstatus tm-w-tone--' + q.tone + '"><span class="tm-w-dot" data-tm-excluded="' + q.key + ' status dot"></span>' + q.status + '</span>' +
    '</div>';
  }

  function bulkBar(late, broken) {
    var count = QUEUE.filter(function (q) { return q.sel; }).length;
    return '<div role="toolbar"' + (broken ? '' : ' aria-label="Bulk actions"') + ' class="tm-w-bulk' + (late ? ' tm-w-bulk--late' : '') + '" data-tm-sticky="Bulk Action Toolbar" data-tm-composite="toolbar" data-tm-stop="' + (late ? 'bulk-late' : 'bulk') + '">' +
      '<span class="tm-w-bulk-count" data-tm-selcount data-tm-excluded="Selected count">' + count + ' selected</span>' +
      '<button type="button" class="tm-w-btn tm-w-btn--primary" data-tm-item="b-approve" data-tm-label="Approve all">Approve all</button>' +
      '<button type="button" class="tm-w-btn" data-tm-item="b-archive" data-tm-label="Archive">Archive</button>' +
      '<button type="button" class="tm-w-btn" data-tm-item="b-clear" data-tm-label="Clear selection" data-tm-clear-selection>Clear</button>' +
    '</div>';
  }

  function renderTriage(ctx) {
    var broken = !!(ctx && ctx.broken);
    var first = QUEUE[0];
    return '' +
      '<header class="tm-w-header" data-tm-landmark="header" data-tm-landmark-label="<header>">' +
        '<span class="tm-w-brand"><span class="tm-w-logo" aria-hidden="true"></span>Review Desk</span>' +
        '<span class="tm-w-muted tm-w-header-meta">Queue · ' + QUEUE.length + ' items</span>' +
      '</header>' +
      '<div class="tm-w-main tm-w-split" id="tm-w-main" tabindex="-1" data-tm-main data-tm-landmark="main" data-tm-landmark-label="<main>">' +
        '<section class="tm-w-pane" aria-label="Triage queue" data-tm-landmark="section" data-tm-landmark-label="<section> Queue">' +
          '<div class="tm-w-qscroll' + (broken ? ' is-late' : ' is-padded') + '" data-tm-scroll>' +
            '<div class="tm-w-qfilters">' +
              '<label class="tm-w-grow"><span class="tm-w-sr">Search queue</span>' +
                '<input type="search" class="tm-w-input tm-w-input--full" placeholder="Search queue" data-tm-label="Search queue" data-tm-stop="q-search"></label>' +
              '<label><span class="tm-w-sr">Status</span>' +
                '<select class="tm-w-select" data-tm-label="Status filter" data-tm-stop="q-status"><option>All statuses</option><option>Review</option><option>Blocked</option><option>Ready</option></select></label>' +
            '</div>' +
            '<div role="grid" aria-label="Triage queue" aria-multiselectable="true" aria-rowcount="' + QUEUE.length + '" class="tm-w-queue" data-tm-composite="grid" data-tm-focus="row" data-tm-stop="queue">' +
              QUEUE.map(queueRow).join('') +
            '</div>' +
            (broken ? '' : bulkBar(false, false)) +
          '</div>' +
        '</section>' +
        '<section class="tm-w-pane tm-w-inspector" aria-label="Item inspector" data-tm-landmark="section" data-tm-landmark-label="<section> Inspector">' +
          '<p class="tm-w-eyebrow" data-tm-detail-key data-tm-excluded="Item key">' + first.key + '</p>' +
          '<h3 class="tm-w-h3 tm-w-h3--flush" data-tm-detail-head data-tm-excluded="Item heading">' + first.title + '</h3>' +
          '<div role="tablist" aria-label="Item views" class="tm-w-vtabs" data-tm-composite="tabs" data-tm-stop="views">' +
            '<button type="button" role="tab" class="tm-w-vtab" id="tm-w-tab-overview" aria-selected="true" aria-controls="tm-w-panel-overview" data-tm-item="v-overview" data-tm-label="Overview tab">Overview</button>' +
            '<button type="button" role="tab" class="tm-w-vtab" id="tm-w-tab-history" aria-selected="false" aria-controls="tm-w-panel-history" data-tm-item="v-history" data-tm-label="History tab">History</button>' +
            '<button type="button" role="tab" class="tm-w-vtab" id="tm-w-tab-metadata" aria-selected="false" aria-controls="tm-w-panel-metadata" data-tm-item="v-metadata" data-tm-label="Metadata tab">Metadata</button>' +
          '</div>' +
          '<div role="tabpanel" class="tm-w-tabpanel" id="tm-w-panel-overview" aria-labelledby="tm-w-tab-overview">' +
            '<label class="tm-w-field"><span class="tm-w-label">Title</span>' +
              '<input type="text" class="tm-w-input tm-w-input--full" value="' + first.title + '" data-tm-label="Title" data-tm-detail-field data-tm-stop="title"></label>' +
            '<p class="tm-w-note">Submitted by Content ops · 2 linked items</p>' +
          '</div>' +
          '<div role="tabpanel" class="tm-w-tabpanel" id="tm-w-panel-history" aria-labelledby="tm-w-tab-history" tabindex="0" data-tm-label="History panel" data-tm-stop="panel-history" hidden>' +
            '<p class="tm-w-note">Edited 2h ago · Assigned 1d ago · Created 3d ago</p>' +
          '</div>' +
          '<div role="tabpanel" class="tm-w-tabpanel" id="tm-w-panel-metadata" aria-labelledby="tm-w-tab-metadata" tabindex="0" data-tm-label="Metadata panel" data-tm-stop="panel-metadata" hidden>' +
            '<p class="tm-w-note">Owner: Content ops · Locale: en-US · SLA: 24h</p>' +
          '</div>' +
          '<div class="tm-w-actions">' +
            '<button type="button" class="tm-w-btn tm-w-btn--primary" data-tm-stop="approve">Approve</button>' +
            '<button type="button" class="tm-w-btn" data-tm-stop="flag">Flag</button>' +
          '</div>' +
          '<p class="tm-w-status" role="status" aria-live="polite" data-tm-status>Showing ' + first.key + ' in the inspector.</p>' +
        '</section>' +
        (broken ? bulkBar(true, true) : '') +
      '</div>';
  }

  var bulkComposite = {
    kind: 'toolbar', role: 'toolbar', itemPattern: 'Bulk action',
    report: [
      '`role="toolbar"` with `aria-label="Bulk actions"`; the "N selected" count is static text inside it and never takes focus.',
      'DOM placement: rendered immediately after the queue (never portaled to the end of `<body>`) and pinned with `position: sticky; bottom: 8px` · WCAG 2.4.3 [A].',
      'Roving tabindex: `Approve all` holds `tabindex="0"` on first entry; `←` / `→` move between `Approve all`, `Archive` and `Clear` (wrapping); `Home` / `End` jump.',
      '`Clear` unchecks every row and keeps focus on the button; the count updates in place.'
    ]
  };

  var triageStops = {
    'q-search': {
      label: 'Search queue', pattern: 'Input', keys: ['Tab', 'type'], contract: 'input[type="search"] · outside role="grid"', std: '2.4.3',
      spec: { aria: 'Labelled `<input type="search">`.', keys: 'Typing filters the queue; `Tab` moves to the Status filter.', focus: 'Keep text inputs outside the grid so arrow keys keep editing text.' }
    },
    'q-status': {
      label: 'Status filter', pattern: 'Select', keys: ['Tab', '↑ ↓'], contract: 'select · native combobox', std: '4.1.2',
      spec: { aria: 'Native `<select>` with a visually hidden `<label>`.', keys: '`↑` `↓` change the value; `Tab` moves into the queue.', focus: 'Changing the filter never moves focus (WCAG 3.2.1 [A]).' }
    },
    'queue': {
      label: 'Triage queue', pattern: 'Grid (row focus)', keys: ['Tab', '↑ ↓', 'Space', 'Enter'], contract: 'role="grid" aria-multiselectable · roving rows', std: ['APG', '3.2.1', '2.4.11', '2.4.12'],
      composite: {
        kind: 'grid', role: 'grid', itemPattern: 'Queue row',
        report: [
          '`role="grid"` with `aria-multiselectable="true"`; each `role="row"` holds a checkbox cell, the title and a static status dot. `aria-selected` on the row mirrors its checkbox; `aria-current="true"` marks the row shown in the inspector.',
          'Roving tabindex on rows: exactly one row has `tabindex="0"`; every other row and every checkbox has `tabindex="-1"`.',
          'Keys: `↑` / `↓` move one row (no wrap); `Home` / `End` jump to the first / last row; `Space` toggles the row checkbox without moving focus · WCAG 3.2.1 [A]; `Enter` loads the row into the inspector and updates a `role="status"` `aria-live="polite"` message.',
          'Re-entry: `Tab` returns to the last-focused row; the next `Tab` lands on `Approve all` in the Bulk Action Toolbar.',
          'Focus Not Obscured: the queue pane sets `scroll-padding-bottom` larger than the floating toolbar, so a focused row is never fully hidden (WCAG 2.4.11 [AA]) or even partly covered (WCAG 2.4.12 [AAA]).',
          'Use role="grid" only for interactive cell/row workflows; use a native <table> for read-only data.'
        ]
      },
      spec: {
        aria: '`role="grid" aria-multiselectable="true"` → `role="row" aria-selected` → `role="gridcell"`; `aria-current="true"` on the loaded row.',
        keys: '`↑` `↓` move rows; `Home` / `End` first / last; `Space` toggles selection in place; `Enter` loads the row into the inspector.',
        focus: 'One Tab stop. `scroll-padding-bottom` keeps the focused row clear of the floating toolbar (2.4.11 [AA] minimum, 2.4.12 [AAA] no partial overlap).',
        note: 'Use role="grid" only for interactive cell/row workflows; use a native <table> for read-only data.'
      }
    },
    'bulk': {
      label: 'Bulk Action Toolbar', pattern: 'Toolbar', keys: ['Tab', '← →', 'Home', 'End'], contract: 'role="toolbar" · DOM right after the queue', std: ['2.4.3', 'APG'],
      composite: bulkComposite,
      spec: {
        aria: '`role="toolbar" aria-label="Bulk actions"`; the selected count is static text.',
        keys: '`←` `→` move between Approve all, Archive and Clear (wrap); `Home` / `End` jump.',
        focus: 'Sits in the DOM directly after the queue, so one `Tab` from any row lands on `Approve all`.'
      }
    },
    'bulk-late': {
      label: 'Bulk Action Toolbar (portaled)', pattern: 'Toolbar', keys: ['Tab', '← →'], contract: 'role="toolbar" · portaled after the inspector', std: '2.4.3',
      composite: bulkComposite,
      issue: {
        std: '2.4.3',
        fix: 'Render the toolbar immediately after the queue in the DOM and pin it with `position: sticky`, instead of portaling it to the end.',
        why: 'the toolbar is portaled after the inspector, so focus crosses the whole inspector before reaching bulk actions.'
      },
      spec: {
        aria: 'Fails: the toolbar is drawn over the queue but sits at the very end of the DOM.',
        keys: 'Keyboard users tab through every inspector control before they can act on their selection.',
        focus: 'Move it directly after the queue.'
      }
    },
    'views': {
      label: 'View tabs', pattern: 'Tabs', keys: ['Tab', '← →', 'Home', 'End'], contract: 'role="tablist" · roving tabindex="0/-1"', std: 'APG',
      composite: {
        kind: 'tabs', role: 'tablist', itemPattern: 'Tab',
        report: [
          '`role="tablist"` with `aria-label="Item views"` and three `role="tab"` buttons; each has `aria-selected` and `aria-controls` pointing at its `role="tabpanel"`.',
          'Roving tabindex: only the selected tab has `tabindex="0"`.',
          'Keys: `←` / `→` move to and activate the adjacent tab (wrapping); `Home` / `End` jump to the first / last tab.',
          'Panels: Overview starts with the `Title` field; History and Metadata hold only static text, so each of those panels takes `tabindex="0"`.',
          'The next `Tab` leaves the tablist for the panel, then `Approve` and `Flag`.'
        ]
      },
      spec: {
        aria: '`role="tablist"` → `role="tab"` (`aria-selected`, `aria-controls`) → `role="tabpanel"` (`aria-labelledby`).',
        keys: '`←` `→` move and activate (wrap); `Home` / `End` first / last.',
        focus: 'One Tab stop; the next `Tab` enters the active panel.'
      }
    },
    'title': {
      label: 'Title', pattern: 'Input', keys: ['Tab', 'type'], contract: 'tabpanel > label > input[type="text"]', std: '2.4.3',
      spec: { aria: 'Labelled text input; it is the first focusable element in the Overview panel.', keys: 'Edit inline; `Tab` moves to Approve.', focus: 'Loading a new row updates its value without moving focus.' }
    },
    'panel-history': {
      label: 'History panel', pattern: 'Tab panel', keys: ['Tab'], contract: 'div[role="tabpanel"][tabindex="0"]', std: '2.4.3',
      spec: { aria: '`role="tabpanel"` labelled by its tab.', keys: '`Tab` moves from the tablist into the panel.', focus: 'Static content only, so the panel itself takes `tabindex="0"` (W3C APG Tabs).' }
    },
    'panel-metadata': {
      label: 'Metadata panel', pattern: 'Tab panel', keys: ['Tab'], contract: 'div[role="tabpanel"][tabindex="0"]', std: '2.4.3',
      spec: { aria: '`role="tabpanel"` labelled by its tab.', keys: '`Tab` moves from the tablist into the panel.', focus: 'Static content only, so the panel itself takes `tabindex="0"` (W3C APG Tabs).' }
    },
    'approve': {
      label: 'Approve', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'button', std: '2.4.3',
      spec: { aria: 'Native `<button>`.', keys: '`Enter` / `Space` approves the loaded item.', focus: 'Focus stays on the button after the action.' }
    },
    'flag': {
      label: 'Flag', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'button', std: '2.4.3',
      spec: { aria: 'Native `<button>`.', keys: '`Enter` / `Space` flags the loaded item.', focus: 'Last stop in the inspector.' }
    }
  };

  var masterDetail = {
    id: 'triage',
    name: 'Master-Detail Triage',
    challenge: 'Tab should reach the bulk bar without crossing the screen.',
    context: 'Batch review beside a live inspector.',
    caption: 'Batch review beside an inspector; Tab reaches the bulk bar without crossing the screen.',
    landmarks: [
      { tag: '<header>', label: 'App bar: brand and queue size', depth: 0 },
      { tag: '<main id="main" tabindex="-1">', label: 'Queue pane and Item inspector', depth: 0 },
      { tag: '<section aria-label="Triage queue">', label: 'Search, Status filter, Triage queue grid, Bulk Action Toolbar', depth: 1 },
      { tag: '<section aria-label="Item inspector">', label: 'Item header, View tabs, Title, Approve, Flag, polite status', depth: 1 }
    ],
    render: renderTriage,
    stops: triageStops,
    hops: [
      { label: 'Queue → `Approve all`', from: '[data-tm-stop="queue"]', to: '[data-tm-item="b-approve"]' }
    ],
    arcs: [
      { spec: 'accessible', kind: 'pad', from: '.tm-w-qscroll', to: '[data-tm-sticky]', label: 'scroll-padding-bottom' },
      { spec: 'broken', kind: 'pad', from: '.tm-w-qscroll', to: '[data-tm-sticky]', label: 'no scroll-padding · 2.4.11', tone: 'issue' }
    ],
    contracts: [
      {
        title: 'Floating Bulk Action Toolbar placement', std: ['2.4.3', '2.4.11', '2.4.12'],
        lines: [
          'The toolbar appears when at least one row is selected and lives in the DOM directly after the queue, so `Tab` order matches the visual flow · WCAG 2.4.3 [A].',
          'It floats with `position: sticky` inside the scrolling queue pane; never portal it to the end of `<body>`.',
          'The queue pane sets `scroll-padding-bottom` greater than the toolbar height, so a focused row is never fully hidden (WCAG 2.4.11 [AA]) and never partly covered (WCAG 2.4.12 [AAA]).',
          'Selection changes update the count in place; focus never jumps to the toolbar on its own · WCAG 3.2.1 [A].'
        ]
      }
    ],
    broken: {
      failing: ['2.4.3', '2.4.11', '4.1.2'],
      flatten: ['queue'],
      caption: 'Every row and checkbox is its own Tab stop, the bulk toolbar sits at the end of the DOM, and the queue has no scroll-padding.',
      issues: [
        { std: '2.4.3', text: 'The Bulk Action Toolbar is portaled after the Item inspector, so from the queue `Tab` crosses every inspector control before reaching `Approve all`.' },
        { std: '2.4.11', text: '`scroll-padding-bottom` is removed from the queue pane; focusing the bottom rows scrolls them behind the floating toolbar.' },
        { std: '4.1.2', text: 'The Bulk Action Toolbar has no accessible name (`aria-label` removed).' },
        { std: 'APG', text: 'Roving `tabindex` is removed from the queue, so every row and every checkbox is its own Tab stop.' }
      ]
    },
    qa: [
      { level: 'APG', text: 'The queue is one Tab stop: `↑` / `↓` move rows, `Home` / `End` jump, and the next `Tab` exits.' },
      { level: 'A', text: '`Space` toggles the focused row and the bulk count updates while focus stays on the row (3.2.1).' },
      { level: 'A', text: '`Enter` loads the row into the Item inspector and a polite status message announces it; focus stays in the queue (3.2.1, 4.1.2).' },
      { level: 'A', text: 'One `Tab` from the queue lands on `Approve all`, because the toolbar follows the queue in the DOM (2.4.3).' },
      { level: 'A', text: 'The Bulk Action Toolbar and View tabs expose accessible names; description targets resolve (4.1.2).' },
      { level: 'APG', text: '`←` / `→` move across bulk actions; the next `Tab` enters the View tabs, then `Title`, `Approve`, `Flag`.' },
      { level: 'APG', text: 'View tabs are one Tab stop: `←` / `→` wrap, `Home` / `End` jump, and the panel follows the selected tab.' },
      { level: 'AA', text: 'A focused queue row is never fully hidden behind the floating Bulk Action Toolbar (2.4.11).' },
      { level: 'AAA benchmark', text: 'A focused queue row is not even partly covered by the toolbar: `scroll-padding-bottom` is larger than the toolbar (2.4.12).' },
      { level: 'AA', text: 'Every focused control shows a visible indicator (2.4.7).' }
    ]
  };

  /* ---------------------------------------------------------------------- */
  /* Scenario 3 · Workflow Board                                             */
  /* ---------------------------------------------------------------------- */

  var LANES = [
    { id: 'triage', name: 'Triage' },
    { id: 'review', name: 'In Review' },
    { id: 'ready', name: 'Ready' }
  ];

  var CARDS = [
    { id: 't1', lane: 'triage', title: 'Audit export permissions', pri: 'High', tone: 'fail' },
    { id: 't2', lane: 'triage', title: 'Rename billing roles', pri: 'Low', tone: 'neutral' },
    { id: 'r1', lane: 'review', title: 'Webhook retry policy', pri: 'Medium', tone: 'warn' },
    { id: 'r2', lane: 'review', title: 'Archive stale projects', pri: 'Low', tone: 'neutral' },
    { id: 'd1', lane: 'ready', title: 'SSO session timeout', pri: 'High', tone: 'fail' },
    { id: 'd2', lane: 'ready', title: 'Usage report columns', pri: 'Medium', tone: 'warn' }
  ];

  function boardCard(c, laneIndex, row, broken) {
    var title = '<a href="#" class="tm-w-card-title"' +
      (broken ? ' tabindex="' + (row * LANES.length + laneIndex + 1) + '" data-tm-stop="' + c.id + '-title-pos"' : ' data-tm-stop="' + c.id + '-title"') +
      '>' + c.title + '</a>';
    var move = broken
      ? '<span class="tm-w-drag" aria-hidden="true" data-tm-pointer-only="Drag handle · ' + c.title + '">' + ICON.grip + '</span>'
      : '<span class="tm-w-menuwrap">' +
          '<button type="button" class="tm-w-btn tm-w-btn--sm" aria-label="Move ' + c.title + '" aria-haspopup="menu" aria-expanded="false" aria-controls="tm-w-menu-move-' + c.id + '" data-tm-stop="' + c.id + '-move">Move' + ICON.caret + '</button>' +
          menu('move-' + c.id, 'Move ' + c.title, LANES.map(function (l) {
            return { text: 'Move to ' + l.name, attrs: 'data-tm-move-to="' + l.id + '"' + (l.id === c.lane ? ' aria-disabled="true"' : '') };
          })) +
        '</span>';
    return '<li class="tm-w-card" data-tm-card="' + c.id + '">' + title +
      '<div class="tm-w-card-foot"><span class="tm-w-pill tm-w-pill--' + c.tone + '" data-tm-excluded="' + c.title + ' priority">' + c.pri + '</span>' + (broken ? '' : move) + '</div>' +
      (broken ? move : '') + '</li>';
  }

  function lane(l, li, broken) {
    var cards = CARDS.filter(function (c) { return c.lane === l.id; });
    var add = '<button type="button" class="tm-w-add" aria-label="Add item to ' + l.name + '" data-tm-stop="add-' + l.id + (broken ? '-late' : '') + '">' + ICON.plus + 'Add item</button>';
    return '<section class="tm-w-lane' + (broken ? ' is-broken' : '') + '" aria-labelledby="tm-w-lane-' + l.id + '" data-tm-column="' + l.id + '" data-tm-column-name="' + l.name + '" data-tm-landmark="section" data-tm-landmark-label="<section> ' + l.name + '">' +
      '<h3 class="tm-w-lane-h" id="tm-w-lane-' + l.id + '"><span data-tm-excluded="' + l.name + ' column heading">' + l.name + '</span>' +
        '<span class="tm-w-count" data-tm-count data-tm-excluded="' + l.name + ' count">(' + cards.length + ')</span></h3>' +
      (broken ? add : '') +
      '<ul class="tm-w-cards" data-tm-cards>' + cards.map(function (c, r) { return boardCard(c, li, r, broken); }).join('') + '</ul>' +
      (broken ? '' : add) +
    '</section>';
  }

  function renderBoard(ctx) {
    var broken = !!(ctx && ctx.broken);
    return '' +
      '<header class="tm-w-header" data-tm-landmark="header" data-tm-landmark-label="<header>">' +
        '<span class="tm-w-brand"><span class="tm-w-logo" aria-hidden="true"></span>Pipeline</span>' +
        '<span class="tm-w-muted tm-w-header-meta">Release 4.2</span>' +
      '</header>' +
      '<div class="tm-w-main" id="tm-w-main" tabindex="-1" data-tm-main data-tm-landmark="main" data-tm-landmark-label="<main>">' +
        '<div class="tm-w-boardbar">' +
          '<h2 class="tm-w-h tm-w-h--flush" data-tm-excluded="Board heading">Release board</h2>' +
          '<p class="tm-w-status tm-w-status--bar" role="status" aria-live="polite" data-tm-status></p>' +
          '<div role="toolbar"' + (broken ? '' : ' aria-label="Board filters"') + ' class="tm-w-toolbar" data-tm-composite="toolbar" data-tm-stop="board-filters">' +
            '<span class="tm-w-menuwrap"><button type="button" class="tm-w-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="tm-w-menu-assignee" data-tm-item="bf-assignee" data-tm-label="Assignee ▾">Assignee' + ICON.caret + '</button>' +
              menu('assignee', 'Assignee', ['Anyone', 'Assigned to me', 'Unassigned']) + '</span>' +
            '<span class="tm-w-menuwrap"><button type="button" class="tm-w-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="tm-w-menu-priority" data-tm-item="bf-priority" data-tm-label="Priority ▾">Priority' + ICON.caret + '</button>' +
              menu('priority', 'Priority', ['Any priority', 'High', 'Medium', 'Low']) + '</span>' +
            '<button type="button" class="tm-w-btn" data-tm-item="bf-reset" data-tm-label="Reset filters">Reset</button>' +
          '</div>' +
        '</div>' +
        '<div class="tm-w-board">' + LANES.map(function (l, i) { return lane(l, i, broken); }).join('') + '</div>' +
      '</div>';
  }

  var boardStops = {
    'board-filters': {
      label: 'Board filters', pattern: 'Toolbar', keys: ['Tab', '← →', 'Home', 'End'], contract: 'role="toolbar" · roving tabindex="0/-1"', std: 'APG',
      composite: {
        kind: 'toolbar', role: 'toolbar', itemPattern: 'Toolbar item',
        report: [
          '`role="toolbar"` with `aria-label="Board filters"` wrapping `Assignee ▾`, `Priority ▾` and `Reset`.',
          'Roving tabindex: exactly one button has `tabindex="0"`; the others have `tabindex="-1"`.',
          'Keys: `←` / `→` move between buttons (wrapping); `Home` / `End` jump to first / last; `↓` opens the Assignee / Priority menus.',
          'The next `Tab` leaves the toolbar for the first Triage card.'
        ]
      },
      spec: {
        aria: '`role="toolbar" aria-label="Board filters"`; one child has `tabindex="0"`, the rest `tabindex="-1"`.',
        keys: '`←` `→` move (wrap); `Home` / `End` jump; `↓` opens a filter menu.',
        focus: 'One Tab stop before the lanes.'
      }
    }
  };

  LANES.forEach(function (l) {
    boardStops['add-' + l.id] = {
      label: 'Add item to ' + l.name, pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'section > button · last in lane', std: '2.4.3',
      spec: { aria: 'Native `<button>` with `aria-label="Add item to ' + l.name + '"`; visible text "Add item".', keys: '`Enter` / `Space` adds a card.', focus: 'Last stop in the ' + l.name + ' lane, matching its position at the bottom.' }
    };
    boardStops['add-' + l.id + '-late'] = {
      label: 'Add item to ' + l.name, pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'button before cards · CSS order: last', std: '2.4.3',
      issue: {
        std: '2.4.3',
        fix: 'Place `+ Add item` after the cards in the DOM instead of moving it down with CSS `order`.',
        why: '`+ Add item` sits before the cards in the DOM but is drawn at the bottom of the lane.'
      },
      spec: { aria: 'Fails: DOM order and visual order disagree.', keys: 'Focus jumps from the toolbar back up into a lane.', focus: 'Keep DOM order equal to visual order.' }
    };
  });

  CARDS.forEach(function (c) {
    boardStops[c.id + '-title'] = {
      label: c.title, pattern: 'Link', keys: ['Tab', 'Enter'], contract: 'li > a[href] · column-major DOM order', std: '2.4.3',
      spec: { aria: 'Card title is a native link; the priority badge is static text.', keys: '`Enter` opens the card.', focus: 'Lanes are complete in DOM order: every card in Triage, then In Review, then Ready.' }
    };
    boardStops[c.id + '-move'] = {
      label: 'Move · ' + c.title, pattern: 'Menu button', keys: ['Tab', 'Enter', '↑ ↓', 'Esc'], contract: 'button[aria-haspopup="menu"] · drag alternative', std: ['2.1.1', '2.5.7'],
      spec: {
        aria: 'Menu button with `aria-haspopup="menu"` and `aria-expanded`; options are `role="menuitem"` (`Move to Triage`, `Move to In Review`, `Move to Ready`; the current lane is `aria-disabled="true"`).',
        keys: '`Enter` / `Space` / `↓` open; `↑` `↓` move; `Enter` moves the card; `Esc` closes and returns focus to `Move ▾`.',
        focus: 'After a move, focus returns to this card\u2019s `Move ▾` button in its new lane and a polite status announces the move. One click or tap does the same job as dragging (WCAG 2.5.7 [AA]).'
      }
    };
    boardStops[c.id + '-title-pos'] = {
      label: c.title, pattern: 'Link', keys: ['Tab'], contract: 'a[tabindex="1+"] · row-major order', std: '2.4.3',
      issue: {
        std: '2.4.3',
        fix: 'Remove the positive `tabindex`; column-major DOM order already matches the lanes.',
        why: 'a positive `tabindex` pulls this card ahead of DOM order and bounces focus across lanes.'
      },
      spec: { aria: 'Fails: positive `tabindex` values create a separate, row-major Tab order.', keys: 'Focus zig-zags Triage → In Review → Ready on every row.', focus: 'Never use `tabindex="1"` or higher.' }
    };
  });

  var workflowBoard = {
    id: 'board',
    name: 'Workflow Board',
    challenge: 'Tab down a lane, and move a card without dragging.',
    context: 'Boards where drag is the only way to move a card.',
    caption: 'A drag-first board where Tab walks each lane and cards move without dragging.',
    landmarks: [
      { tag: '<header>', label: 'App bar: brand and release', depth: 0 },
      { tag: '<main id="main" tabindex="-1">', label: 'Board heading, Board filters toolbar, three lanes', depth: 0 },
      { tag: '<section aria-labelledby="Triage">', label: 'Cards, then + Add item', depth: 1 },
      { tag: '<section aria-labelledby="In Review">', label: 'Cards, then + Add item', depth: 1 },
      { tag: '<section aria-labelledby="Ready">', label: 'Cards, then + Add item', depth: 1 }
    ],
    render: renderBoard,
    stops: boardStops,
    hops: [
      { label: 'Triage card 1 → Triage card 2', from: '[data-tm-card="t1"]', to: '[data-tm-card="t2"]' },
      { label: 'Last Triage card → `+ Add item` (Triage)', from: '[data-tm-card="t2"]', to: '[data-tm-column="triage"] .tm-w-add' }
    ],
    contracts: [
      {
        title: '`Move ▾` menu (keyboard and single-pointer alternative to dragging)', std: ['2.1.1', '2.5.7'],
        lines: [
          'Every card has a `Move ▾` menu button (`aria-haspopup="menu"`, `aria-expanded`) listing `Move to Triage`, `Move to In Review` and `Move to Ready`; the current lane is `aria-disabled="true"`.',
          '`Enter`, `Space` or `↓` opens the menu and focuses the first option; `↑` / `↓` move; `Enter` moves the card · WCAG 2.1.1 [A].',
          'A single click or tap on `Move ▾` and then an option does the same job as dragging · WCAG 2.5.7 [AA]. Drag handles may stay as a shortcut, never as the only way.',
          'After a move, the card is appended to the end of the target lane, lane counts update, a `role="status"` message announces the move, and focus returns to the moved card\u2019s `Move ▾` button.',
          'First `Esc` closes the menu and returns focus to `Move ▾`; it never leaves the user stranded · WCAG 2.1.2 [A].'
        ]
      },
      {
        title: 'Column-major source order', std: ['2.4.3'],
        lines: [
          'Each lane is a `<section>` with a heading; cards and `+ Add item` follow in the order they are drawn.',
          'No positive `tabindex` anywhere: `Tab` completes Triage, then In Review, then Ready.',
          'Headings, counts and priority badges are static text and take zero Tab stops.'
        ]
      }
    ],
    broken: {
      failing: ['2.1.1', '2.4.3', '2.5.7', '4.1.2'],
      flatten: [],
      caption: 'Positive `tabindex` bounces focus across lanes, drag handles are mouse-only, and `+ Add item` is out of visual order.',
      issues: [
        { std: '2.4.3', text: 'Card title links carry positive `tabindex` values in row-major order, so focus bounces across lanes before it reaches the toolbar.' },
        { std: '2.1.1', text: 'The `Move ▾` menu is replaced by a drag handle with no keyboard path, so cards cannot be moved without a mouse.' },
        { std: '2.5.7', text: 'Dragging is the only way to move a card; there is no single-pointer alternative.' },
        { std: '2.4.3', text: '`+ Add item` comes before the cards in the DOM but is drawn at the bottom of each lane with CSS `order`.' },
        { std: '4.1.2', text: 'The Board filters toolbar has no accessible name (`aria-label` removed).' }
      ]
    },
    qa: [
      { level: 'A', text: '`Tab` completes the Triage lane (each card, then `+ Add item`) before In Review, then Ready (2.4.3).' },
      { level: 'A', text: 'No element uses a positive `tabindex` (1+) (2.4.3).' },
      { level: 'A', text: 'Headings, lane counts and priority badges never receive focus (2.4.3).' },
      { level: 'A', text: 'Board filters and every `Move ▾` control have an accessible name; description targets resolve (4.1.2).' },
      { level: 'A', text: 'Every `Move ▾` opens with `Enter`, `Space` or `↓`, and `↑` / `↓` move between options (2.1.1).' },
      { level: 'A', text: '`Esc` closes the `Move ▾` menu and returns focus to its trigger; the next `Esc` exits Test live (2.1.2).' },
      { level: 'AA', text: 'Every card can be moved with a single click or tap through `Move ▾`, without dragging (2.5.7).' },
      { level: 'APG', text: 'Board filters are one Tab stop: `←` / `→` and `Home` / `End` move inside, and the next `Tab` reaches the first Triage card.' },
      { level: 'AA', text: 'Every focused control shows a visible indicator (2.4.7).' }
    ]
  };

  /* ---------------------------------------------------------------------- */
  /* Scenario 4 · Settings & Overlays                                        */
  /* ---------------------------------------------------------------------- */

  var TREE = [
    { id: 'routing', name: 'Routing', open: true, kids: [{ id: 'escalations', name: 'Escalations', sel: true }, { id: 'oncall', name: 'On-call rotation' }] },
    { id: 'alerts', name: 'Alerts', kids: [{ id: 'thresholds', name: 'Thresholds' }, { id: 'quiet', name: 'Quiet hours' }] },
    { id: 'access', name: 'Access', kids: [{ id: 'roles', name: 'Roles' }, { id: 'tokens', name: 'API tokens' }] }
  ];

  function treeNode(n) {
    var kids = n.kids || [];
    var parent = kids.length > 0;
    return '<li role="treeitem" class="tm-w-ti" aria-labelledby="tm-w-ti-' + n.id + '"' +
      (parent ? ' aria-expanded="' + !!n.open + '"' : '') + (n.sel ? ' aria-selected="true"' : '') +
      ' data-tm-item="tr-' + n.id + '" data-tm-flat data-tm-label="' + n.name + (parent ? ' folder' : '') + '">' +
      '<span class="tm-w-ti-row" id="tm-w-ti-' + n.id + '">' +
        (parent ? '<span class="tm-w-ti-caret">' + ICON.chevR + '</span>' : '<span class="tm-w-ti-pad"></span>') + n.name + '</span>' +
      (parent ? '<ul role="group" class="tm-w-tg"' + (n.open ? '' : ' hidden') + '>' + kids.map(treeNode).join('') + '</ul>' : '') +
    '</li>';
  }

  function renderSettings(ctx) {
    var broken = !!(ctx && ctx.broken);
    var overlay = (ctx && ctx.overlay) || 'modal';
    var drawerOpen = overlay === 'drawer';
    var modalOpen = overlay === 'modal';
    var sfx = broken ? '-late' : '';

    var drawer =
      '<aside role="region" aria-label="Routing rule editor" id="tm-w-drawer" class="tm-w-drawer' + (broken ? ' tm-w-drawer--late' : '') + '" data-tm-overlay="drawer"' +
        ' data-tm-landmark="aside" data-tm-landmark-label="<aside> Rule editor"' + (broken ? ' data-tm-trap data-tm-noesc' : ' data-tm-return') + (drawerOpen ? '' : ' hidden') + '>' +
        '<div class="tm-w-drawer-head"><h3 class="tm-w-h3 tm-w-h3--flush" data-tm-excluded="Drawer heading">Routing rule</h3>' +
          '<button type="button" class="tm-w-icon" aria-label="Close rule editor" data-tm-close data-tm-stop="d-close' + sfx + '"' + (broken ? '' : ' data-tm-initial') + '>' + ICON.close + '</button></div>' +
        '<label class="tm-w-field"><span class="tm-w-label">Rule name</span>' +
          '<input type="text" class="tm-w-input tm-w-input--full" value="Escalate after 15 min" data-tm-label="Rule name" data-tm-stop="d-name' + sfx + '"></label>' +
        '<label class="tm-w-field"><span class="tm-w-label">Target team</span>' +
          '<select class="tm-w-select tm-w-input--full" data-tm-label="Target team" data-tm-stop="d-team' + sfx + '"><option>Platform on-call</option><option>Payments on-call</option></select></label>' +
        '<button type="button" class="tm-w-btn tm-w-btn--primary tm-w-drawer-apply" data-tm-stop="d-apply' + sfx + '">Apply rule</button>' +
      '</aside>';

    var discard = '<button type="button" class="tm-w-btn" data-tm-stop="discard' + (broken ? '-rev' : '') + '">Discard</button>';
    var publish = '<button type="button" class="tm-w-btn tm-w-btn--primary" aria-haspopup="dialog" data-tm-opens="modal" data-tm-stop="publish' + (broken ? '-rev' : '') + '">Save &amp; Publish</button>';
    var footer = '<div class="tm-w-sticky' + (broken ? ' tm-w-sticky--rev' : '') + '" data-tm-sticky="Sticky footer">' + (broken ? publish + discard : discard + publish) + '</div>';

    var modes = ['Strict', 'Balanced', 'Manual'];

    var form =
      '<div class="tm-w-formcol">' +
        '<div class="tm-w-fscroll' + (broken ? '' : ' is-padded') + '" data-tm-scroll>' +
          '<div class="tm-w-fgrid">' +
            '<div class="tm-w-fields">' +
              '<h2 class="tm-w-h tm-w-h--flush" data-tm-excluded="Form heading">Escalations</h2>' +
              '<div class="tm-w-acc">' +
                '<h3 class="tm-w-acc-h"><button type="button" class="tm-w-acc-btn" aria-expanded="true" aria-controls="tm-w-acc-panel" data-tm-disclosure data-tm-stop="acc">' +
                  '<span class="tm-w-acc-caret">' + ICON.chevR + '</span>Advanced limits</button></h3>' +
                '<div class="tm-w-acc-panel" id="tm-w-acc-panel">' +
                  '<label class="tm-w-field"><span class="tm-w-label">Max retries</span><input type="number" class="tm-w-input tm-w-input--full" value="3" data-tm-label="Max retries" data-tm-stop="acc-retries"></label>' +
                  '<label class="tm-w-field"><span class="tm-w-label">Timeout (s)</span><input type="number" class="tm-w-input tm-w-input--full" value="30" data-tm-label="Timeout" data-tm-stop="acc-timeout"></label>' +
                '</div>' +
              '</div>' +
              '<div class="tm-w-field"><span class="tm-w-label" id="tm-w-mode-label">Routing mode</span>' +
                '<div role="radiogroup" aria-labelledby="tm-w-mode-label" class="tm-w-radios" data-tm-composite="radiogroup" data-tm-stop="mode">' +
                  modes.map(function (m) {
                    return '<div role="radio" class="tm-w-radio" aria-checked="' + (m === 'Balanced') + '" data-tm-item="rm-' + m.toLowerCase() + '" data-tm-flat data-tm-label="' + m + '">' + m + '</div>';
                  }).join('') +
                '</div></div>' +
              '<label class="tm-w-checkrow"><input type="checkbox" class="tm-w-check" checked data-tm-label="Notify owners" data-tm-stop="notify">Notify owners</label>' +
              '<div><button type="button" class="tm-w-btn" aria-expanded="' + drawerOpen + '" aria-controls="tm-w-drawer" data-tm-opens="drawer" data-tm-stop="edit-rule">Edit routing rule</button></div>' +
            '</div>' +
            '<p class="tm-w-preview" data-tm-excluded="Rule preview"><span class="tm-w-label">Current rule</span>Escalate after 15 min → Platform on-call</p>' +
          '</div>' +
          (broken ? '' : drawer) +
          footer +
        '</div>' +
      '</div>';

    var dialog =
      '<div class="tm-w-scrim" data-tm-scrim' + (modalOpen ? '' : ' hidden') + '></div>' +
      '<div role="alertdialog"' + (broken ? '' : ' aria-modal="true" data-tm-trap data-tm-return') + ' aria-labelledby="tm-w-dlg-title" aria-describedby="tm-w-dlg-desc" class="tm-w-dialog" data-tm-overlay="modal"' + (modalOpen ? '' : ' hidden') + '>' +
        '<div class="tm-w-dlg-head"><h2 class="tm-w-h tm-w-h--flush" id="tm-w-dlg-title" data-tm-excluded="Dialog title">Publish routing changes?</h2>' +
          '<button type="button" class="tm-w-icon" aria-label="Close dialog" data-tm-close data-tm-stop="m-close">' + ICON.close + '</button></div>' +
        '<p class="tm-w-dlg-desc" id="tm-w-dlg-desc">This replaces live routing for 3 on-call teams and cannot be undone.</p>' +
        '<div class="tm-w-dlg-actions">' +
          '<button type="button" class="tm-w-btn" data-tm-close data-tm-stop="m-cancel"' + (broken ? '' : ' data-tm-initial') + '>Cancel</button>' +
          '<button type="button" class="tm-w-btn tm-w-btn--danger" data-tm-close="confirm" data-tm-destructive data-tm-stop="m-confirm' + (broken ? '-first' : '') + '"' + (broken ? ' data-tm-initial' : '') + '>Confirm publish</button>' +
        '</div>' +
      '</div>';

    return '' +
      '<div class="tm-w-bg" data-tm-background' + (modalOpen && !broken ? ' inert' : '') + '>' +
        '<header class="tm-w-header" data-tm-landmark="header" data-tm-landmark-label="<header>">' +
          '<nav class="tm-w-crumbs" aria-label="Breadcrumb" data-tm-landmark="nav" data-tm-landmark-label="<nav> Breadcrumb">' +
            '<a href="#" class="tm-w-navlink" data-tm-stop="crumb-settings">Settings</a><span class="tm-w-crumb-sep" aria-hidden="true">/</span>' +
            '<a href="#" class="tm-w-navlink" aria-current="page" data-tm-stop="crumb-routing">Routing</a>' +
          '</nav>' +
          '<span class="tm-w-slot" data-tm-slot="overlay-state" aria-hidden="true"></span>' +
        '</header>' +
        '<div class="tm-w-main tm-w-settings" id="tm-w-main" tabindex="-1" data-tm-main data-tm-landmark="main" data-tm-landmark-label="<main>">' +
          '<nav class="tm-w-treenav" aria-label="Settings sections" data-tm-landmark="nav" data-tm-landmark-label="<nav> Sections">' +
            '<ul role="tree"' + (broken ? '' : ' aria-label="Settings sections"') + ' class="tm-w-tree" data-tm-composite="tree" data-tm-stop="tree">' + TREE.map(treeNode).join('') + '</ul>' +
          '</nav>' +
          form +
        '</div>' +
        (broken ? drawer : '') +
      '</div>' +
      dialog;
  }

  var settingsStops = {
    'crumb-settings': {
      label: 'Settings', pattern: 'Link', keys: ['Tab'], contract: 'nav[aria-label="Breadcrumb"] > a', std: '2.4.3',
      spec: { aria: '`<nav aria-label="Breadcrumb">` with native links.', keys: '`Enter` follows the link.', focus: 'Background link: unreachable while the confirm dialog is open (`inert`).' }
    },
    'crumb-routing': {
      label: 'Routing', pattern: 'Link', keys: ['Tab'], contract: 'a[aria-current="page"]', std: '4.1.2',
      spec: { aria: '`aria-current="page"` marks the current page.', keys: '`Enter` follows the link.', focus: 'Linear DOM order.' }
    },
    'tree': {
      label: 'Settings tree', pattern: 'Tree view', keys: ['Tab', '↑ ↓', '← →', 'Home', 'End'], contract: 'role="tree" · roving tabindex="0/-1"', std: 'APG',
      composite: {
        kind: 'tree', role: 'tree', itemPattern: 'Tree item',
        report: [
          '`role="tree"` with nested `role="treeitem"` nodes and `role="group"` children; parent nodes carry `aria-expanded`, the current page carries `aria-selected="true"`.',
          'Roving tabindex: exactly one visible treeitem has `tabindex="0"` (the selected node on first entry).',
          'Keys: `↑` / `↓` move through visible nodes; `→` expands a closed node or moves to its first child; `←` collapses an open node or moves to its parent; `Home` / `End` jump to the first / last visible node; `Enter` selects.',
          'One Tab stop: the next `Tab` moves into the form.'
        ]
      },
      spec: {
        aria: '`role="tree"` → `role="treeitem"` (`aria-expanded` on parents, `aria-selected` on the current node) → `role="group"`.',
        keys: '`↑` `↓` visible nodes; `→` expand / first child; `←` collapse / parent; `Home` / `End`; `Enter` selects.',
        focus: 'One Tab stop; collapsing a parent never strands focus on a hidden child.'
      }
    },
    'acc': {
      label: 'Advanced limits', pattern: 'Disclosure', keys: ['Tab', 'Enter'], contract: 'h3 > button[aria-expanded][aria-controls]', std: '4.1.2',
      spec: { aria: 'Accordion header: `<button aria-expanded aria-controls>` inside a heading.', keys: '`Enter` / `Space` show or hide the panel.', focus: 'Focus stays on the header; hidden fields leave the Tab order.' }
    },
    'acc-retries': {
      label: 'Max retries', pattern: 'Input', keys: ['Tab', '↑ ↓'], contract: 'input[type="number"]', std: '2.4.3',
      spec: { aria: 'Labelled number input inside the accordion panel.', keys: '`↑` `↓` step the value.', focus: 'Reachable only while Advanced limits is expanded.' }
    },
    'acc-timeout': {
      label: 'Timeout', pattern: 'Input', keys: ['Tab', '↑ ↓'], contract: 'input[type="number"]', std: '2.4.3',
      spec: { aria: 'Labelled number input inside the accordion panel.', keys: '`↑` `↓` step the value.', focus: 'Reachable only while Advanced limits is expanded.' }
    },
    'mode': {
      label: 'Routing mode', pattern: 'Radio group', keys: ['Tab', '↑ ↓ ← →', 'Space'], contract: 'role="radiogroup" · roving tabindex="0/-1"', std: 'APG',
      composite: {
        kind: 'radiogroup', role: 'radiogroup', itemPattern: 'Radio',
        report: [
          '`role="radiogroup"` labelled "Routing mode" with `role="radio"` options `Strict`, `Balanced`, `Manual`; `aria-checked` marks the choice.',
          'Roving tabindex: the checked radio has `tabindex="0"`; the others `tabindex="-1"`.',
          'Keys: `↓` / `→` move to and check the next option, `↑` / `←` the previous (wrapping); `Space` checks the focused option.',
          'One Tab stop: the next `Tab` moves to `Notify owners`.'
        ]
      },
      spec: {
        aria: '`role="radiogroup" aria-labelledby` → `role="radio" aria-checked`.',
        keys: '`↑` `↓` `←` `→` move and check (wrap); `Space` checks.',
        focus: 'One Tab stop that lands on the checked option.'
      }
    },
    'notify': {
      label: 'Notify owners', pattern: 'Checkbox', keys: ['Tab', 'Space'], contract: 'label > input[type="checkbox"]', std: '4.1.2',
      spec: { aria: 'Native checkbox wrapped in its `<label>`.', keys: '`Space` toggles.', focus: 'Linear DOM order.' }
    },
    'edit-rule': {
      label: 'Edit routing rule', pattern: 'Drawer trigger', keys: ['Tab', 'Enter'], contract: 'button[aria-expanded][aria-controls="drawer"]', std: '2.4.3',
      spec: {
        aria: '`<button aria-expanded aria-controls>` that opens the non-modal drawer.',
        keys: '`Enter` / `Space` opens the drawer.',
        focus: 'On open, focus moves to the drawer\u2019s Close `×`; `Esc` returns it here.'
      }
    },
    'd-close': {
      label: 'Close rule editor', pattern: 'Button', keys: ['Tab', 'Enter', 'Esc'], contract: 'aside[role="region"] button · initial focus', std: ['2.4.3', '2.1.2'],
      spec: {
        aria: 'Icon-only `<button aria-label="Close rule editor">`; the drawer is `<aside role="region" aria-label="Routing rule editor">` with no `aria-modal`.',
        keys: '`Enter` or `Esc` closes the drawer.',
        focus: 'Receives focus when the drawer opens. Closing returns focus to `Edit routing rule`.'
      }
    },
    'd-name': {
      label: 'Rule name', pattern: 'Input', keys: ['Tab', 'type'], contract: 'aside input[type="text"]', std: '2.4.3',
      spec: { aria: 'Labelled text input.', keys: 'Edit inline.', focus: 'Drawer content follows its trigger in the DOM.' }
    },
    'd-team': {
      label: 'Target team', pattern: 'Select', keys: ['Tab', '↑ ↓'], contract: 'aside select', std: '4.1.2',
      spec: { aria: 'Native `<select>` with a visible label.', keys: '`↑` `↓` change the value.', focus: 'Linear DOM order.' }
    },
    'd-apply': {
      label: 'Apply rule', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'aside button · last drawer stop', std: '2.1.2',
      spec: { aria: 'Native `<button>`.', keys: '`Enter` applies the rule.', focus: 'No trap: the next `Tab` leaves the drawer for `Discard` in the sticky footer.' }
    },
    'discard': {
      label: 'Discard', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'sticky footer · left · first in DOM', std: ['2.4.3', '2.4.11'],
      spec: { aria: 'Native `<button>` in the sticky footer.', keys: '`Enter` discards changes.', focus: 'Footer is last in the main DOM, and its buttons follow visual order left to right.' }
    },
    'publish': {
      label: 'Save & Publish', pattern: 'Dialog trigger', keys: ['Tab', 'Enter'], contract: 'button[aria-haspopup="dialog"] · right', std: '2.4.3',
      spec: { aria: '`<button aria-haspopup="dialog">` that opens the confirm `role="alertdialog"`.', keys: '`Enter` / `Space` opens the confirmation.', focus: 'Closing the dialog returns focus here.' }
    },
    'm-close': {
      label: 'Close dialog', pattern: 'Button', keys: ['Tab', 'Enter', 'Esc'], contract: 'role="alertdialog" button[aria-label]', std: ['2.4.3', 'APG'],
      spec: { aria: 'Icon-only `<button aria-label="Close dialog">`.', keys: '`Enter` or `Esc` closes the dialog.', focus: 'First control in the dialog; `Tab` from `Confirm publish` wraps back here.' }
    },
    'm-cancel': {
      label: 'Cancel', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'role="alertdialog" · initial focus', std: ['2.4.3', 'APG'],
      spec: { aria: 'Native `<button>`; the least destructive action.', keys: '`Enter` closes without publishing.', focus: 'Receives focus when the dialog opens (W3C APG Alert Dialog).' }
    },
    'm-confirm': {
      label: 'Confirm publish', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'role="alertdialog" · destructive · last', std: ['2.4.3', 'APG'],
      spec: { aria: 'Native `<button>` styled as destructive.', keys: '`Enter` publishes.', focus: 'Last control; `Tab` wraps to Close `×`, `Shift+Tab` from Close `×` wraps here.' }
    },
    'd-close-late': {
      label: 'Close rule editor', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'aside at end of DOM · no focus handoff', std: '2.4.3',
      issue: {
        std: '2.4.3',
        fix: 'Render the drawer right after `Edit routing rule` and move focus to Close `×` when it opens.',
        why: 'the drawer is portaled to the end of the DOM and never receives focus when it opens.'
      },
      spec: { aria: 'Fails: the drawer lives at the end of the DOM.', keys: 'Users must tab past the sticky footer to reach it.', focus: 'Focus stays on the trigger when the drawer opens.' }
    },
    'd-name-late': {
      label: 'Rule name', pattern: 'Input', keys: ['Tab'], contract: 'aside[data-trap] input', std: '2.1.2',
      issue: { std: '2.1.2', fix: 'Remove the focus trap: a non-modal drawer must let `Tab` leave.', why: '`Tab` wraps inside the non-modal drawer and `Esc` is ignored.' },
      spec: { aria: 'Fails: a focus trap on a non-modal panel.', keys: '`Tab` cycles inside the drawer.', focus: 'Keyboard users cannot leave.' }
    },
    'd-team-late': {
      label: 'Target team', pattern: 'Select', keys: ['Tab'], contract: 'aside[data-trap] select', std: '2.1.2',
      issue: { std: '2.1.2', fix: 'Remove the focus trap: a non-modal drawer must let `Tab` leave.', why: '`Tab` wraps inside the non-modal drawer and `Esc` is ignored.' },
      spec: { aria: 'Fails: a focus trap on a non-modal panel.', keys: '`Tab` cycles inside the drawer.', focus: 'Keyboard users cannot leave.' }
    },
    'd-apply-late': {
      label: 'Apply rule', pattern: 'Button', keys: ['Tab'], contract: 'aside[data-trap] button', std: '2.1.2',
      issue: { std: '2.1.2', fix: 'Remove the focus trap: a non-modal drawer must let `Tab` leave.', why: '`Tab` from here wraps back to Close `×` instead of leaving the drawer.' },
      spec: { aria: 'Fails: a focus trap on a non-modal panel.', keys: '`Tab` wraps to the drawer\u2019s first control.', focus: 'Keyboard users cannot leave.' }
    },
    'publish-rev': {
      label: 'Save & Publish', pattern: 'Dialog trigger', keys: ['Tab', 'Enter'], contract: 'sticky footer · row-reverse · first in DOM', std: '2.4.3',
      issue: {
        std: '2.4.3',
        fix: 'Order the footer DOM as `Discard`, `Save & Publish` and drop `flex-direction: row-reverse`.',
        why: '`flex-direction: row-reverse` draws this button on the right, but it comes first in the DOM.'
      },
      spec: { aria: 'Fails: DOM order is reversed by CSS.', keys: 'Focus goes right, then back left.', focus: 'Never reorder interactive content with CSS alone.' }
    },
    'discard-rev': {
      label: 'Discard', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'sticky footer · row-reverse · last in DOM', std: '2.4.3',
      issue: {
        std: '2.4.3',
        fix: 'Order the footer DOM as `Discard`, `Save & Publish` and drop `flex-direction: row-reverse`.',
        why: 'it is drawn on the left but reached after `Save & Publish`.'
      },
      spec: { aria: 'Fails: DOM order is reversed by CSS.', keys: 'Focus moves right to left.', focus: 'Match DOM order to visual order.' }
    },
    'm-confirm-first': {
      label: 'Confirm publish', pattern: 'Button', keys: ['Tab', 'Enter'], contract: 'dialog without aria-modal · initial focus', std: '2.4.3',
      issue: {
        std: '2.4.3',
        fix: 'Focus `Cancel` on open, add `aria-modal="true"`, mark the background `inert`, and wrap `Tab` inside the dialog.',
        why: 'the destructive action gets initial focus and `Tab` escapes to the background.'
      },
      spec: { aria: 'Fails: no `aria-modal`, no `inert` background.', keys: 'A stray `Enter` publishes immediately; `Tab` leaks behind the dialog.', focus: 'Initial focus belongs on the least destructive action.' }
    }
  };

  var settingsOverlays = {
    id: 'settings',
    name: 'Settings & Overlays',
    challenge: 'A drawer, sticky bar, and confirm dialog each handle focus.',
    context: 'Settings with a side panel and a confirmation.',
    caption: 'Settings with a drawer, sticky footer, and confirm dialog that each manage focus.',
    landmarks: [
      { tag: '<header>', label: 'Breadcrumb and Overlay State', depth: 0 },
      { tag: '<nav aria-label="Breadcrumb">', label: 'Settings · Routing', depth: 1 },
      { tag: '<main id="main" tabindex="-1">', label: 'Settings tree and Escalations form; sticky footer is last', depth: 0 },
      { tag: '<nav aria-label="Settings sections">', label: 'role="tree": Routing · Alerts · Access', depth: 1 },
      { tag: '<aside role="region" aria-label="Routing rule editor">', label: 'Non-modal drawer; belongs directly after Edit routing rule in the DOM', depth: 1 },
      { tag: 'role="alertdialog" aria-modal="true"', label: 'Confirm publish; outside the inert background (not a landmark)', depth: 0 }
    ],
    render: renderSettings,
    stops: settingsStops,
    overlayStates: [
      { id: 'base', label: 'Base View', caption: 'Tree and radio group are one stop each; the sticky footer is last in DOM order.' },
      { id: 'drawer', label: 'Drawer Open', caption: 'Focus moves to Close ×; Tab runs through the drawer and back into the page (no trap).' },
      { id: 'modal', label: 'Modal Open', caption: 'Background is `inert`, so only dialog controls are stops; focus starts on Cancel and wraps.' }
    ],
    defaultOverlay: 'modal',
    hops: [
      { label: '`Edit routing rule` → drawer Close `×`', from: '[data-tm-opens="drawer"]', to: '[data-tm-overlay="drawer"] [data-tm-close]', overlay: 'drawer' },
      { label: '`Discard` → `Save & Publish`', from: '[data-tm-sticky] [data-tm-stop^="discard"]', to: '[data-tm-sticky] [data-tm-opens="modal"]', overlay: 'base' }
    ],
    arcs: [
      { spec: 'accessible', kind: 'loop', from: '[data-tm-stop="m-confirm"]', to: '[data-tm-stop="m-close"]', label: 'Tab wraps · trap' },
      { spec: 'accessible', kind: 'return', from: '[data-tm-overlay="modal"]', to: '[data-tm-stop="publish"]', label: 'Esc ↩' },
      { spec: 'accessible', kind: 'pass', from: '[data-tm-overlay="drawer"]', label: 'Tab exits · no trap' },
      { spec: 'accessible', kind: 'return', from: '[data-tm-overlay="drawer"]', to: '[data-tm-stop="edit-rule"]', label: 'Esc ↩' },
      { spec: 'accessible', kind: 'pad', from: '.tm-w-fscroll', to: '[data-tm-sticky]', label: 'scroll-padding-bottom' },
      { spec: 'broken', kind: 'leak', from: '[data-tm-stop="m-confirm-first"]', to: '[data-tm-stop="crumb-settings"]', label: 'Tab leaks behind', tone: 'issue' },
      { spec: 'broken', kind: 'loop', from: '[data-tm-stop="d-apply-late"]', to: '[data-tm-stop="d-close-late"]', label: 'Tab trapped · 2.1.2', tone: 'issue' },
      { spec: 'broken', kind: 'pad', from: '.tm-w-fscroll', to: '[data-tm-sticky]', label: 'no scroll-padding · 2.4.11', tone: 'issue' }
    ],
    contracts: [
      {
        title: 'Non-modal slide-over drawer (`<aside role="region">`)', std: ['2.4.3', '2.1.2'],
        lines: [
          '`<aside role="region" aria-label="Routing rule editor">` with no `aria-modal`; the page behind it stays operable.',
          'DOM placement: directly after `Edit routing rule`, which carries `aria-expanded` and `aria-controls`.',
          'On open, focus moves to the drawer\u2019s Close `×` · WCAG 2.4.3 [A].',
          'No trap: `Tab` moves through `Rule name`, `Target team`, `Apply rule`, then leaves for `Discard` in the sticky footer · WCAG 2.1.2 [A].',
          'First `Esc` closes the drawer and returns focus to `Edit routing rule`.'
        ]
      },
      {
        title: 'Irreversible confirmation (`role="alertdialog"`)', std: ['2.4.3', '2.1.2', 'APG'],
        lines: [
          '`role="alertdialog"` with `aria-modal="true"`, `aria-labelledby` (title) and `aria-describedby` (consequence text).',
          'Why `role="alertdialog"` and not `role="dialog"`: this dialog interrupts the workflow to confirm an irreversible action. An alert dialog tells assistive technology to announce its title and warning text immediately and signals that a response is required. Use `role="dialog"` for general modal content such as forms or settings.',
          'The background is marked `inert` and dimmed, so it leaves the Tab order and the accessibility tree.',
          'Initial focus lands on `Cancel`, the least destructive action (W3C APG Alert Dialog).',
          '`Tab` / `Shift+Tab` wrap strictly inside `×` → `Cancel` → `Confirm publish` · WCAG 2.4.3 [A].',
          'First `Esc` closes the dialog and returns focus to `Save & Publish`, so the trap always has a keyboard exit · WCAG 2.1.2 [A].'
        ]
      },
      {
        title: 'Sticky footer & Focus Not Obscured', std: ['2.4.3', '2.4.11', '2.4.12'],
        lines: [
          'The footer is the last element in the main DOM, and its buttons follow visual order: `Discard` (left), then `Save & Publish` (right). Never reverse it with `flex-direction: row-reverse` · WCAG 2.4.3 [A].',
          'The scrolling form sets `scroll-padding-bottom` greater than the footer height, so a focused field is never fully hidden (WCAG 2.4.11 [AA]) and never partly covered (WCAG 2.4.12 [AAA]).'
        ]
      }
    ],
    broken: {
      failing: ['2.1.2', '2.4.3', '2.4.11', '4.1.2'],
      flatten: [],
      caption: 'Reversed footer, no scroll-padding, a drawer that traps focus at the end of the DOM, and a dialog that leaks focus.',
      issues: [
        { std: '2.4.3', text: 'The sticky footer DOM is `Save & Publish`, `Discard`, reversed on screen with `flex-direction: row-reverse`.' },
        { std: '2.4.11', text: '`scroll-padding-bottom` is removed; focused fields at the bottom of the form scroll behind the sticky footer.' },
        { std: '2.4.3', text: 'The non-modal drawer is portaled to the end of the DOM and opens without moving focus.' },
        { std: '2.1.2', text: 'Once focus reaches the drawer, `Tab` wraps inside it and `Esc` is ignored, so keyboard users cannot leave.' },
        { std: '2.4.3', text: 'The confirm dialog focuses the destructive `Confirm publish` first and leaves the background reachable: no `aria-modal`, no `inert`, so `Tab` leaks behind it.' },
        { std: '4.1.2', text: 'The settings tree has no accessible name (`aria-label` removed).' }
      ]
    },
    qa: [
      { level: 'APG', text: 'The settings tree is one Tab stop: `↑` / `↓` move through visible nodes, `→` expands or enters a child, `←` collapses or returns to the parent, `Home` / `End` jump.' },
      { level: 'APG', text: 'Routing mode is one Tab stop: arrow keys move and check `Strict`, `Balanced`, `Manual`.' },
      { level: 'A', text: 'The settings tree, radio group and dialog expose accessible names; `aria-describedby` targets resolve (4.1.2).' },
      { level: 'A', text: 'The sticky footer is last in the DOM and matches visual order: `Discard`, then `Save & Publish` (2.4.3).' },
      { level: 'AA', text: 'A focused field is never fully hidden behind the sticky footer (2.4.11).' },
      { level: 'AAA benchmark', text: 'With `scroll-padding-bottom`, a focused field is not even partly covered by the footer (2.4.12).' },
      { level: 'A', text: '`Edit routing rule` moves focus to the drawer\u2019s Close `×` (2.4.3), and `Tab` continues through the drawer and out to `Discard` with no trap (2.1.2).' },
      { level: 'A', text: '`Esc` closes the drawer and returns focus to `Edit routing rule` (2.1.2).' },
      { level: 'A', text: '`Save & Publish` opens a `role="alertdialog"` with `aria-modal="true"`; focus starts on `Cancel`, and `Tab` / `Shift+Tab` wrap inside `×`, `Cancel`, `Confirm publish` (2.4.3).' },
      { level: 'A', text: '`Esc` closes the dialog and returns focus to `Save & Publish`; a second `Esc` exits Test live (2.1.2).' },
      { level: 'APG', text: 'Irreversible confirmations use `role="alertdialog"`, not `role="dialog"`, so the warning is announced at once and a response is expected.' }
    ]
  };

  global.TabMapData = {
    wcag: WCAG,
    scenarios: [operationsDashboard, masterDetail, workflowBoard, settingsOverlays]
  };
})(window);
