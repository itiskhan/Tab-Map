/*
 * Tab Map — focus-order annotation engine.
 *
 * Modules (in order): utilities · state · theme · sequence model · wireframe
 * renderer · Focus Overlay renderer · rail · compliance evaluator · live
 * keyboard simulator · Markdown report · controls & shortcuts · init.
 *
 * The Tab sequence is never hard-coded: it is derived from the rendered
 * wireframe DOM (native focusability + tabindex + roving state + inert), so
 * every count, delta and badge reflects real browser behavior. In Annotate
 * mode every mock control is parked at tabindex="-1" with its authored value
 * kept in data-tm-hold; the model reads through the hold.
 */
(function () {
  'use strict';

  var DATA = window.TabMapData;
  if (!DATA || !DATA.scenarios || !DATA.scenarios.length) return;

  /* ====================================================================== */
  /* Utilities                                                               */
  /* ====================================================================== */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* Escapes text, then renders `backtick` spans as <code>. */
  function rich(s) {
    return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>');
  }

  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  function signed(n) { return n > 0 ? '+' + n : n < 0 ? '\u2212' + (-n) : '0'; }

  function isHidden(n) { return !!n.closest('[hidden]'); }

  function shown(n) { return !!n && !isHidden(n) && n.getClientRects().length > 0; }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  var mobileQuery = window.matchMedia('(max-width: 760px)');
  var THEME_KEY = 'tm-theme';

  function isMobile() { return mobileQuery.matches; }

  var ICON_CHEV = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 6.5 8 10l3.5-3.5"/></svg>';

  /* ====================================================================== */
  /* State                                                                   */
  /* ====================================================================== */

  var state = {
    scenarioId: DATA.scenarios[0].id,
    broken: false,
    mode: 'annotate',
    overlay: true,
    paths: true,
    numbers: true,  // every badge numbered; off keeps resting stops as micro-dots
    wireTheme: 'light', // wireframe stage theme, independent of the host theme
    landmarks: false,
    excludedPinned: false,
    excludedHover: false,
    overlayState: {}, // scenario -> overlay state id (view state, not a modification)
    orders: {},      // "scenario:spec[:overlay]" -> stop keys in authored order
    roving: {},      // "scenario:compositeKey" -> false when disabled
    memory: {},      // "scenario:compositeKey" -> last-focused item key
    expanded: {},    // stop key -> true when its drawer is open
    measures: {},    // "scenario:broken:overlay" -> measurement of an offscreen render
    canvasScale: 1,
    scaleDims: null,
    layoutMobile: null,
    mobileSeqOpen: false,
    hover: null,
    selected: null,
    liveKey: null,
    lastLiveEl: null,
    lastParts: null,
    escArmed: false,
    seq: [],
    domKeys: [],
    natKeys: [],
    rects: [],
    arcEls: []
  };

  var el = {
    root: document.documentElement,
    panel: $('#tm-canvas-panel'),
    toolbar: $('#tm-toolbar'),
    toolbarSteps: $('#tm-toolbar-steps'),
    canvasFoot: $('#tm-canvas-foot'),
    canvasFootRow: $('#tm-canvas-foot-row'),
    tabs: $('#tm-tabs'),
    captionLine: $('#tm-caption-line'),
    display: $('#tm-display'),
    displayBtn: $('#tm-display-btn'),
    displayPanel: $('#tm-display-panel'),
    broken: $('#tm-broken'),
    mistakesNote: $('#tm-mistakes-note'),
    overlay: $('#tm-overlay'),
    paths: $('#tm-paths'),
    numbers: $('#tm-numbers'),
    wireThemeBtn: $('#tm-wire-theme'),
    landmarks: $('#tm-landmarks'),
    ostateBar: $('#tm-ostate-bar'),
    stage: $('#tm-stage'),
    inner: $('#tm-stage-inner'),
    wire: $('#tm-wire'),
    ostate: $('#tm-ostate'),
    mobileStepper: $('#tm-mobile-stepper'),
    mobilePos: $('#tm-mobile-pos'),
    svg: $('#tm-svg'),
    gFrames: $('#tm-svg-frames'),
    gSpot: $('#tm-svg-spot'),
    gPaths: $('#tm-svg-paths'),
    gArcs: $('#tm-svg-arcs'),
    gBadges: $('#tm-svg-badges'),
    gCues: $('#tm-svg-cues'),
    hudKey: $('#tm-hud-key'),
    hudFocus: $('#tm-hud-focus'),
    hudWhy: $('#tm-hud-why'),
    step: $('#tm-step'),
    stepBack: $('#tm-step-back'),
    copy: $('#tm-copy'),
    rail: $('#tm-rail'),
    status: $('#tm-status'),
    railSum: $('#tm-rail-sum'),
    railPos: $('#tm-rail-pos'),
    sumHelp: $('#tm-sum-help'),
    sumBtn: $('#tm-sum-btn'),
    sumList: $('#tm-sum-list'),
    caption: $('#tm-caption'),
    excluded: $('#tm-excluded'),
    excludedText: $('#tm-excluded-text'),
    guard: $('#tm-guard'),
    mobileActive: $('#tm-mobile-active'),
    seqToggle: $('#tm-seq-toggle'),
    seqToggleLabel: $('#tm-seq-toggle-label'),
    seq: $('#tm-seq'),
    theme: $('#tm-theme'),
    about: $('#tm-about'),
    aboutLink: $('.tm-about-link'),
    announce: $('#tm-sr-status'),
    skip: $('.tm-skip'),
    main: $('#tm-main')
  };

  function scenario() {
    for (var i = 0; i < DATA.scenarios.length; i++) {
      if (DATA.scenarios[i].id === state.scenarioId) return DATA.scenarios[i];
    }
    return DATA.scenarios[0];
  }

  function overlayOf(sc) {
    sc = sc || scenario();
    if (!sc.overlayStates) return null;
    return state.overlayState[sc.id] || sc.defaultOverlay || sc.overlayStates[0].id;
  }

  function overlayDef(sc, id) {
    var list = sc.overlayStates || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function live() { return state.mode === 'live'; }
  function specKey() {
    var o = overlayOf();
    return state.scenarioId + ':' + (state.broken ? 'broken' : 'accessible') + (o ? ':' + o : '');
  }
  function rovingKey(ck) { return state.scenarioId + ':' + ck; }

  /* A Broken spec flattens the composites it lists (all of them when it lists none). */
  function rovingFor(sc, broken, ck) {
    if (!broken) return true;
    var f = sc.broken && sc.broken.flatten;
    return !!f && f.indexOf(ck) < 0;
  }

  function rovingOn(ck) {
    if (state.broken) return rovingFor(scenario(), true, ck);
    return state.roving[rovingKey(ck)] !== false;
  }

  function announce(msg) {
    el.announce.textContent = '';
    window.setTimeout(function () { el.announce.textContent = msg; }, 30);
  }

  function std(ref) {
    if (ref === 'APG') return { label: 'W3C APG', short: 'APG', level: 'APG', name: 'WAI-ARIA Authoring Practices Guide', plain: 'Follows the official keyboard pattern for this kind of widget.' };
    var c = DATA.wcag[ref];
    if (!c) return { label: 'WCAG ' + ref, short: ref, level: '', name: '', plain: '' };
    return { label: 'WCAG ' + ref + ' [' + c.level + ']', short: ref + ' [' + c.level + ']', level: c.level, name: c.name, plain: c.plain || '' };
  }

  function stdRefs(ref) { return Array.isArray(ref) ? ref : [ref]; }
  function stdLabel(ref) { return stdRefs(ref).map(function (r) { return std(r).label; }).join(' + '); }

  /* ====================================================================== */
  /* Theme                                                                   */
  /* ====================================================================== */

  function themeOverride() {
    try {
      var t = sessionStorage.getItem(THEME_KEY);
      return t === 'dark' || t === 'light' ? t : null;
    } catch (e) { return null; }
  }

  function applyTheme() {
    var t = themeOverride() || (darkQuery.matches ? 'dark' : 'light');
    el.root.setAttribute('data-theme', t);
    el.theme.setAttribute('aria-pressed', String(t === 'dark'));
  }

  function toggleTheme() {
    var next = el.root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { sessionStorage.setItem(THEME_KEY, next); } catch (e) { /* storage unavailable */ }
    applyTheme();
    announce(next === 'dark' ? 'Dark mode on' : 'Dark mode off');
  }

  /* ====================================================================== */
  /* Sequence model                                                          */
  /* ====================================================================== */

  var FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';
  var HOLD = 'data-tm-hold';

  /* Authored tabindex, read through the Annotate-mode hold ("" = no attribute). */
  function tiAttr(n) {
    if (!n.hasAttribute(HOLD)) return n.getAttribute('tabindex');
    var v = n.getAttribute(HOLD);
    return v === '' ? null : v;
  }

  function setTi(n, v) {
    if (n.hasAttribute(HOLD)) n.setAttribute(HOLD, v === null ? '' : v);
    else if (v === null) n.removeAttribute('tabindex');
    else n.setAttribute('tabindex', v);
  }

  function tabIndexOf(n) {
    var ti = tiAttr(n);
    return ti === null ? 0 : parseInt(ti, 10) || 0;
  }

  function focusables(root) {
    return $$(FOCUSABLE, root).filter(function (n) {
      if (n.disabled) return false;
      if (n.closest('[hidden]')) return false;
      if (n.closest('[role="menu"]')) return false;
      var inert = n.closest('[inert]');
      if (inert && inert !== root && root.contains(inert)) return false;
      var ti = tiAttr(n);
      return !(ti !== null && parseInt(ti, 10) < 0);
    });
  }

  /* Browser sequential focus order: positive tabindex ascending first, then DOM order. */
  function tabOrder(list) {
    return list.map(function (n, i) { return { n: n, i: i, t: tabIndexOf(n) }; }).sort(function (a, b) {
      var ap = a.t > 0;
      var bp = b.t > 0;
      if (ap && bp) return a.t - b.t || a.i - b.i;
      if (ap) return -1;
      if (bp) return 1;
      return a.i - b.i;
    }).map(function (x) { return x.n; });
  }

  function collectStops(root, isRoving, domOrder) {
    var out = [];
    var seen = {};
    var list = focusables(root);
    if (!domOrder) list = tabOrder(list);
    list.forEach(function (n) {
      var comp = n.closest('[data-tm-composite]');
      if (comp && comp !== n && root.contains(comp)) {
        var ck = comp.getAttribute('data-tm-stop');
        if (isRoving(ck)) {
          if (!seen[ck]) {
            seen[ck] = true;
            out.push({ key: ck, el: comp, kind: 'composite', compositeKey: ck });
          }
        } else {
          out.push({ key: n.getAttribute('data-tm-item'), el: n, kind: 'item', compositeKey: ck });
        }
      } else {
        out.push({ key: n.getAttribute('data-tm-stop') || 'stop-' + out.length, el: n, kind: 'stop' });
      }
    });
    return out;
  }

  function tagOf(n) {
    var t = n.tagName.toLowerCase();
    var role = n.getAttribute('role');
    if (t === 'input') return 'input[type="' + (n.getAttribute('type') || 'text') + '"]';
    return role ? t + '[role="' + role + '"]' : t;
  }

  function roleOf(n) {
    var r = n.getAttribute('role');
    if (r) return r;
    var t = n.tagName.toLowerCase();
    if (t === 'a') return 'link';
    if (t === 'select') return 'combobox';
    if (t === 'button') {
      var pop = n.getAttribute('aria-haspopup');
      return pop === 'menu' ? 'button (menu)' : pop === 'dialog' ? 'button (dialog)' : 'button';
    }
    if (t === 'input') {
      var type = n.getAttribute('type') || 'text';
      return type === 'checkbox' ? 'checkbox' : type === 'search' ? 'searchbox' : type === 'number' ? 'spinbutton' : 'textbox';
    }
    if (n.hasAttribute('data-tm-main')) return 'main';
    return t;
  }

  function nameOf(n) {
    if (n.hasAttribute('data-tm-main')) return 'Main content';
    var name = n.getAttribute('aria-label') || n.getAttribute('data-tm-label') ||
      n.getAttribute('placeholder') || (n.innerText || n.textContent).replace(/\s+/g, ' ').trim();
    return name.length > 48 ? name.slice(0, 47) + '…' : name;
  }

  function textOf(n) {
    if (!n) return '';
    if (!n.querySelector('[aria-hidden="true"]')) return (n.innerText || n.textContent || '').replace(/\s+/g, ' ').trim();
    var c = n.cloneNode(true);
    c.querySelectorAll('[aria-hidden="true"]').forEach(function (h) { h.remove(); });
    return (c.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function idsResolve(ids) {
    var parts = String(ids || '').trim().split(/\s+/).filter(Boolean);
    var texts = [];
    var missing = [];
    parts.forEach(function (id) {
      var target = document.getElementById(id);
      if (!target) missing.push(id);
      else texts.push(textOf(target) || '#' + id);
    });
    return { parts: parts, texts: texts, missing: missing };
  }

  var VAGUE_NAME = /^(button|icon|link|image|click|click here|here|more|untitled)$/i;

  /* Accessible name and description sources, measured from the rendered stop element (4.1.2). */
  function namingOf(n) {
    var name = { source: 'none', ok: false, text: '' };
    var desc = { source: 'none', ok: true, text: '' };
    if (!n) return { name: name, desc: desc };

    var labelledby = n.getAttribute('aria-labelledby');
    if (labelledby) {
      var lb = idsResolve(labelledby);
      name = {
        source: 'aria-labelledby',
        ok: !lb.missing.length && !!lb.texts.join(' ').trim(),
        text: lb.missing.length ? 'missing #' + lb.missing.join(', #') : lb.texts.join(' ')
      };
    } else if (n.hasAttribute('aria-label')) {
      var al = (n.getAttribute('aria-label') || '').trim();
      name = { source: 'aria-label', ok: !!al, text: al || '(empty)' };
    } else if (n.id) {
      var lab = document.querySelector('label[for="' + String(n.id).replace(/["\\]/g, '\\$&') + '"]');
      if (lab) name = { source: 'label', ok: !!textOf(lab), text: textOf(lab) };
    }
    if (name.source === 'none') {
      var wrapLab = n.closest('label');
      if (wrapLab && wrapLab !== n) name = { source: 'label', ok: !!textOf(wrapLab), text: textOf(wrapLab) };
    }
    if (name.source === 'none') {
      var alt = n.getAttribute('alt');
      if (alt != null) name = { source: 'alt', ok: !!alt.trim(), text: alt.trim() || '(empty)' };
    }
    if (name.source === 'none') {
      var vis = textOf(n);
      if (vis) name = { source: 'visible text', ok: true, text: vis.length > 48 ? vis.slice(0, 47) + '…' : vis };
      else if (n.getAttribute('placeholder')) name = { source: 'placeholder', ok: true, text: n.getAttribute('placeholder') };
      else if (n.getAttribute('data-tm-label')) name = { source: 'data-tm-label', ok: true, text: n.getAttribute('data-tm-label') };
      else if (n.hasAttribute('data-tm-main')) name = { source: 'landmark', ok: true, text: 'Main content' };
      else name = { source: 'none', ok: false, text: 'missing' };
    }
    if (name.ok && VAGUE_NAME.test(name.text.trim())) name = { source: name.source + ' (vague)', ok: false, text: name.text };

    var describedby = n.getAttribute('aria-describedby');
    if (describedby) {
      var db = idsResolve(describedby);
      desc = {
        source: 'aria-describedby',
        ok: !db.missing.length,
        text: db.missing.length ? 'missing #' + db.missing.join(', #') : db.texts.join(' ')
      };
    } else {
      var tip = n.parentElement && n.parentElement.querySelector('[role="tooltip"]');
      if (tip && !tip.hidden) desc = { source: 'tooltip', ok: true, text: textOf(tip) };
      else {
        var status = n.closest('[data-tm-stop], [data-tm-composite], form, fieldset, section, article');
        var help = status && status.querySelector('[role="status"], .tm-w-note, .tm-w-status');
        if (help && help !== n) desc = { source: 'helper text', ok: true, text: textOf(help) };
      }
    }
    return { name: name, desc: desc };
  }

  function namingIssue(naming) {
    if (!naming.name.ok) return 'Accessible name ' + naming.name.source + ': ' + naming.name.text;
    if (!naming.desc.ok) return 'Accessible description ' + naming.desc.source + ': ' + naming.desc.text;
    return '';
  }

  function defFor(stop, sc) {
    if (stop.kind === 'item') {
      var parent = sc.stops[stop.compositeKey] || { label: stop.compositeKey, composite: { role: 'group', itemPattern: 'Item' } };
      var label = stop.el.getAttribute('data-tm-label') || nameOf(stop.el);
      return {
        label: label,
        pattern: parent.composite.itemPattern,
        keys: ['Tab'],
        contract: tagOf(stop.el) + ' · own Tab stop (roving removed)',
        std: 'APG',
        parentLabel: parent.label,
        issue: { std: 'APG', fix: 'Restore roving `tabindex="0/-1"` so ' + parent.label + ' is a single Tab stop with Arrow-key navigation inside.' },
        spec: {
          aria: 'Child of `role="' + parent.composite.role + '"` that now sits in the page Tab order on its own.',
          keys: '`Tab` / `Shift+Tab` only. Arrow keys no longer move focus inside ' + parent.label + '.',
          focus: 'Usability regression, not a WCAG level failure: every extra Tab press slows keyboard and switch users.'
        }
      };
    }
    return sc.stops[stop.key] || {
      label: nameOf(stop.el) || stop.key, pattern: 'Control', keys: ['Tab'], contract: tagOf(stop.el), std: '2.4.3',
      spec: { aria: 'Native element.', keys: '`Tab` / `Shift+Tab`.', focus: 'Follows DOM order.' }
    };
  }

  function applyOrder(nat) {
    var order = state.orders[specKey()];
    if (!order) return nat;
    var last = -1;
    nat.forEach(function (s, i) {
      var r = order.indexOf(s.key);
      if (r >= 0) { s.rank = r; last = r; } else { s.rank = last + (i + 1) / 10000; }
    });
    return nat.slice().sort(function (a, b) { return a.rank - b.rank; });
  }

  /* True when the current Tab sequence differs from DOM source order (reordering or positive tabindex). */
  function isMismatch() {
    for (var i = 0; i < state.seq.length; i++) {
      if (state.seq[i].key !== state.domKeys[i]) return true;
    }
    return false;
  }

  function isIssue(s) { return !!s.def.issue; }

  function defaultItem(items) {
    var vis = items.filter(function (it) { return !isHidden(it); });
    var sel = vis.filter(function (it) { return it.getAttribute('aria-selected') === 'true' || it.getAttribute('aria-checked') === 'true'; });
    return sel[0] || vis[0] || items[0];
  }

  function applyRovingTo(root, isOn, mem) {
    $$('[data-tm-composite]', root).forEach(function (comp) {
      var ck = comp.getAttribute('data-tm-stop');
      var items = $$('[data-tm-item]', comp);
      if (!items.length) return;
      var on = isOn(ck);
      var cur = mem ? mem.get(ck) : null;
      var pick = null;
      items.forEach(function (it) { if (it.getAttribute('data-tm-item') === cur && !isHidden(it)) pick = it; });
      if (!pick) pick = defaultItem(items);
      if (mem) mem.set(ck, pick.getAttribute('data-tm-item'));
      items.forEach(function (it) {
        if (on) setTi(it, it === pick ? '0' : '-1');
        else if (it.hasAttribute('data-tm-flat')) setTi(it, '0');
        else setTi(it, null);
      });
    });
  }

  function hopDistance(stops, root, hop) {
    var from = $(hop.from, root);
    var to = $(hop.to, root);
    if (!from || !to) return null;
    function hits(s, n) { return s.el === n || n.contains(s.el) || s.el.contains(n); }
    var fi = -1;
    var ti = -1;
    stops.forEach(function (s, i) { if (hits(s, from)) fi = i; });
    for (var i = 0; i < stops.length; i++) if (hits(stops[i], to)) { ti = i; break; }
    return fi < 0 || ti < 0 ? null : ti - fi;
  }

  /*
   * Renders a spec offscreen with live styles and measures it the same way as
   * the stage, so baselines and Broken deltas come from the DOM, not from copy.
   */
  function measure(sc, broken, overlay) {
    var key = sc.id + ':' + broken + ':' + overlay;
    if (state.measures[key]) return state.measures[key];
    var host = document.createElement('div');
    host.className = 'tm-wire tm-measure';
    host.setAttribute('aria-hidden', 'true');
    host.setAttribute('inert', '');
    host.innerHTML = sc.render({ broken: broken, overlay: overlay });
    el.inner.appendChild(host);
    var on = function (ck) { return rovingFor(sc, broken, ck); };
    applyRovingTo(host, on, null);
    var stops = collectStops(host, on);
    var tabbable = focusables(host);
    var openOverlay = $$('[data-tm-overlay]', host).filter(function (o) { return !o.hidden; })[0];
    var initial = openOverlay ? $('[data-tm-initial]', openOverlay) : null;
    var m = {
      count: stops.length,
      zones: stops.filter(function (s) { return s.kind === 'composite'; }).length,
      positive: tabbable.filter(function (n) { return tabIndexOf(n) > 0; }).length,
      pointer: $$('[data-tm-pointer-only]', host).filter(function (n) { return !isHidden(n); }).length,
      wrong: $$('[data-tm-excluded]', host).filter(function (n) { return tabbable.indexOf(n) >= 0; }).length,
      padding: $$('[data-tm-scroll]', host).map(function (n) { return parseFloat(window.getComputedStyle(n).scrollPaddingBottom) || 0; }),
      initial: openOverlay ? (initial ? nameOf(initial) + (initial.hasAttribute('data-tm-destructive') ? ' (destructive)' : '') : 'None (focus stays on the trigger)') : '—',
      hops: (sc.hops || []).map(function (h) { return hopDistance(stops, host, h); })
    };
    el.inner.removeChild(host);
    state.measures[key] = m;
    return m;
  }

  function baseline(sc) { return measure(sc, false, overlayOf(sc)); }

  /* ====================================================================== */
  /* Wireframe renderer                                                      */
  /* ====================================================================== */

  function renderWire() {
    var sc = scenario();
    el.wire.innerHTML = sc.render({ broken: state.broken, overlay: overlayOf(sc) });
    el.wire.setAttribute('aria-label', sc.name + ' wireframe');
    Object.keys(state.memory).forEach(function (k) { if (k.indexOf(sc.id + ':') === 0) delete state.memory[k]; });
    syncWireClasses();
  }

  /*
   * Annotate mode keeps every mock control out of the host Tab sequence with
   * tabindex="-1" rather than `inert`, so stage hover and click spotlighting
   * keep working. The authored value is parked in data-tm-hold.
   */
  function holdWire(on) {
    if (on) {
      $$(FOCUSABLE, el.wire).forEach(function (n) {
        if (n.hasAttribute(HOLD)) return;
        n.setAttribute(HOLD, n.getAttribute('tabindex') || '');
        n.setAttribute('tabindex', '-1');
      });
      el.wire.setAttribute('aria-hidden', 'true');
    } else {
      $$('[' + HOLD + ']', el.wire).forEach(function (n) {
        var v = n.getAttribute(HOLD);
        n.removeAttribute(HOLD);
        if (v === '') n.removeAttribute('tabindex'); else n.setAttribute('tabindex', v);
      });
      el.wire.removeAttribute('aria-hidden');
    }
  }

  function syncWireClasses() {
    el.wire.classList.toggle('is-live', live());
    el.wire.classList.toggle('is-landmarks', state.landmarks);
    el.wire.classList.toggle('is-excluded', state.excludedPinned || state.excludedHover);
  }

  var memory = {
    get: function (ck) { return state.memory[rovingKey(ck)]; },
    set: function (ck, v) { state.memory[rovingKey(ck)] = v; }
  };

  function applyRoving() { applyRovingTo(el.wire, rovingOn, memory); }

  /* Moves host controls between desktop and mobile slots so DOM order always matches visual order (WCAG 2.4.3). */
  function syncLayoutMode() {
    var mobile = isMobile();
    if (state.layoutMobile === mobile) return;
    state.layoutMobile = mobile;
    if (mobile) {
      if (live()) exitLive(false);
      state.hover = null;
      el.panel.insertBefore(el.canvasFoot, el.toolbar);
      el.toolbarSteps.appendChild(el.wireThemeBtn);
      el.mobileStepper.insertBefore(el.stepBack, el.mobilePos);
      el.mobileStepper.appendChild(el.step);
      el.ostateBar.appendChild(el.ostate);
      el.ostate.style.left = '';
      el.ostate.style.top = '';
      setMobileSeqOpen(state.mobileSeqOpen);
    } else {
      el.panel.appendChild(el.canvasFoot);
      el.canvasFootRow.appendChild(el.wireThemeBtn);
      el.toolbarSteps.appendChild(el.stepBack);
      el.toolbarSteps.appendChild(el.step);
      el.inner.appendChild(el.ostate);
      el.ostateBar.hidden = true;
      state.canvasScale = 1;
      state.scaleDims = null;
      state.mobileActiveSig = '';
      el.stage.style.removeProperty('--tm-canvas-scale');
      el.stage.style.removeProperty('height');
      el.svg.style.removeProperty('--tm-badge-boost');
    }
  }

  /* Computes and applies the mobile overview scale and outer stage height so the full wireframe fits edge-to-edge. */
  function updateCanvasScale() {
    if (!isMobile()) {
      if (state.canvasScale !== 1 || state.scaleDims) {
        state.canvasScale = 1;
        state.scaleDims = null;
        el.stage.style.removeProperty('--tm-canvas-scale');
        el.stage.style.removeProperty('height');
        el.svg.style.removeProperty('--tm-badge-boost');
      }
      return 1;
    }
    var availW = el.stage.clientWidth || el.panel.clientWidth;
    var natW = el.inner.offsetWidth;
    var natH = el.inner.offsetHeight;
    if (!availW || !natW || !natH) return state.canvasScale || 1;
    var scale = Math.min(1, availW / natW);
    var scaledH = Math.ceil(natH * scale);
    var prev = state.scaleDims;
    if (!prev || prev.availW !== availW || prev.natW !== natW || prev.natH !== natH || prev.scaledH !== scaledH) {
      state.canvasScale = scale;
      state.scaleDims = { availW: availW, natW: natW, natH: natH, scaledH: scaledH };
      el.stage.style.setProperty('--tm-canvas-scale', scale.toFixed(6));
      el.stage.style.height = scaledH + 'px';
    }
    return scale;
  }

  function stageScale(box) {
    var ow = el.inner.offsetWidth;
    if (!ow || !box || !box.width) return 1;
    var s = box.width / ow;
    return Math.abs(s - 1) < 0.002 ? 1 : s;
  }

  function badgeBoost(scale) {
    if (!(scale > 0 && scale < 1)) return 1;
    return Math.min(1.5, Math.max(1, 1 / Math.sqrt(scale)));
  }

  /* Recomputes the model and repaints every dependent surface. */
  function refresh(opts) {
    syncLayoutMode();
    if (opts && opts.rerender) renderWire();
    applyRoving();
    holdWire(!live());
    var sc = scenario();
    var dom = collectStops(el.wire, rovingOn, true);
    var nat = collectStops(el.wire, rovingOn).map(function (s) {
      s.def = defFor(s, sc);
      s.naming = namingOf(s.el);
      return s;
    });
    state.domKeys = dom.map(function (s) { return s.key; });
    state.natKeys = nat.map(function (s) { return s.key; });
    state.seq = applyOrder(nat);
    if (state.selected && !findStop(state.selected)) state.selected = null;
    if (isMobile() && !state.selected && state.seq.length) state.selected = state.seq[0].key;
    el.seqToggleLabel.textContent = 'All ' + plural(state.seq.length, 'stop', 'stops');
    state.mobileActiveSig = '';
    renderRail();
    renderCompliance();
    renderExcluded();
    drawOverlay();
  }

  function findStop(key) {
    for (var i = 0; i < state.seq.length; i++) if (state.seq[i].key === key) return state.seq[i];
    return null;
  }

  function stopIndex(key) {
    for (var i = 0; i < state.seq.length; i++) if (state.seq[i].key === key) return i;
    return -1;
  }

  /* ====================================================================== */
  /* Focus Overlay renderer                                                  */
  /* ====================================================================== */

  var drawQueued = false;
  function queueDraw() {
    if (drawQueued) return;
    drawQueued = true;
    window.requestAnimationFrame(function () { drawQueued = false; drawOverlay(); });
  }

  function relRect(n, box, scale) {
    var r = n.getBoundingClientRect();
    var s = scale || 1;
    return { x: (r.left - box.left) / s, y: (r.top - box.top) / s, w: r.width / s, h: r.height / s };
  }

  /* Clips a stop to the scroll panes it scrolls inside (overlays escape their pane). */
  function clipRect(n, r, box, scale) {
    var p = n.parentElement;
    var escaped = false;
    while (p && p !== el.wire) {
      if (p.hasAttribute('data-tm-overlay')) escaped = true;
      if (!escaped && p.hasAttribute('data-tm-scroll')) {
        var c = relRect(p, box, scale);
        var x1 = Math.max(r.x, c.x);
        var x2 = Math.max(x1, Math.min(r.x + r.w, c.x + c.w));
        var y1 = Math.max(r.y, c.y);
        var y2 = Math.min(r.y + r.h, c.y + c.h);
        if (y2 < y1) { y1 = y2 = Math.min(Math.max(r.y, c.y), c.y + c.h); }
        r = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
      }
      p = p.parentElement;
    }
    return r;
  }

  function radiusOf(n) {
    return parseFloat(window.getComputedStyle(n).borderTopLeftRadius) || 0;
  }

  function inertWithin(n) {
    var i = n.closest('[inert]');
    return !!i && i !== el.wire && el.wire.contains(i);
  }

  function positionOverlayPill(box, scale) {
    var slot = $('[data-tm-slot="overlay-state"]', el.wire);
    el.ostate.hidden = !slot;
    if (isMobile()) {
      el.ostateBar.hidden = !slot;
      if (slot) slot.style.width = '';
      el.ostate.style.left = '';
      el.ostate.style.top = '';
      return;
    }
    el.ostateBar.hidden = true;
    if (!slot) return;
    slot.style.width = el.ostate.offsetWidth + 'px';
    var r = relRect(slot, box, scale);
    el.ostate.style.left = Math.round(r.x) + 'px';
    el.ostate.style.top = Math.round(r.y + (r.h - el.ostate.offsetHeight) / 2) + 'px';
  }

  function drawOverlay() {
    updateCanvasScale();
    var box = el.inner.getBoundingClientRect();
    var scale = stageScale(box);
    var boost = badgeBoost(scale);
    if (boost > 1) el.svg.style.setProperty('--tm-badge-boost', boost.toFixed(3));
    else el.svg.style.removeProperty('--tm-badge-boost');

    positionOverlayPill(box, scale);
    var W = el.inner.offsetWidth || Math.round(box.width / scale);
    var H = el.inner.offsetHeight || Math.round(box.height / scale);
    el.svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    el.svg.setAttribute('width', W);
    el.svg.setAttribute('height', H);
    el.svg.classList.toggle('is-hidden', !state.overlay);
    el.svg.classList.toggle('is-paths-off', !state.paths);
    el.svg.classList.toggle('is-numbers', state.numbers);

    var stopEls = state.seq.map(function (s) { return s.el; });
    var placed = [];
    var glyphs = state.overlay ? textRects(box, scale) : [];
    var gap = boost > 1 ? 3 : 4;
    var clash = function (p) { return placed.some(function (q) { return badgesOverlap(q, p, gap); }); };
    var onText = function (p) { return glyphs.some(function (t) { return badgeCoversText(p, t); }); };
    state.rects = state.seq.map(function (s, i) {
      var r = clipRect(s.el, relRect(s.el, box, scale), box, scale);
      var containsOther = stopEls.some(function (o) { return o !== s.el && s.el.contains(o); });
      var size = badgeSize(i + 1, boost);
      /* Sit on the corner: most of the badge hangs outside, a few pixels stay on the control. */
      var ox = size.w / 2 - Math.round(6 * boost);
      var oy = size.h / 2 - Math.round(6 * boost);
      var corner = function (cx, cy) { return { cx: cx, cy: cy, w: size.w, h: size.h }; };
      var tl = corner(r.x - ox, r.y - oy);
      var tr = corner(r.x + r.w + ox, r.y - oy);
      var bl = corner(r.x - ox, r.y + r.h + oy);
      var br = corner(r.x + r.w + ox, r.y + r.h + oy);
      var corners = containsOther ? [tr, tl, br, bl] : [tl, tr, bl, br];
      var b = corners.filter(function (p) { return !clash(p) && !onText(p); })[0] ||
        corners.filter(function (p) { return !clash(p); })[0];
      if (!b) {
        b = corner(corners[0].cx, corners[0].cy);
        for (var guard = 0; guard < 8 && clash(b); guard++) b.cx += size.w + 8;
      }
      placed.push(b);
      return { key: s.key, x: r.x, y: r.y, w: r.w, h: r.h, cx: b.cx, cy: b.cy, hw: size.w / 2, hh: size.h / 2, i: i, issue: isIssue(s), kind: s.kind, compositeKey: s.compositeKey };
    });

    var frames = $$('[data-tm-composite]', el.wire).filter(function (comp) {
      return shown(comp) && !inertWithin(comp);
    }).map(function (comp) {
      var ck = comp.getAttribute('data-tm-stop');
      var r = clipRect(comp, relRect(comp, box, scale), box, scale);
      var rad = radiusOf(comp) + 2;
      return '<rect class="tm-frame' + (rovingOn(ck) ? '' : ' is-issue') + '" data-key="' + esc(ck) + '" x="' + (r.x - 2) + '" y="' + (r.y - 2) +
        '" width="' + (r.w + 4) + '" height="' + (r.h + 4) + '" rx="' + rad + '" ry="' + rad + '"/>';
    });
    $$('[data-tm-pointer-only]', el.wire).filter(shown).forEach(function (n) {
      var r = relRect(n, box, scale);
      frames.push('<rect class="tm-frame is-issue is-pointer" x="' + (r.x - 2) + '" y="' + (r.y - 2) + '" width="' + (r.w + 4) + '" height="' + (r.h + 4) + '" rx="' + (radiusOf(n) + 2) + '"/>');
    });
    el.gFrames.innerHTML = frames.join('');

    var paths = [];
    for (var i = 0; i < state.rects.length - 1; i++) {
      var a = state.rects[i];
      var b2 = state.rects[i + 1];
      var dx = b2.cx - a.cx;
      var dy = b2.cy - a.cy;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var along = Math.abs(dy) > Math.abs(dx) ? a.hh + b2.hh : a.hw + b2.hw;
      if (dist < along + 12) continue;
      var issue = b2.issue;
      paths.push('<path class="tm-path' + (issue ? ' is-issue' : '') + '" data-from="' + esc(a.key) + '" data-to="' + esc(b2.key) +
        '" d="' + connector(a, b2, dx, dy) + '" marker-end="url(#' + (issue ? 'tm-arrow-issue' : 'tm-arrow-rest') + ')"/>');
    }
    el.gPaths.innerHTML = paths.join('');

    drawArcs(box, scale, W);
    drawCues(box, scale, W);

    var microR = boost > 1 ? (4 * boost).toFixed(1) : '4';
    el.gBadges.innerHTML = state.rects.map(function (r) {
      var wide = r.hw > r.hh;
      var box2 = wide
        ? ' x="' + (r.cx - r.hw) + '" y="' + (r.cy - r.hh) + '" width="' + (r.hw * 2) + '" height="' + (r.hh * 2) + '" rx="' + r.hh + '"'
        : '';
      var ring = wide
        ? '<rect class="tm-badge-ring"' + box2 + '/>'
        : '<circle class="tm-badge-ring" cx="' + r.cx + '" cy="' + r.cy + '" r="' + r.hh + '"/>';
      var dot = wide
        ? '<rect class="tm-badge-dot"' + box2 + '/>'
        : '<circle class="tm-badge-dot" cx="' + r.cx + '" cy="' + r.cy + '" r="' + r.hh + '"/>';
      /* Full badges keep their measured footprint while hidden, so revealing one never moves anything. */
      return '<g class="tm-badge-g' + (r.issue ? ' is-issue' : '') + (r.i === 0 ? ' is-first' : '') + '" data-key="' + esc(r.key) + '">' +
        '<circle class="tm-badge-micro" cx="' + r.cx + '" cy="' + r.cy + '" r="' + microR + '"/>' +
        '<g class="tm-badge-full">' + ring + dot +
        '<text x="' + r.cx + '" y="' + (r.cy + 0.5) + '">' + (r.i + 1) + '</text></g></g>';
    }).join('');

    applyActive();
  }

  /* Rendered text boxes in the wireframe, trimmed of line-height leading, so badges avoid covering copy. */
  function textRects(box, scale) {
    var out = [];
    var s = scale || 1;
    var walker = document.createTreeWalker(el.wire, NodeFilter.SHOW_TEXT);
    var range = document.createRange();
    var n;
    while ((n = walker.nextNode())) {
      if (!n.textContent.trim() || !shown(n.parentElement)) continue;
      range.selectNodeContents(n);
      Array.prototype.forEach.call(range.getClientRects(), function (r) {
        var w = r.width / s;
        var h = r.height / s;
        if (w && h > 6) out.push({ x: (r.left - box.left) / s, y: (r.top - box.top) / s + 3, w: w, h: h - 6 });
      });
    }
    return out;
  }

  /* Single digits stay circles; two digits get a wider pill so the numerals are not cramped. */
  function badgeSize(n, boost) {
    var b = boost || 1;
    return n >= 10 ? { w: Math.round(30 * b), h: Math.round(22 * b) } : { w: Math.round(22 * b), h: Math.round(22 * b) };
  }

  function badgesOverlap(a, b, gap) {
    var g = gap == null ? 4 : gap;
    return Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 + g &&
      Math.abs(a.cy - b.cy) < (a.h + b.h) / 2 + g;
  }

  function badgeCoversText(p, t) {
    var left = p.cx - p.w / 2;
    var top = p.cy - p.h / 2;
    return left < t.x + t.w && left + p.w > t.x && top < t.y + t.h && top + p.h > t.y;
  }

  /*
   * Badge-to-badge connector: a cubic whose tangents follow the dominant axis,
   * so links leave and enter each badge orthogonally instead of as skewed diagonals.
   */
  function connector(a, b, dx, dy) {
    var f = function (n) { return n.toFixed(1); };
    var vertical = Math.abs(dy) > Math.abs(dx);
    var s = vertical ? (dy < 0 ? -1 : 1) : (dx < 0 ? -1 : 1);
    var sx = a.cx, sy = a.cy, ex = b.cx, ey = b.cy, k;
    if (vertical) {
      sy += s * (a.hh + 3); ey -= s * (b.hh + 4);
      k = Math.max(8, Math.abs(ey - sy) * 0.5) * s;
      return 'M' + f(sx) + ' ' + f(sy) + ' C' + f(sx) + ' ' + f(sy + k) + ' ' + f(ex) + ' ' + f(ey - k) + ' ' + f(ex) + ' ' + f(ey);
    }
    sx += s * (a.hw + 3); ex -= s * (b.hw + 4);
    k = Math.max(8, Math.abs(ex - sx) * 0.5) * s;
    return 'M' + f(sx) + ' ' + f(sy) + ' C' + f(sx + k) + ' ' + f(sy) + ' ' + f(ex - k) + ' ' + f(ey) + ' ' + f(ex) + ' ' + f(ey);
  }

  /* Point where the ray from a rect's center toward (tx, ty) leaves the rect. */
  function edgePoint(r, tx, ty) {
    var cx = r.x + r.w / 2;
    var cy = r.y + r.h / 2;
    var dx = tx - cx;
    var dy = ty - cy;
    if (!dx && !dy) return { x: cx, y: cy };
    var sx = dx ? (r.w / 2) / Math.abs(dx) : Infinity;
    var sy = dy ? (r.h / 2) / Math.abs(dy) : Infinity;
    var s = Math.min(sx, sy);
    return { x: cx + dx * s, y: cy + dy * s };
  }

  function arcLabel(x, y, text, anchor, issue) {
    return '<text class="tm-arc-label' + (issue ? ' is-issue' : '') + '" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + anchor + '">' + esc(text) + '</text>';
  }

  function arcSVG(a, f, fr, tr, issue, W) {
    var cls = 'tm-arc tm-arc--' + a.kind + (issue ? ' is-issue' : '');
    var marker = ' marker-end="url(#' + (issue ? 'tm-arrow-issue' : 'tm-arrow') + ')"';
    var d;
    var label;
    if (a.kind === 'loop') {
      var sx = fr.x + fr.w + 2;
      var sy = fr.y + fr.h / 2;
      var ex = tr.x + tr.w + 4;
      var ey = tr.y + tr.h / 2;
      var cx = Math.max(sx, ex) + 24;
      if (isMobile() && W && cx + a.label.length * 7 > W - 8) {
        cx = Math.min(W - 8, Math.max(sx, ex) + 20);
        d = 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' C' + cx.toFixed(1) + ' ' + sy.toFixed(1) + ' ' + cx.toFixed(1) + ' ' + ey.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
        label = arcLabel(Math.min(W - 6, cx), Math.min(sy, ey) - 24, a.label, 'end', issue);
      } else {
        d = 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' C' + cx.toFixed(1) + ' ' + sy.toFixed(1) + ' ' + cx.toFixed(1) + ' ' + ey.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
        label = arcLabel(cx - 2, (sy + ey) / 2 + 4, a.label, 'start', issue);
      }
    } else if (a.kind === 'return' || a.kind === 'leak') {
      var s = edgePoint(fr, tr.x + tr.w / 2, tr.y + tr.h / 2);
      var e = edgePoint(tr, fr.x + fr.w / 2, fr.y + fr.h / 2);
      var dx = e.x - s.x;
      var dy = e.y - s.y;
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;
      var bend = Math.min(48, dist * 0.25);
      var mx = (s.x + e.x) / 2 + (dy / dist) * bend;
      var my = (s.y + e.y) / 2 - (dx / dist) * bend;
      var ux = dx / dist;
      var uy = dy / dist;
      d = 'M' + s.x.toFixed(1) + ' ' + s.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + (e.x - ux * 3).toFixed(1) + ' ' + (e.y - uy * 3).toFixed(1);
      var lx = (s.x + 2 * mx + e.x) / 4;
      var ly = (s.y + 2 * my + e.y) / 4;
      label = arcLabel(lx + 6, ly - 4, a.label, 'start', issue);
    } else if (a.kind === 'pass') {
      var py = fr.y + fr.h - 16;
      d = 'M' + (fr.x + 24).toFixed(1) + ' ' + py.toFixed(1) + ' H' + (fr.x - 20).toFixed(1);
      label = arcLabel(fr.x + 30, py + 4, a.label, 'start', issue);
    } else if (a.kind === 'pad') {
      var pad = parseFloat(window.getComputedStyle(f).scrollPaddingBottom) || 0;
      var y = pad ? fr.y + fr.h - pad : (tr ? tr.y - 6 : fr.y + fr.h - 8);
      if (tr && y > tr.y - 6 && y < tr.y + tr.h) y = tr.y - 6;
      marker = '';
      var right = fr.x + fr.w - 4;
      d = 'M' + (fr.x + 4).toFixed(1) + ' ' + y.toFixed(1) + ' H' + right.toFixed(1) +
        ' V' + (fr.y + fr.h + 4).toFixed(1);
      label = arcLabel(right, fr.y + fr.h + 14, a.label + (pad ? ' ' + pad + 'px' : ''), 'end', issue);
    } else {
      return '';
    }
    return '<g class="tm-arc-g"><path class="' + cls + '" d="' + d + '"' + marker + '/>' + label + '</g>';
  }

  function drawArcs(box, scale, W) {
    var sc = scenario();
    var spec = state.broken ? 'broken' : 'accessible';
    state.arcEls = [];
    el.gArcs.innerHTML = (sc.arcs || []).map(function (a) {
      if (a.spec && a.spec !== spec) return '';
      var f = $(a.from, el.wire);
      var t = a.to ? $(a.to, el.wire) : null;
      if (!shown(f) || inertWithin(f) || (a.to && !shown(t))) return '';
      var svg = arcSVG(a, f, relRect(f, box, scale), t ? relRect(t, box, scale) : null, a.tone === 'issue', W);
      if (!svg) return '';
      state.arcEls.push([f, t]);
      return svg;
    }).join('');
  }

  /* Neutral dotted outlines come from CSS; this layer adds the `No stop` cue. */
  function drawCues(box, scale, W) {
    var on = state.excludedPinned || state.excludedHover;
    if (!on) { el.gCues.innerHTML = ''; return; }
    var placed = [];
    el.gCues.innerHTML = excludedInfo().ok.filter(function (n) { return !inertWithin(n); }).map(function (n) {
      var r = relRect(n, box, scale);
      var x = r.x + r.w + 4;
      var y = r.y + Math.min(r.h, 14) / 2 + 4;
      var anchor = '';
      if (isMobile() && W && x + 46 > W - 4) {
        x = Math.max(48, r.x - 4);
        anchor = ' text-anchor="end"';
      }
      if (placed.some(function (p) { return Math.abs(p.x - x) < 48 && Math.abs(p.y - y) < 12; })) return '';
      placed.push({ x: x, y: y });
      return '<text class="tm-cue" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '"' + anchor + '>No stop</text>';
    }).join('');
  }

  function arcTouches(pair, n) {
    return pair.some(function (e) { return e && (e === n || e.contains(n) || n.contains(e)); });
  }

  function activeKey() {
    return state.hover || state.selected || (live() ? state.liveKey : null);
  }

  function applyActive() {
    var k = activeKey();
    var stop = k ? findStop(k) : null;
    var compKey = stop ? stop.compositeKey : null;
    var idx = stop ? stopIndex(k) : -1;
    var nextKey = idx >= 0 && idx < state.seq.length - 1 ? state.seq[idx + 1].key : null;
    el.svg.classList.toggle('has-active', !!stop);
    renderRailPos(idx);

    $$('.tm-badge-g', el.gBadges).forEach(function (g) {
      var key = g.getAttribute('data-key');
      g.classList.toggle('is-active', !!stop && key === k);
      g.classList.toggle('is-next', !!nextKey && key === nextKey);
    });
    $$('.tm-path', el.gPaths).forEach(function (p) {
      var out = !!stop && p.getAttribute('data-from') === k;
      p.classList.toggle('is-active', out);
      p.classList.toggle('is-incoming', !!stop && p.getAttribute('data-to') === k);
      if (!p.classList.contains('is-issue')) p.setAttribute('marker-end', 'url(#' + (out ? 'tm-arrow' : 'tm-arrow-rest') + ')');
    });
    $$('.tm-frame', el.gFrames).forEach(function (f) { f.classList.toggle('is-active', !!compKey && f.getAttribute('data-key') === compKey); });
    $$('.tm-arc-g', el.gArcs).forEach(function (g, i) {
      g.classList.toggle('is-active', !!stop && !!state.arcEls[i] && arcTouches(state.arcEls[i], stop.el));
    });

    var spot = '';
    if (stop && stop.kind !== 'composite') {
      var r = null;
      for (var i = 0; i < state.rects.length; i++) if (state.rects[i].key === k) r = state.rects[i];
      if (r) {
        var rx = radiusOf(stop.el) + 2;
        var box2 = ' x="' + (r.x - 2) + '" y="' + (r.y - 2) + '" width="' + (r.w + 4) + '" height="' + (r.h + 4) + '" rx="' + rx + '"';
        spot = '<rect class="tm-spot-halo"' + box2 + '/>' +
          '<rect class="tm-spot-rect' + (r.issue ? ' is-issue' : '') + '"' + box2 + '/>';
      }
    }
    el.gSpot.innerHTML = spot;

    $$('.tm-card', el.seq).forEach(function (c) {
      var key = c.getAttribute('data-key');
      c.classList.toggle('is-active', key === k);
      c.classList.toggle('is-selected', key === state.selected);
    });

    if (isMobile()) renderMobileActive();
  }

  function setHover(k) {
    if (state.hover === k) return;
    state.hover = k;
    applyActive();
  }

  function hitTest(clientX, clientY) {
    var box = el.inner.getBoundingClientRect();
    var s = stageScale(box);
    var x = (clientX - box.left) / s;
    var y = (clientY - box.top) / s;
    if (s < 1) {
      /* On scaled touch maps, prioritize tapping near a badge before falling back to control rects. */
      var nearKey = null;
      var nearDist = Infinity;
      var slop = 8 / s;
      state.rects.forEach(function (r) {
        var dx = Math.max(0, Math.abs(x - r.cx) - r.hw);
        var dy = Math.max(0, Math.abs(y - r.cy) - r.hh);
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d <= slop && d < nearDist) { nearDist = d; nearKey = r.key; }
      });
      if (nearKey) return nearKey;
    }
    var best = null;
    var bestArea = Infinity;
    var pad = s < 1 ? 4 / s : 2;
    state.rects.forEach(function (r) {
      if (x >= r.x - pad && x <= r.x + r.w + pad && y >= r.y - pad && y <= r.y + r.h + pad) {
        var area = r.w * r.h;
        if (area < bestArea) { best = r.key; bestArea = area; }
      }
    });
    return best;
  }

  /* ====================================================================== */
  /* Rail                                                                    */
  /* ====================================================================== */

  function keysHTML(keys) {
    return keys.map(function (k) { return '<kbd class="tm-kbd">' + esc(k) + '</kbd>'; }).join('');
  }

  /* Name / description line: quiet mono source tag; rose tag and 4.1.2 only when the measurement fails. */
  function namingLine(part, showText) {
    var tag = '<code class="tm-src' + (part.ok ? '' : ' is-issue') + '">' + esc(part.source) + '</code>';
    var quoted = part.source !== 'none' && !/^missing/.test(part.text);
    var text = showText && part.text ? ' <span class="tm-src-text">' + (quoted ? '“' + esc(part.text) + '”' : esc(part.text)) + '</span>' :
      part.ok && part.source === 'none' ? ' <span class="tm-src-text">optional, not needed here</span>' : '';
    return tag + text + (part.ok ? '' : ' <span class="tm-tag tm-tag--issue">WCAG 4.1.2 [A]</span>');
  }

  /* Announced name first, its source as a quiet tag; the description only appears when present or broken. */
  function nameRow(naming) {
    var nm = naming.name;
    var out = nm.ok ? '“' + esc(nm.text) + '” <code class="tm-src">' + esc(nm.source) + '</code>' : namingLine(nm, true);
    var ds = naming.desc;
    if (!ds.ok) out += '<span class="tm-spec-line">Description: ' + namingLine(ds, true) + '</span>';
    else if (ds.source !== 'none') out += '<span class="tm-spec-line tm-src-text">Hint: “' + esc(ds.text) + '” <code class="tm-src">' + esc(ds.source) + '</code></span>';
    return out;
  }

  var ICON_HELP = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6"/><path d="M6.4 6.3a1.7 1.7 0 0 1 3.2.7c0 1.1-1.6 1.4-1.6 2.4"/><path d="M8 11.5v.01"/></svg>';

  /* Plain-language explanation behind each inspector row's "?" disclosure. */
  var SPEC_HELP = {
    name: 'What a screen reader announces when focus lands here. The tag shows where it comes from: visible text, a label, or aria-label.',
    keys: 'The keys a keyboard user presses on this element.',
    aria: 'The HTML element, ARIA attributes, and focus management contract for engineers.',
    std: 'WCAG is the global accessibility standard. Level A is the minimum, AA is the usual legal target, and AAA is enhanced. W3C APG is the official pattern guide for custom widgets.',
    fix: 'What to change in the code so this stop passes.'
  };

  function drawerHTML(s, id) {
    var d = s.def;
    var naming = s.naming || namingOf(s.el);
    var standards = stdRefs(d.std).map(function (r) {
      var st = std(r);
      return '<li><span class="tm-std-name">' + esc(st.plain || st.name) + '</span> <span class="tm-tag">' + esc(st.label) + ' · ' + esc(st.name) + '</span></li>';
    }).join('');
    var rows = [
      ['Screen reader name', nameRow(naming), 'name'],
      ['Keyboard keys', '<span class="tm-spec-keys">' + rich(d.spec.keys || '') + '</span>', 'keys'],
      d.issue ? ['Fix', rich(d.issue.fix) + ' <span class="tm-tag tm-tag--issue">' + esc(std(d.issue.std).label) + '</span>', 'fix'] :
        [stdRefs(d.std).every(function (r) { return r === 'APG'; }) ? 'APG pattern' : 'WCAG standard', '<ul>' + standards + '</ul>', 'std']
    ];

    var rowHTML = function (r) {
      if (!r[2]) return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd></div>';
      var hid = id + '-help-' + r[2];
      return '<div><dt><span>' + r[0] + '</span><button type="button" class="tm-help" data-action="help" aria-expanded="false" aria-controls="' + hid +
        '" aria-label="Explain ' + r[0] + '">' + ICON_HELP + '</button></dt><dd>' + r[1] +
        '<p class="tm-help-text" id="' + hid + '" hidden>' + esc(SPEC_HELP[r[2]]) + '</p></dd></div>';
    };
    var html = '<div class="tm-drawer" id="' + id + '"' + (state.expanded[s.key] ? '' : ' hidden') + '>' +
      '<dl class="tm-spec">' + rows.map(rowHTML).join('') + '</dl>';

    if (s.compositeKey) {
      var on = rovingOn(s.compositeKey);
      var note = state.broken ? (on ? 'Broken spec keeps this zone roving; its failures are elsewhere.' : 'Broken spec removes roving focus.') :
        on ? 'One Tab stop; Arrow keys move inside.' : 'Every child is its own Tab stop.';
      html += '<div class="tm-drawer-foot"><button type="button" class="tm-switch tm-switch--sm" role="switch" data-action="roving" data-composite="' +
        esc(s.compositeKey) + '" aria-checked="' + on + '"' + (state.broken ? ' aria-disabled="true"' : '') + '>' +
        '<span class="tm-switch-track" aria-hidden="true"><span class="tm-switch-thumb"></span></span>' +
        '<span>Roving tabindex (APG)</span></button>' +
        '<span class="tm-drawer-note">' + note + '</span></div>';
    }
    return html + '</div>';
  }

  /* Group colour follows the pattern name, never a scenario's own labels. */
  function patternGroup(pattern) {
    var p = String(pattern || '').toLowerCase();
    if (p.indexOf('link') >= 0) return 'link';
    if (p.indexOf('menu') >= 0) return 'menu';
    if (/input|select|search|field|checkbox|radio|switch/.test(p)) return 'field';
    if (/toolbar|grid|tab|tree|composite|listbox/.test(p)) return 'widget';
    if (/button|disclosure|drawer|tooltip|dialog/.test(p)) return 'button';
    return 'other';
  }

  var PLAIN_NOTES = [
    [/sr-only \(focus-revealed\)/i, 'Shown only when focused'],
    [/outside role="[^"]+"/i, 'Sits outside the group'],
    [/roving tabindex="0\/-1"/i, 'Arrow keys move inside'],
    [/roving rows/i, 'Arrow keys move between rows'],
    [/native combobox/i, 'Native dropdown'],
    [/stretched ::after click area/i, 'The whole card is clickable'],
    [/sibling of title link/i, 'Sits beside the title'],
    [/column-major DOM order/i, 'Read down the column'],
    [/row-major order/i, 'Read across the row'],
    [/drag alternative/i, 'Keyboard alternative to dragging'],
    [/DOM right after the queue/i, 'Comes right after the queue'],
    [/portaled after the inspector/i, 'Comes after the inspector'],
    [/CSS order: last/i, 'Painted last, earlier in the Tab order'],
    [/last in lane/i, 'Last in the lane'],
    [/before cards/i, 'Before the cards'],
    [/initial focus/i, 'Takes focus when it opens'],
    [/own Tab stop \(roving removed\)/i, 'Its own Tab stop'],
    [/wraps .*button/i, 'Wraps another control'],
    [/end of DOM/i, 'At the end of the page'],
    [/no focus handoff/i, 'Focus does not return'],
    [/without aria-modal/i, 'Does not trap focus'],
    [/row-reverse/i, 'Painted in reverse'],
    [/first in DOM/i, 'First in the Tab order'],
    [/last in DOM/i, 'Last in the Tab order'],
    [/last drawer stop/i, 'Last stop in the drawer'],
    [/destructive/i, 'Destructive action'],
    [/^right$/i, 'On the right'],
    [/^left$/i, 'On the left'],
    [/^last$/i, 'Last stop']
  ];

  function plainDetail(contract) {
    var out = [];
    String(contract || '').split(' · ').forEach(function (raw) {
      var s = raw.trim();
      var hit = false;
      if (!s) return;
      PLAIN_NOTES.forEach(function (pair) {
        if (!hit && pair[0].test(s)) { out.push(pair[1]); hit = true; }
      });
      if (hit) return;
      if (/[\[\]>]|role=|tabindex|::/.test(s) || /^(a|button|input|select|div|span|nav|section|aside|h3|label|li)\b/i.test(s)) return;
      out.push(s.charAt(0).toUpperCase() + s.slice(1));
    });
    return out.join(' · ');
  }

  function cardHTML(s, i) {
    var d = s.def;
    var id = 'tm-drawer-' + s.key;
    var issue = isIssue(s);
    var naming = s.naming || { name: { ok: true }, desc: { ok: true } };
    var namingFail = !naming.name.ok || !naming.desc.ok;
    var label = esc(d.label);
    var detail = plainDetail(d.contract);
    return '<li class="tm-card' + (issue || namingFail ? ' is-issue' : '') + (state.expanded[s.key] ? ' is-open' : '') +
      (state.selected === s.key ? ' is-selected' : '') + '" data-key="' + esc(s.key) + '" data-group="' + patternGroup(d.pattern) + '">' +
      '<div class="tm-card-main">' +
        '<span class="tm-badge' + (i >= 9 ? ' tm-badge--wide' : '') + (issue || namingFail ? ' is-issue' : '') + '" aria-hidden="true">' + (i + 1) + '</span>' +
        '<span class="tm-card-label"><span class="tm-sr">Stop ' + (i + 1) + ': </span>' + label + '</span>' +
        '<span class="tm-card-pattern tm-group tm-group--' + patternGroup(d.pattern) + '">' + esc(d.pattern) + '</span>' +
        '<span class="tm-card-ctrls">' +
          '<button type="button" class="tm-icon-btn tm-chev" data-action="expand" aria-expanded="' + !!state.expanded[s.key] + '" aria-controls="' + id + '" aria-label="Engineering spec: ' + label + '">' + ICON_CHEV + '</button>' +
        '</span>' +
        '<div class="tm-card-row2"><span class="tm-card-keys">' + keysHTML(d.keys) + '</span>' +
          (detail ? '<span class="tm-plain">' + esc(detail) + '</span>' : '') + '</div>' +
      '</div>' + drawerHTML(s, id) + '</li>';
  }

  var SUM_GROUPS = [['link', 'link', 'links'], ['button', 'button', 'buttons'], ['menu', 'menu', 'menus'],
    ['field', 'field', 'fields'], ['widget', 'widget', 'widgets'], ['other', 'other', 'other']];

  /* Measured from the rendered stops, so the counts always agree with the cards and the canvas. */
  function renderRailSum() {
    var counts = {};
    state.seq.forEach(function (s) { var g = patternGroup(s.def.pattern); counts[g] = (counts[g] || 0) + 1; });
    el.sumList.innerHTML = SUM_GROUPS.filter(function (g) { return counts[g[0]]; }).map(function (g) {
      var n = counts[g[0]];
      return '<li><span class="tm-sum-dot tm-group--' + g[0] + '" aria-hidden="true"></span>' +
        '<span class="tm-num">' + n + '</span> <span>' + (n === 1 ? g[1] : g[2]) + '</span></li>';
    }).join('');
    el.railSum.hidden = !state.seq.length;
    renderRailPos(stopIndex(activeKey()));
  }

  /* Opens on hover, focus or click (WCAG 1.4.13: hoverable, persistent); Esc dismisses until the pointer or focus leaves. */
  function setSumOpen(open) {
    el.sumBtn.setAttribute('aria-expanded', String(open));
    el.sumHelp.classList.toggle('is-dismissed', !open);
  }

  function setMobileSeqOpen(open) {
    state.mobileSeqOpen = !!open;
    el.rail.classList.toggle('is-seq-collapsed', !state.mobileSeqOpen);
    el.seqToggle.setAttribute('aria-expanded', String(state.mobileSeqOpen));
  }

  function renderMobileActive() {
    var s = (state.selected && findStop(state.selected)) || state.seq[0] || null;
    if (!s) {
      el.mobileActive.hidden = true;
      el.mobileActive.innerHTML = '';
      state.mobileActiveSig = '';
      return;
    }
    var idx = stopIndex(s.key);
    var sig = state.scenarioId + ':' + state.broken + ':' + overlayOf() + ':' + s.key + ':' + idx + ':' + state.seq.length + ':' +
      (s.compositeKey ? rovingOn(s.compositeKey) : '');
    if (sig === state.mobileActiveSig) return;
    state.mobileActiveSig = sig;
    el.mobileActive.hidden = false;

    var d = s.def;
    var naming = s.naming || namingOf(s.el);
    var issue = isIssue(s);
    var namingFail = !naming.name.ok || !naming.desc.ok;
    var hasFail = issue || namingFail;
    el.mobileActive.classList.toggle('is-issue', hasFail);

    var detail = plainDetail(d.contract);
    var stdTags = stdRefs(d.std).map(function (r) {
      var st = std(r);
      return '<span class="tm-mobile-active-std">' + esc(st.short) + '</span>';
    }).join('');
    if (d.issue) {
      stdTags = '<span class="tm-mobile-active-std is-issue">' + esc(std(d.issue.std).short) + '</span>';
    }
    if (namingFail) {
      stdTags += ' <span class="tm-mobile-active-std is-issue">4.1.2 [A]</span>';
    }

    var standards = stdRefs(d.std).map(function (r) {
      var st = std(r);
      return '<li><span class="tm-std-name">' + esc(st.plain || st.name) + '</span> <span class="tm-tag">' + esc(st.label) + ' · ' + esc(st.name) + '</span></li>';
    }).join('');

    var ariaParts = [];
    if (d.contract) ariaParts.push('<code class="tm-spec-contract">' + esc(d.contract) + '</code>');
    if (d.spec && d.spec.aria) ariaParts.push('<span>' + rich(d.spec.aria) + '</span>');
    if (d.spec && d.spec.focus) ariaParts.push('<span class="tm-spec-note">' + rich(d.spec.focus) + '</span>');

    var rows = [
      ['Screen reader name', nameRow(naming), 'name'],
      ['Keyboard keys', '<span class="tm-spec-keys">' + rich((d.spec && d.spec.keys) || '') + '</span>', 'keys'],
      ['ARIA & DOM spec', ariaParts.join(''), 'aria'],
      [stdRefs(d.std).every(function (r) { return r === 'APG'; }) ? 'APG pattern' : 'WCAG standard', '<ul>' + standards + '</ul>', 'std']
    ];

    var rowHTML = function (r) {
      var hid = 'tm-mact-help-' + r[2];
      return '<div><dt><span>' + r[0] + '</span><button type="button" class="tm-help" data-action="help" aria-expanded="false" aria-controls="' + hid +
        '" aria-label="Explain ' + r[0] + '">' + ICON_HELP + '</button></dt><dd>' + r[1] +
        '<p class="tm-help-text" id="' + hid + '" hidden>' + esc(SPEC_HELP[r[2]]) + '</p></dd></div>';
    };

    var issueHTML = '';
    if (d.issue) {
      issueHTML = '<div class="tm-mobile-active-issue">' +
        '<p class="tm-mobile-active-issue-head"><span>Broken mistake</span> <span class="tm-tag tm-tag--issue">' + esc(std(d.issue.std).label) + '</span></p>' +
        (d.issue.why ? '<p>' + rich(d.issue.why.charAt(0).toUpperCase() + d.issue.why.slice(1)) + '</p>' : '') +
        '<p><strong>Fix:</strong> ' + rich(d.issue.fix) + '</p>' +
      '</div>';
    }

    var compHTML = '';
    if (s.compositeKey) {
      var on = rovingOn(s.compositeKey);
      var note = state.broken ? (on ? 'Broken spec keeps this zone roving; its failures are elsewhere.' : 'Broken spec removes roving focus.') :
        on ? 'One Tab stop; Arrow keys move inside.' : 'Every child is its own Tab stop.';
      compHTML = '<div class="tm-drawer-foot"><button type="button" class="tm-switch tm-switch--sm" role="switch" data-action="roving" data-composite="' +
        esc(s.compositeKey) + '" aria-checked="' + on + '"' + (state.broken ? ' aria-disabled="true"' : '') + '>' +
        '<span class="tm-switch-track" aria-hidden="true"><span class="tm-switch-thumb"></span></span>' +
        '<span>Roving tabindex (APG)</span></button>' +
        '<span class="tm-drawer-note">' + note + '</span></div>';
    }

    el.mobileActive.innerHTML =
      '<div class="tm-mobile-active-head">' +
        '<span class="tm-badge' + (idx >= 9 ? ' tm-badge--wide' : '') + (hasFail ? ' is-issue' : '') + '" aria-hidden="true">' + (idx + 1) + '</span>' +
        '<h3 class="tm-mobile-active-title"><span class="tm-sr">Stop ' + (idx + 1) + ': </span>' + esc(d.label) + '</h3>' +
        '<span class="tm-card-pattern tm-group tm-group--' + patternGroup(d.pattern) + '">' + esc(d.pattern) + '</span>' +
      '</div>' +
      '<div class="tm-mobile-active-meta">' +
        '<span class="tm-card-keys">' + keysHTML(d.keys) + '</span>' +
        stdTags +
        (detail ? '<span class="tm-plain">' + esc(detail) + '</span>' : '') +
      '</div>' +
      issueHTML +
      '<dl class="tm-spec">' + rows.map(rowHTML).join('') + '</dl>' +
      compHTML;
  }

  function renderRailPos(idx) {
    var pos = el.railPos;
    var n = state.seq.length;
    pos.textContent = idx >= 0 ? 'Stop ' + (idx + 1) + ' of ' + n : plural(n, 'Tab stop', 'Tab stops');
    pos.classList.toggle('is-active', idx >= 0);
    if (el.mobilePos) {
      var mIdx = idx >= 0 ? idx : (state.selected ? stopIndex(state.selected) : (n ? 0 : -1));
      el.mobilePos.textContent = mIdx >= 0 ? 'Stop ' + (mIdx + 1) + ' / ' + n : '0 / 0';
    }
  }

  function renderRail() {
    renderRailSum();
    var active = document.activeElement;
    var restore = null;
    if (active && el.seq.contains(active)) {
      var card = active.closest('.tm-card');
      restore = { key: card && card.getAttribute('data-key'), action: active.getAttribute('data-action') };
    }
    el.seq.innerHTML = state.seq.map(function (s, i) { return cardHTML(s, i); }).join('');
    if (restore && restore.key) {
      var target = el.seq.querySelector('.tm-card[data-key="' + cssEsc(restore.key) + '"] [data-action="' + restore.action + '"]');
      if (target) target.focus({ preventScroll: false });
    }
    var mismatch = isMismatch();
    el.guard.hidden = !mismatch;
    el.guard.textContent = mismatch ? 'DOM order mismatch — reorder source HTML; never use positive tabindex (1+) · WCAG 2.4.3 [A].' : '';
    applyActive();
  }

  function cssEsc(s) {
    return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&');
  }

  function toggleRoving(ck, fromMobile) {
    if (state.broken) return;
    var k = rovingKey(ck);
    if (state.roving[k] === false) delete state.roving[k]; else state.roving[k] = false;
    var on = rovingOn(ck);
    var label = (scenario().stops[ck] || {}).label || ck;
    var targetKey = on ? ck : state.memory[k];
    state.expanded[targetKey] = true;
    if (fromMobile) state.selected = targetKey;
    refresh();
    var sw = fromMobile
      ? el.mobileActive.querySelector('[data-action="roving"][data-composite="' + cssEsc(ck) + '"]')
      : (el.seq.querySelector('.tm-card[data-key="' + cssEsc(targetKey) + '"] [data-action="roving"]') ||
         el.seq.querySelector('[data-action="roving"][data-composite="' + cssEsc(ck) + '"]'));
    if (sw) sw.focus();
    announce('Roving tabindex ' + (on ? 'on' : 'off') + ' for ' + label + '. ' + plural(state.seq.length, 'Tab stop', 'Tab stops') + '.');
  }

  function toggleExpand(key) {
    state.expanded[key] = !state.expanded[key];
    var card = el.seq.querySelector('.tm-card[data-key="' + cssEsc(key) + '"]');
    if (!card) return;
    var btn = card.querySelector('[data-action="expand"]');
    var drawer = card.querySelector('.tm-drawer');
    btn.setAttribute('aria-expanded', String(!!state.expanded[key]));
    drawer.hidden = !state.expanded[key];
    card.classList.toggle('is-open', !!state.expanded[key]);
  }

  /* ====================================================================== */
  /* Compliance evaluator                                                    */
  /* ====================================================================== */

  function evaluate() {
    var sc = scenario();
    var n = state.seq.length;
    var base = baseline(sc);
    var zones = state.seq.filter(function (s) { return s.kind === 'composite'; }).length;
    var extra = n - base.count;
    if (state.broken) {
      var codes = sc.broken.failing.map(function (c) { return std(c).short; });
      return {
        tone: 'fail', extra: extra, zones: zones, n: n,
        text: 'Fails WCAG 2.2 A / AA · Broken',
        tags: codes,
        codes: codes,
        caption: sc.broken.caption || 'Static elements are tabbable, roving focus is removed, or DOM order is scrambled.'
      };
    }
    var od = overlayDef(sc, overlayOf(sc));
    var caption = od && od.caption ? od.caption : '';
    if (isMismatch()) {
      return { tone: 'warn', extra: extra, zones: zones, n: n, text: 'At risk: WCAG 2.4.3 [A] Focus Order (reorder source DOM)', tags: ['2.4.3 [A]'], codes: [], caption: caption };
    }
    if (extra > 0) {
      return { tone: 'warn', extra: extra, zones: zones, n: n, text: 'Meets WCAG 2.2 A / AA · APG usability degraded (+' + extra + ' Tab stops)', tags: ['A', 'AA', 'APG', '+' + extra + ' stops'], codes: [], caption: caption };
    }
    return { tone: 'ok', extra: extra, zones: zones, n: n, text: 'Meets WCAG 2.2 A / AA · 2.4.13 (AAA) focus · W3C APG', tags: ['A', 'AA', '2.4.13 [AAA]', 'APG'], codes: [], caption: caption };
  }

  function metricsText(ev) {
    var sc = scenario();
    if (state.broken) {
      var delta = ev.extra > 0 ? ' (+' + ev.extra + ' extra)' : ev.extra < 0 ? ' (' + signed(ev.extra) + ' vs Accessible)' : '';
      return plural(ev.n, 'Tab stop', 'Tab stops') + delta + ' · ' + plural(sc.broken.issues.length, 'a11y issue', 'a11y issues');
    }
    return plural(ev.n, 'Tab stop', 'Tab stops') + (ev.extra > 0 ? ' (+' + ev.extra + ')' : '') + ' · ' + plural(ev.zones, 'Composite zone', 'Composite zones');
  }

  function renderCompliance() {
    var ev = evaluate();
    var showTags = ev.tone === 'warn';
    renderMistakesNote();
    el.status.className = 'tm-status tm-status--' + ev.tone + (showTags ? '' : ' is-plain');
    el.status.innerHTML =
      (showTags ? '<span class="tm-dot tm-dot--' + ev.tone + '" aria-hidden="true"></span>' +
        ev.tags.map(function (t) { return '<span class="tm-tag" aria-hidden="true">' + esc(t) + '</span>'; }).join('') : '') +
      '<span class="tm-sr">' + esc(ev.text + (ev.codes.length ? ' · ' + ev.codes.join(' · ') : '')) + '</span>';
    var caption = state.broken ? '' : ev.caption;
    el.caption.hidden = !caption;
    el.caption.innerHTML = caption ? rich(caption) : '';
  }

  /* Shown only while mistakes are on; it sits above the switch so it grows upward and the switch never moves. */
  function renderMistakesNote() {
    var sc = scenario();
    var od = overlayOf(sc);
    var base = measure(sc, false, od).count;
    var worst = measure(sc, true, od).count;
    var lead = !state.broken ? 'Skip the accessible markup and this screen fails:' :
      (worst > base ? worst + ' Tab presses instead of ' + base + ', and vague or missing names.' :
        'Scrambled focus and vague or missing names.') + ' Fails WCAG 2.2 A / AA:';
    var rules = sc.broken.failing.map(function (c) {
      var st = std(c);
      return '<li><span class="tm-tag">' + esc(st.short) + '</span> ' + esc(st.plain || st.name) + '</li>';
    }).join('');
    el.mistakesNote.hidden = !state.broken;
    el.mistakesNote.innerHTML = '<p>' + esc(lead) + '</p><ul>' + rules + '</ul>';
  }

  function excludedInfo() {
    var all = $$('[data-tm-excluded]', el.wire).filter(function (n) { return !isHidden(n); });
    var tabbable = focusables(el.wire);
    var bad = all.filter(function (n) { return tabbable.indexOf(n) >= 0; });
    var pointer = $$('[data-tm-pointer-only]', el.wire).filter(function (n) { return !isHidden(n); });
    return { all: all, bad: bad, ok: all.filter(function (n) { return bad.indexOf(n) < 0; }), pointer: pointer };
  }

  function renderExcluded() {
    var info = excludedInfo();
    el.excludedText.innerHTML = 'Highlight non-tabbable items' +
      (info.bad.length ? ' <span class="tm-excluded-bad">' + info.bad.length + ' tabbable</span>' : '') +
      (info.pointer.length ? ' <span class="tm-excluded-bad">' + info.pointer.length + ' pointer-only</span>' : '');
    el.excluded.setAttribute('aria-label', 'Highlight non-tabbable items: ' +
      plural(info.ok.length, 'static element', 'static elements') +
      (info.bad.length ? ', ' + info.bad.length + ' wrongly tabbable' : '') +
      (info.pointer.length ? ', ' + plural(info.pointer.length, 'pointer-only control', 'pointer-only controls') : ''));
    el.excluded.setAttribute('aria-checked', String(state.excludedPinned));
  }

  /* ====================================================================== */
  /* Live keyboard simulator                                                 */
  /* ====================================================================== */

  var KEY_LABEL = {
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ' ': 'Space', Escape: 'Esc', Enter: 'Enter',
    Tab: 'Tab', Home: 'Home', End: 'End'
  };

  function keyName(e) {
    return (KEY_LABEL[e.key] || (e.key.length === 1 ? e.key.toUpperCase() : e.key));
  }

  function keyParts(e) {
    var parts = [];
    if (e.ctrlKey) parts.push('Ctrl');
    if (e.metaKey) parts.push('Cmd');
    if (e.altKey) parts.push('Alt');
    if (e.shiftKey && e.key !== 'Shift') parts.push('Shift');
    if (['Control', 'Meta', 'Alt', 'Shift'].indexOf(e.key) < 0) parts.push(keyName(e));
    return parts;
  }

  function hud(parts, focusText, why) {
    if (!el.hudKey) return;
    if (parts) el.hudKey.innerHTML = parts.map(function (p) { return '<kbd class="tm-kbd">' + esc(p) + '</kbd>'; }).join('');
    if (focusText != null && el.hudFocus) el.hudFocus.textContent = focusText;
    if (why != null && el.hudWhy) el.hudWhy.textContent = why;
  }

  function hudIdle() {
    hud(['—'], 'None', '');
  }

  function describe(n) {
    if (!n) return 'None';
    return nameOf(n) + ' · ' + roleOf(n);
  }

  function enterLive() {
    if (live()) return;
    state.mode = 'live';
    state.overlay = false;
    state.liveKey = null;
    state.hover = null;
    state.selected = null;
    state.escArmed = false;
    syncControls();
    refresh({ rerender: true });
    announce('Test live started. Focus is in the wireframe. Tab moves between stops; Escape closes an overlay, then exits.');
    if (focusInitialOverlay(['—'], 'Test live · ')) return;
    if (!state.seq.length) {
      el.stage.focus({ preventScroll: true });
      hud(['—'], 'Wireframe stage', 'Test live · this view has no Tab stops. Press Esc to exit.');
      return;
    }
    focusStop(0, false, ['—']);
    hud(null, null, 'Test live · focus moved to Stop 1 of ' + state.seq.length + '. Tab continues; Esc closes a menu or overlay first, then exits Test live.');
  }

  /* Exit never strands focus: it returns to the Mode control when asked, or when focus sat inside the wireframe. */
  function exitLive(returnFocus) {
    if (!live()) return;
    var a = document.activeElement;
    var stranded = !a || a === document.body || (el.stage.contains(a) && !a.closest('[data-tm-live-safe]'));
    state.mode = 'annotate';
    state.overlay = true;
    state.liveKey = null;
    state.lastLiveEl = null;
    state.escArmed = false;
    syncControls();
    refresh({ rerender: true });
    hudIdle();
    if (returnFocus || stranded) el.overlay.focus();
    announce('Exited Test live. Annotate mode, Focus Overlay restored.');
  }

  /* Menus ---------------------------------------------------------------- */

  function openMenuEl() { return $('[role="menu"]:not([hidden])', el.wire); }

  function menuTrigger(menu) { return el.wire.querySelector('[aria-controls="' + menu.id + '"]'); }

  function openMenu(btn, focusFirst) {
    closeMenus();
    var m = document.getElementById(btn.getAttribute('aria-controls'));
    if (!m) return;
    m.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    if (focusFirst) {
      var first = m.querySelector('[role="menuitem"]');
      if (first) first.focus();
    }
  }

  function closeMenu(menu, returnFocus) {
    menu.hidden = true;
    var t = menuTrigger(menu);
    if (t) {
      t.setAttribute('aria-expanded', 'false');
      if (returnFocus) t.focus();
    }
    return t;
  }

  function closeMenus() {
    $$('[role="menu"]:not([hidden])', el.wire).forEach(function (m) { closeMenu(m, false); });
  }

  /* Overlays (drawer / dialog) ------------------------------------------- */

  function isModal(ov) { return ov.getAttribute('aria-modal') === 'true' || /dialog/.test(ov.getAttribute('role') || ''); }

  function openOverlays() {
    return $$('[data-tm-overlay]', el.wire).filter(function (o) { return !o.hidden; }).sort(function (a, b) {
      return (isModal(b) ? 1 : 0) - (isModal(a) ? 1 : 0);
    });
  }

  function overlayName(ov) {
    var role = ov.getAttribute('role') || roleOf(ov);
    var label = ov.getAttribute('aria-label');
    var by = ov.getAttribute('aria-labelledby');
    if (!label && by && document.getElementById(by)) label = document.getElementById(by).textContent.trim();
    return 'role="' + role + '"' + (label ? ' “' + label + '”' : '');
  }

  function overlayTrigger(ov) {
    return el.wire.querySelector('[data-tm-opens="' + ov.getAttribute('data-tm-overlay') + '"]');
  }

  function syncOverlayState() {
    var sc = scenario();
    if (!sc.overlayStates) return;
    var open = openOverlays();
    var id = 'base';
    if (open.length) id = isModal(open[0]) ? 'modal' : open[0].getAttribute('data-tm-overlay');
    if (overlayDef(sc, id)) state.overlayState[sc.id] = id;
    syncOverlayPill();
  }

  function setOverlayParts(ov, open) {
    var bg = $('[data-tm-background]', el.wire);
    if (ov.getAttribute('aria-modal') === 'true' && bg) {
      bg.inert = open;
      if (open) bg.setAttribute('inert', ''); else bg.removeAttribute('inert');
    }
    if (isModal(ov)) $$('[data-tm-scrim]', el.wire).forEach(function (s) { s.hidden = !open; });
    var trig = overlayTrigger(ov);
    if (trig && trig.hasAttribute('aria-expanded')) trig.setAttribute('aria-expanded', String(open));
  }

  function initialMessage(ov, init) {
    var name = '“' + nameOf(init) + '”';
    if (!isModal(ov)) {
      return 'Opened the non-modal ' + overlayName(ov) + ' · focus moved to ' + name + ' (WCAG 2.4.3 [A]). No trap: Tab continues and exits back into the page (WCAG 2.1.2 [A]).';
    }
    if (init.hasAttribute('data-tm-destructive')) {
      return 'Opened ' + overlayName(ov) + ' · focus landed on the destructive ' + name + ' (WCAG 2.4.3 [A]), and the background is still reachable: no aria-modal, no inert.';
    }
    return 'Opened ' + overlayName(ov) + ' (aria-modal) · background is inert · focus on ' + name + ', the least destructive action (W3C APG).';
  }

  function focusInitialOverlay(parts, prefix) {
    var ov = openOverlays()[0];
    if (!ov) return false;
    var init = $('[data-tm-initial]', ov);
    if (!init) return false;
    init.focus();
    state.lastLiveEl = init;
    var i = stopFor(init);
    state.liveKey = i >= 0 ? state.seq[i].key : null;
    applyActive();
    hud(parts, describe(init), (prefix || '') + initialMessage(ov, init) + ' Esc closes it; the next Esc exits Test live.');
    return true;
  }

  function openOverlay(name, trigger, parts) {
    var ov = el.wire.querySelector('[data-tm-overlay="' + name + '"]');
    if (!ov) return;
    if (!ov.hidden) {
      if (!focusInitialOverlay(parts)) hud(parts, describe(trigger), overlayName(ov) + ' is already open.');
      return;
    }
    ov.hidden = false;
    setOverlayParts(ov, true);
    syncOverlayState();
    refresh();
    if (focusInitialOverlay(parts)) return;
    trigger.focus();
    hud(parts, describe(trigger), 'Opened ' + overlayName(ov) + ' at the end of the DOM · focus stayed on “' + nameOf(trigger) + '” — no focus handoff (WCAG 2.4.3 [A]).');
  }

  function closeOverlay(ov, parts, how) {
    if (!ov || ov.hidden) return;
    ov.hidden = true;
    setOverlayParts(ov, false);
    syncOverlayState();
    refresh();
    var trig = overlayTrigger(ov);
    var lead = how === 'esc' ? 'Esc ↩ · closed ' : how === 'confirm' ? 'Confirmed (simulated) · closed ' : 'Closed ';
    var tail = how === 'esc' ? ' Press Esc again to exit Test live.' : '';
    if (ov.hasAttribute('data-tm-return') && trig) {
      trig.focus();
      state.lastLiveEl = trig;
      hud(parts, describe(trig), lead + overlayName(ov) + ' and returned focus to “' + nameOf(trig) + '” (WCAG 2.1.2 [A] · 2.4.3 [A]).' + tail);
      return;
    }
    el.stage.focus({ preventScroll: true });
    state.lastLiveEl = trig || null;
    state.liveKey = null;
    applyActive();
    hud(parts, 'Wireframe stage', lead + overlayName(ov) + ' · focus was not returned and dropped to <body> (WCAG 2.4.3 [A]).' + tail);
  }

  /* Stepping -------------------------------------------------------------- */

  function stopFor(n) {
    for (var i = 0; i < state.seq.length; i++) {
      var s = state.seq[i];
      if (s.el === n || (s.kind === 'composite' && s.el.contains(n))) return i;
    }
    return -1;
  }

  function step(dir, from, keyLabel) {
    var seq = state.seq;
    if (!seq.length) return;
    var a = from || document.activeElement;
    var parts = keyLabel || (dir > 0 ? ['Tab'] : ['Shift', 'Tab']);
    var trap = a && a.closest && el.wire.contains(a) ? a.closest('[data-tm-trap]') : null;
    if (trap && !trap.hidden) {
      var idx = [];
      seq.forEach(function (s, k) { if (trap.contains(s.el)) idx.push(k); });
      if (idx.length) {
        var p = idx.indexOf(stopFor(a));
        var q = p < 0 ? (dir > 0 ? 0 : idx.length - 1) : p + dir;
        var trapWrap = false;
        if (q >= idx.length) { q = 0; trapWrap = true; }
        if (q < 0) { q = idx.length - 1; trapWrap = true; }
        focusStop(idx[q], false, parts, { trap: trapWrap ? trap : null, from: a });
        return;
      }
    }
    var i = a ? stopFor(a) : -1;
    var j;
    var wrapped = false;
    if (i >= 0) {
      j = i + dir;
    } else if (!a || !el.wire.contains(a)) {
      j = dir > 0 ? 0 : seq.length - 1;
    } else {
      j = -1;
      if (dir > 0) {
        for (var k = 0; k < seq.length; k++) {
          if (a.compareDocumentPosition(seq[k].el) & Node.DOCUMENT_POSITION_FOLLOWING) { j = k; break; }
        }
        if (j < 0) j = seq.length;
      } else {
        for (var m = seq.length - 1; m >= 0; m--) {
          var pos = a.compareDocumentPosition(seq[m].el);
          if ((pos & Node.DOCUMENT_POSITION_PRECEDING) && !(pos & Node.DOCUMENT_POSITION_CONTAINS)) { j = m; break; }
        }
      }
    }
    if (j >= seq.length) { j = 0; wrapped = true; }
    if (j < 0) { j = seq.length - 1; wrapped = true; }
    focusStop(j, wrapped, parts, { from: a });
  }

  /* Reports how much of a focused element a floating bar covers (WCAG 2.4.11 / 2.4.12). */
  function obscuredNote(n) {
    if (!n.closest('[data-tm-scroll]') || n.closest('[data-tm-overlay]')) return '';
    var bars = $$('[data-tm-sticky]', el.wire).filter(function (s) { return shown(s) && !s.contains(n); });
    if (!bars.length) return '';
    var r = n.getBoundingClientRect();
    var area = r.width * r.height;
    if (!area) return '';
    var worst = 0;
    var who = bars[0];
    bars.forEach(function (s) {
      var q = s.getBoundingClientRect();
      var ix = Math.max(0, Math.min(r.right, q.right) - Math.max(r.left, q.left));
      var iy = Math.max(0, Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top));
      var f = (ix * iy) / area;
      if (f > worst) { worst = f; who = s; }
    });
    var bar = who.getAttribute('data-tm-sticky');
    if (worst <= 0.01) return ' Fully clear of the ' + bar + ' (WCAG 2.4.11 [AA] · 2.4.12 [AAA]).';
    if (worst >= 0.99) return ' Fully hidden behind the ' + bar + ' — fails WCAG 2.4.11 [AA] Focus Not Obscured (Minimum).';
    return ' ' + Math.round(worst * 100) + '% covered by the ' + bar + ' — meets WCAG 2.4.11 [AA] but fails 2.4.12 [AAA].';
  }

  function ensureVisible(n) {
    if (!n.closest('[data-tm-scroll]') || n.closest('[data-tm-overlay]')) return;
    n.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
  }

  function focusStop(j, wrapped, parts, info) {
    info = info || {};
    var s = state.seq[j];
    var target = s.kind === 'composite' ? (s.el.querySelector('[data-tm-item][tabindex="0"]') || s.el) : s.el;
    target.focus();
    ensureVisible(target);
    state.liveKey = s.key;
    state.lastLiveEl = target;
    applyActive();
    var n = state.seq.length;
    var from = info.from;
    var dialog = from && from.closest ? from.closest('[data-tm-overlay]') : null;
    var why;
    if (info.trap) {
      why = isModal(info.trap) ?
        'Tab wrapped inside the ' + overlayName(info.trap) + ' — focus trap with an Esc exit (W3C APG · WCAG 2.4.3 [A]).' :
        'Tab wrapped inside the non-modal ' + overlayName(info.trap) + ' — keyboard trap (WCAG 2.1.2 [A]). Esc is ignored here.';
    } else if (dialog && isModal(dialog) && !dialog.hidden && !dialog.contains(target)) {
      why = 'Tab leaked out of the ' + overlayName(dialog) + ' onto “' + nameOf(target) + '” — the background is not inert (broken modal containment · WCAG 2.4.3 [A]).';
    } else if (wrapped) {
      why = 'End of page stops — wrapped to Stop ' + (j + 1) + '. Press Esc to exit Test live.';
    } else if (s.kind === 'composite') {
      why = 'Stop ' + (j + 1) + ' of ' + n + ' · entered ' + s.def.label + ' (one Tab stop) on the remembered item via roving tabindex="0".';
    } else {
      why = 'Stop ' + (j + 1) + ' of ' + n + ' · next page-level stop in ' + (isMismatch() ? 'authored' : 'DOM source') + ' order.';
    }
    if (tabIndexOf(target) > 0) why += ' tabindex="' + tabIndexOf(target) + '" pulls this ahead of DOM order (WCAG 2.4.3 [A]).';
    if (s.def.issue) {
      why += ' Issue: ' + std(s.def.issue.std).label + ' — ' + (s.def.issue.why || s.def.pattern.toLowerCase() + ' should not be a Tab stop.');
    }
    why += obscuredNote(target);
    hud(parts, describe(target), why);
  }

  /* Composites ------------------------------------------------------------ */

  function setRovingFocus(comp, item, parts, why) {
    var ck = comp.getAttribute('data-tm-stop');
    $$('[data-tm-item]', comp).forEach(function (it) { it.setAttribute('tabindex', it === item ? '0' : '-1'); });
    state.memory[rovingKey(ck)] = item.getAttribute('data-tm-item');
    item.focus();
    ensureVisible(item);
    state.lastLiveEl = item;
    hud(parts, describe(item), why + obscuredNote(item));
  }

  function gridCells(comp) {
    return $$('[role="row"]', comp).map(function (r) { return $$('[role="gridcell"], [role="columnheader"]', r); });
  }

  function cellTarget(cell) {
    return cell.hasAttribute('data-tm-item') ? cell : cell.querySelector('[data-tm-item]');
  }

  function syncRowSelected(box) {
    if (!box) return;
    var row = box.closest('[role="row"]');
    if (row) row.setAttribute('aria-selected', String(box.checked));
  }

  function selectionCount() {
    var grid = $('[aria-multiselectable="true"]', el.wire);
    return grid ? $$('input[type="checkbox"]:checked', grid).length : 0;
  }

  function updateSelCount() {
    var c = selectionCount();
    $$('[data-tm-selcount]', el.wire).forEach(function (n) { n.textContent = c + ' selected'; });
  }

  function toggleRow(row, parts) {
    var box = row.querySelector('input[type="checkbox"]');
    if (!box) return;
    box.checked = !box.checked;
    syncRowSelected(box);
    updateSelCount();
    hud(parts, describe(document.activeElement), 'Space · ' + nameOf(row) + ' ' + (box.checked ? 'selected' : 'deselected') +
      ' (aria-selected="' + box.checked + '") · ' + selectionCount() + ' selected. Focus stays on the row (WCAG 3.2.1 [A]).');
  }

  function loadRow(row, parts, keyText) {
    $$('[data-tm-loads]', el.wire).forEach(function (r) { r.removeAttribute('aria-current'); });
    row.setAttribute('aria-current', 'true');
    var key = row.getAttribute('data-tm-loads');
    var title = row.getAttribute('data-tm-title-value') || '';
    $$('[data-tm-detail-key]', el.wire).forEach(function (n) { n.textContent = key; });
    $$('[data-tm-detail-head]', el.wire).forEach(function (n) { n.textContent = title; });
    $$('[data-tm-detail-field]', el.wire).forEach(function (n) { n.value = title; });
    $$('[data-tm-status]', el.wire).forEach(function (n) { n.textContent = 'Showing ' + key + ' in the inspector.'; });
    hud(parts, describe(document.activeElement), keyText + ' · loaded ' + key + ' into the Item inspector and updated the polite status message (role="status"). Focus stays in the queue (WCAG 3.2.1 [A]).');
  }

  function activateTab(tab) {
    var list = tab.closest('[role="tablist"]');
    $$('[role="tab"]', list).forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    refresh();
  }

  function checkRadio(radio) {
    $$('[role="radio"]', radio.closest('[role="radiogroup"]')).forEach(function (r) { r.setAttribute('aria-checked', String(r === radio)); });
  }

  function treeParent(item) {
    var g = item.parentElement && item.parentElement.closest('[role="group"]');
    return g ? g.closest('[role="treeitem"]') : null;
  }

  function setExpanded(item, open) {
    item.setAttribute('aria-expanded', String(open));
    var g = item.querySelector('[role="group"]');
    if (g) g.hidden = !open;
    refresh();
  }

  function selectTreeItem(item) {
    $$('[role="treeitem"][aria-selected]', item.closest('[role="tree"]')).forEach(function (t) { t.removeAttribute('aria-selected'); });
    item.setAttribute('aria-selected', 'true');
  }

  function handleTree(e, comp, a, parts) {
    var item = a.closest('[role="treeitem"]');
    if (!item) return false;
    var visible = $$('[role="treeitem"]', comp).filter(function (t) { return !isHidden(t); });
    var i = visible.indexOf(item);
    var expandable = item.hasAttribute('aria-expanded');
    var open = item.getAttribute('aria-expanded') === 'true';
    e.preventDefault();
    if (e.key === 'Enter') {
      if (expandable) {
        setExpanded(item, !open);
        hud(parts, describe(item), 'Enter · ' + (open ? 'collapsed' : 'expanded') + ' ' + nameOf(item) + ' (aria-expanded="' + !open + '").');
      } else {
        selectTreeItem(item);
        hud(parts, describe(item), 'Enter · selected ' + nameOf(item) + ' (aria-selected="true"). Focus stays in the tree.');
      }
      return true;
    }
    var target = null;
    var why = '';
    if (e.key === 'ArrowDown') target = visible[i + 1];
    else if (e.key === 'ArrowUp') target = visible[i - 1];
    else if (e.key === 'Home') target = visible[0];
    else if (e.key === 'End') target = visible[visible.length - 1];
    else if (e.key === 'ArrowRight') {
      if (expandable && !open) {
        setExpanded(item, true);
        hud(parts, describe(item), '→ · expanded ' + nameOf(item) + ' (aria-expanded="true"); focus stays. Press → again to enter its first child.');
        return true;
      }
      if (expandable && open) { target = item.querySelector('[role="group"] > [role="treeitem"]'); why = 'moved to the first child'; }
    } else if (e.key === 'ArrowLeft') {
      if (expandable && open) {
        setExpanded(item, false);
        hud(parts, describe(item), '← · collapsed ' + nameOf(item) + ' (aria-expanded="false"); focus stays.');
        return true;
      }
      target = treeParent(item);
      why = 'moved to the parent node';
    }
    if (!target) {
      hud(parts, describe(item), keyName(e) + ' · ' + (e.key === 'ArrowRight' ? 'leaf node — nothing to expand.' : e.key === 'ArrowLeft' ? 'top-level node — no parent.' : 'tree edge — focus stays (trees do not wrap).'));
      return true;
    }
    setRovingFocus(comp, target, parts, keyName(e) + ' · ' + (why || 'moved to the next visible node') + ': ' + nameOf(target) + ' via roving tabindex="0".');
    return true;
  }

  function handleComposite(e, comp) {
    var kind = comp.getAttribute('data-tm-composite');
    var ck = comp.getAttribute('data-tm-stop');
    var rowGrid = kind === 'grid' && comp.getAttribute('data-tm-focus') === 'row';
    var a = document.activeElement;
    var parts = keyParts(e);
    var arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
    var isArrow = arrows.indexOf(e.key) >= 0;

    /* Activation keys work whether or not roving tabindex is on. */
    if (rowGrid && a.getAttribute('role') === 'row' && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      if (e.key === ' ') toggleRow(a, parts); else loadRow(a, parts, 'Enter');
      return true;
    }
    if (kind === 'radiogroup' && a.getAttribute('role') === 'radio' && e.key === ' ') {
      e.preventDefault();
      checkRadio(a);
      hud(parts, describe(a), 'Space · checked ' + nameOf(a) + ' (aria-checked="true").');
      return true;
    }
    if (kind === 'tree' && e.key === 'Enter') return handleTree(e, comp, a, parts);

    var shiftSpace = kind === 'grid' && !rowGrid && e.key === ' ' && e.shiftKey;
    if (!isArrow && !shiftSpace) return false;

    if (!rovingOn(ck)) {
      if (!isArrow) return false;
      e.preventDefault();
      hud(parts, describe(a), keyName(e) + ' · ignored — roving tabindex removed, so Arrow keys do nothing here; every control is its own Tab stop (APG degraded).');
      return true;
    }

    var items = $$('[data-tm-item]', comp);

    if (kind === 'toolbar') {
      var idx = items.indexOf(a);
      if (idx < 0) return false;
      if (e.key === 'ArrowDown' && a.getAttribute('aria-haspopup') === 'menu') {
        e.preventDefault();
        openMenu(a, true);
        hud(parts, describe(document.activeElement), '↓ · opened the ' + nameOf(a) + ' menu and focused its first item.');
        return true;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') return false;
      e.preventDefault();
      var next = e.key === 'ArrowRight' ? (idx + 1) % items.length :
        e.key === 'ArrowLeft' ? (idx - 1 + items.length) % items.length :
        e.key === 'Home' ? 0 : items.length - 1;
      var wrapped = (e.key === 'ArrowRight' && next === 0) || (e.key === 'ArrowLeft' && next === items.length - 1);
      setRovingFocus(comp, items[next], parts, keyName(e) + ' · moved to ' + nameOf(items[next]) + (wrapped ? ' (wrapped)' : '') + ' via roving tabindex="0".');
      return true;
    }

    if (kind === 'tabs') {
      var t = items.indexOf(a);
      if (t < 0 || e.key === 'ArrowUp' || e.key === 'ArrowDown') return false;
      e.preventDefault();
      var nt = e.key === 'ArrowRight' ? (t + 1) % items.length :
        e.key === 'ArrowLeft' ? (t - 1 + items.length) % items.length :
        e.key === 'Home' ? 0 : items.length - 1;
      var tw = (e.key === 'ArrowRight' && nt === 0) || (e.key === 'ArrowLeft' && nt === items.length - 1);
      setRovingFocus(comp, items[nt], parts, '');
      activateTab(items[nt]);
      items[nt].focus();
      hud(parts, describe(items[nt]), keyName(e) + ' · moved to and activated ' + nameOf(items[nt]) + (tw ? ' (wrapped)' : '') +
        ' · aria-selected="true", its tabpanel is shown. Next Tab enters the panel.');
      return true;
    }

    if (kind === 'radiogroup') {
      var ri = items.indexOf(a);
      if (ri < 0 || e.key === 'Home' || e.key === 'End') return false;
      e.preventDefault();
      var fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight';
      var nr = fwd ? (ri + 1) % items.length : (ri - 1 + items.length) % items.length;
      checkRadio(items[nr]);
      setRovingFocus(comp, items[nr], parts, keyName(e) + ' · moved to and checked ' + nameOf(items[nr]) + ' (aria-checked="true") via roving tabindex="0".');
      return true;
    }

    if (kind === 'tree') return handleTree(e, comp, a, parts);

    if (rowGrid) {
      var rows = $$('[role="row"]', comp);
      var row = a.closest('[role="row"]');
      var r = rows.indexOf(row);
      if (r < 0) return false;
      e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        hud(parts, describe(a), keyName(e) + ' · row-focus queue: the checkbox, title and status are read with the row, so there is no cell to move to.');
        return true;
      }
      var target = e.key === 'ArrowDown' ? r + 1 : e.key === 'ArrowUp' ? r - 1 : e.key === 'Home' ? 0 : rows.length - 1;
      if (target < 0 || target >= rows.length || (target === r && a === row)) {
        hud(parts, describe(a), keyName(e) + ' · queue edge — focus stays (the queue does not wrap).');
        return true;
      }
      setRovingFocus(comp, rows[target], parts, keyName(e) + ' · moved to row ' + (target + 1) + ' of ' + rows.length + ' via roving tabindex="0". Space selects, Enter loads.');
      return true;
    }

    if (kind === 'grid') {
      var cells = gridCells(comp);
      var gr = -1;
      var gc = -1;
      cells.forEach(function (rowCells, ri2) {
        rowCells.forEach(function (cell, ci) { if (cell === a || cell.contains(a)) { gr = ri2; gc = ci; } });
      });
      if (gr < 0) return false;
      e.preventDefault();
      if (shiftSpace) {
        if (gr === 0) { hud(parts, describe(a), 'Shift+Space · header row has no row selection.'); return true; }
        var box = cells[gr][0].querySelector('input[type="checkbox"]');
        if (box && a !== box) box.click();
        else if (box) { box.checked = !box.checked; box.dispatchEvent(new Event('change', { bubbles: true })); }
        syncRowSelected(box);
        hud(parts, describe(a), 'Shift+Space · Row ' + (gr + 1) + ' ' + (box && box.checked ? 'selected' : 'deselected') + ' (aria-selected="' + !!(box && box.checked) + '").');
        return true;
      }
      var lastR = cells.length - 1;
      var lastC = cells[gr].length - 1;
      var ngr = gr;
      var ngc = gc;
      if (e.key === 'ArrowRight') ngc = Math.min(gc + 1, lastC);
      if (e.key === 'ArrowLeft') ngc = Math.max(gc - 1, 0);
      if (e.key === 'ArrowDown') ngr = Math.min(gr + 1, lastR);
      if (e.key === 'ArrowUp') ngr = Math.max(gr - 1, 0);
      if (e.key === 'Home') { ngc = 0; if (e.ctrlKey || e.metaKey) ngr = 0; }
      if (e.key === 'End') { ngc = lastC; if (e.ctrlKey || e.metaKey) ngr = lastR; }
      if (ngr === gr && ngc === gc) {
        hud(parts, describe(a), keyName(e) + ' · grid edge — focus stays (grids do not wrap).');
        return true;
      }
      var cellEl = cellTarget(cells[ngr][ngc]);
      if (!cellEl) return true;
      var rowLabel = ngr === 0 ? 'header row' : 'Row ' + (ngr + 1);
      setRovingFocus(comp, cellEl, parts, parts.join('+') + ' · moved to ' + rowLabel + ', Col ' + (ngc + 1) + ' via roving tabindex="0".');
      return true;
    }
    return false;
  }

  function handleMenuKey(e, menu) {
    var items = $$('[role="menuitem"]', menu);
    var idx = items.indexOf(document.activeElement);
    var parts = keyParts(e);
    var next = -1;
    if ((e.key === 'Enter' || e.key === ' ') && idx >= 0) {
      e.preventDefault();
      items[idx].click();
      return true;
    }
    if (e.key === 'ArrowDown') next = (idx + 1) % items.length;
    else if (e.key === 'ArrowUp') next = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next < 0) return false;
    e.preventDefault();
    items[next].focus();
    hud(parts, describe(items[next]), keyName(e) + ' · moved within the menu (role="menuitem"). Esc closes and returns focus to the trigger.');
    return true;
  }

  function moveCard(trigger, laneId, parts) {
    var card = trigger.closest('[data-tm-card]');
    var lane = el.wire.querySelector('[data-tm-column="' + laneId + '"]');
    if (!card || !lane) return;
    lane.querySelector('[data-tm-cards]').appendChild(card);
    $$('[data-tm-column]', el.wire).forEach(function (l) {
      var c = l.querySelector('[data-tm-count]');
      if (c) c.textContent = '(' + $$('[data-tm-card]', l).length + ')';
    });
    $$('[data-tm-move-to]', card).forEach(function (mi) {
      if (mi.getAttribute('data-tm-move-to') === laneId) mi.setAttribute('aria-disabled', 'true'); else mi.removeAttribute('aria-disabled');
    });
    var laneName = lane.getAttribute('data-tm-column-name') || laneId;
    var title = nameOf(card.querySelector('a[href]') || card);
    var count = $$('[data-tm-card]', lane).length;
    $$('[data-tm-status]', el.wire).forEach(function (n) { n.textContent = 'Moved ' + title + ' to ' + laneName + '.'; });
    refresh();
    trigger.focus();
    state.lastLiveEl = trigger;
    var i = stopFor(trigger);
    state.liveKey = i >= 0 ? state.seq[i].key : null;
    applyActive();
    hud(parts, describe(trigger), 'Moved “' + title + '” to ' + laneName + ' (' + count + ') without dragging (WCAG 2.5.7 [AA]) · status announced, focus returned to its Move ▾ button' +
      (i >= 0 ? ', now Stop ' + (i + 1) + ' in column-major order.' : '.'));
  }

  function activeTooltipTrigger() {
    var a = document.activeElement;
    if (a && a.classList && a.classList.contains('tm-w-info') && !a.classList.contains('is-dismissed')) return a;
    return null;
  }

  /* Two-step Esc: close the open menu, tooltip or overlay first; exit Test live only when nothing is open. */
  function liveEscape(parts) {
    var menu = openMenuEl();
    if (menu) {
      state.escArmed = false;
      var t = closeMenu(menu, true);
      hud(parts, describe(t), 'Esc ↩ · closed the menu and returned focus to its trigger. Press Esc again to exit Test live.');
      return;
    }
    var tip = activeTooltipTrigger();
    if (tip) {
      tip.classList.add('is-dismissed');
      hud(parts, describe(tip), 'Esc · dismissed the tooltip without moving focus. Press Esc again to exit Test live.');
      return;
    }
    var ov = openOverlays()[0];
    if (ov && !state.escArmed) {
      if (ov.hasAttribute('data-tm-noesc')) {
        state.escArmed = true;
        hud(parts, describe(document.activeElement), 'Esc · ignored by the ' + overlayName(ov) + ' — keyboard trap (WCAG 2.1.2 [A]). Press Esc again to exit Test live.');
        return;
      }
      closeOverlay(ov, parts, 'esc');
      return;
    }
    exitLive(true);
  }

  function onLiveKey(e) {
    var parts = keyParts(e);
    var menu = openMenuEl();
    state.lastParts = parts;

    if (e.key === 'Escape') {
      e.preventDefault();
      liveEscape(parts);
      return;
    }
    if (['Shift', 'Control', 'Meta', 'Alt'].indexOf(e.key) < 0) state.escArmed = false;

    if (e.key === 'Tab') {
      e.preventDefault();
      var from = document.activeElement;
      if (menu) {
        from = closeMenu(menu, false) || from;
      }
      step(e.shiftKey ? -1 : 1, from, parts);
      return;
    }

    if (menu && menu.contains(document.activeElement)) {
      handleMenuKey(e, menu);
      return;
    }

    var a = document.activeElement;
    var comp = a && a.closest ? a.closest('[data-tm-composite]') : null;
    if (comp && el.wire.contains(comp) && handleComposite(e, comp)) return;

    if (e.key === 'ArrowDown' && a && a.getAttribute && a.getAttribute('aria-haspopup') === 'menu') {
      e.preventDefault();
      openMenu(a, true);
      hud(parts, describe(document.activeElement), '↓ · opened the menu and focused its first item.');
      return;
    }

    if (a && el.wire.contains(a) && ((e.key === 'Enter' && a.matches('a[href], button')) || (e.key === ' ' && a.matches('button')))) {
      e.preventDefault();
      a.click();
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && a && a.getAttribute && a.getAttribute('role') === 'link' && a.tagName !== 'A') {
      e.preventDefault();
      hud(parts, describe(a), keyName(e) + ' · div[role="link"] needs scripted key support, and it wraps other controls (WCAG 4.1.2 [A]).');
      return;
    }

    if (['Enter', ' '].indexOf(e.key) < 0 && KEY_LABEL[e.key] && !isEditable(a)) {
      hud(parts, describe(a), keyName(e) + ' · no action here; focus stays on ' + nameOf(a) + '.');
    }
  }

  function onWireClick(e) {
    if (!live()) { e.preventDefault(); return; }
    var t = e.target;
    var parts = e.detail === 0 ? (state.lastParts || ['Enter']) : ['Click'];

    var skip = t.closest('[data-tm-skip]');
    if (skip) {
      e.preventDefault();
      var main = el.wire.querySelector('[data-tm-main]');
      var firstInMain = -1;
      for (var i = 0; i < state.seq.length; i++) if (main.contains(state.seq[i].el)) { firstInMain = i; break; }
      main.focus();
      state.lastLiveEl = main;
      state.liveKey = null;
      applyActive();
      var skipped = Math.max(0, firstInMain - 1);
      hud(parts, describe(main), 'Enter · skipped ' + plural(skipped, 'header & banner stop', 'header & banner stops') + ' — focus moved to <main>. Next Tab reaches Stop ' + (firstInMain + 1) + '.');
      return;
    }

    var mi = t.closest('[role="menuitem"]');
    if (mi) {
      if (mi.getAttribute('aria-disabled') === 'true') {
        hud(parts, describe(mi), '“' + nameOf(mi) + '” is unavailable (aria-disabled="true") — the card is already in this lane. Focus stays in the menu.');
        return;
      }
      var trig = closeMenu(mi.closest('[role="menu"]'), false);
      var laneId = mi.getAttribute('data-tm-move-to');
      if (laneId && trig) { moveCard(trig, laneId, parts); return; }
      if (trig) trig.focus();
      hud(parts, describe(trig), 'Selected “' + nameOf(mi) + '” · menu closed, focus returned to its trigger.');
      return;
    }

    var mb = t.closest('[aria-haspopup="menu"]');
    if (mb) {
      var m = document.getElementById(mb.getAttribute('aria-controls'));
      if (m && !m.hidden) {
        closeMenu(m, true);
        hud(parts, describe(mb), 'Menu closed (aria-expanded="false").');
      } else {
        openMenu(mb, true);
        hud(parts, describe(document.activeElement), 'Menu opened (aria-expanded="true") · focus moved to the first menuitem.');
      }
      return;
    }

    var opener = t.closest('[data-tm-opens]');
    if (opener) { openOverlay(opener.getAttribute('data-tm-opens'), opener, parts); return; }

    var closer = t.closest('[data-tm-close]');
    if (closer) {
      closeOverlay(closer.closest('[data-tm-overlay]'), parts, closer.getAttribute('data-tm-close') === 'confirm' ? 'confirm' : 'close');
      return;
    }

    var disclosure = t.closest('[data-tm-disclosure]');
    if (disclosure) {
      var open = disclosure.getAttribute('aria-expanded') !== 'true';
      disclosure.setAttribute('aria-expanded', String(open));
      var panel = document.getElementById(disclosure.getAttribute('aria-controls'));
      if (panel) panel.hidden = !open;
      refresh();
      hud(parts, describe(disclosure), (open ? 'Expanded' : 'Collapsed') + ' “' + nameOf(disclosure) + '” (aria-expanded="' + open + '") · ' +
        plural(state.seq.length, 'Tab stop', 'Tab stops') + ' now. Focus stays on the header.');
      return;
    }

    var dismiss = t.closest('[data-tm-dismiss]');
    if (dismiss) {
      var banner = dismiss.closest('[data-tm-banner]');
      banner.hidden = true;
      refresh();
      var next = -1;
      for (var k = 0; k < state.seq.length; k++) {
        if (banner.compareDocumentPosition(state.seq[k].el) & Node.DOCUMENT_POSITION_FOLLOWING) { next = k; break; }
      }
      if (next >= 0) {
        focusStop(next, false, parts);
        hud(null, null, 'Banner dismissed · focus moved to the next stop (never dropped to <body>). ' + plural(state.seq.length, 'Tab stop', 'Tab stops') + ' remain.');
      }
      return;
    }

    var sort = t.closest('[data-tm-sort]');
    if (sort) {
      var header = sort.closest('[role="columnheader"]');
      var cur = header.getAttribute('aria-sort');
      var nextSort = cur === 'ascending' ? 'descending' : 'ascending';
      header.setAttribute('aria-sort', nextSort);
      hud(parts, describe(sort), 'Sorted by Updated · aria-sort="' + nextSort + '". Focus stays on the header.');
      return;
    }

    var pointer = t.closest('[data-tm-pointer-only]');
    if (pointer) {
      hud(parts, pointer.getAttribute('data-tm-pointer-only'), 'Drag handle · mouse-only: no keyboard path (WCAG 2.1.1 [A]) and no single-pointer alternative (WCAG 2.5.7 [AA]).');
      return;
    }

    var tab = t.closest('[role="tab"]');
    if (tab) {
      activateTab(tab);
      tab.focus();
      hud(parts, describe(tab), 'Activated ' + nameOf(tab) + ' · aria-selected="true", its tabpanel is shown.');
      return;
    }

    var radio = t.closest('[role="radio"]');
    if (radio) {
      checkRadio(radio);
      radio.focus();
      hud(parts, describe(radio), 'Checked ' + nameOf(radio) + ' (aria-checked="true").');
      return;
    }

    var ti = t.closest('[role="treeitem"]');
    if (ti) {
      ti.focus();
      if (ti.hasAttribute('aria-expanded')) {
        var willOpen = ti.getAttribute('aria-expanded') !== 'true';
        setExpanded(ti, willOpen);
        ti.focus();
        hud(parts, describe(ti), (willOpen ? 'Expanded ' : 'Collapsed ') + nameOf(ti) + ' (aria-expanded="' + willOpen + '").');
      } else {
        selectTreeItem(ti);
        hud(parts, describe(ti), 'Selected ' + nameOf(ti) + ' (aria-selected="true").');
      }
      return;
    }

    var box = t.closest('input[type="checkbox"]');
    if (box) {
      syncRowSelected(box);
      updateSelCount();
      var inGrid = !!box.closest('[aria-multiselectable="true"]');
      hud(parts, describe(box), (box.checked ? 'Checked' : 'Unchecked') + (inGrid ? ' · row aria-selected="' + box.checked + '" · ' + selectionCount() + ' selected.' : '.'));
      return;
    }

    var loadable = t.closest('[data-tm-loads]');
    if (loadable) { loadRow(loadable, parts, 'Click'); return; }

    var clear = t.closest('[data-tm-clear-selection]');
    if (clear) {
      $$('[aria-multiselectable="true"] input[type="checkbox"]', el.wire).forEach(function (cb) { cb.checked = false; syncRowSelected(cb); });
      updateSelCount();
      hud(parts, describe(clear), 'Cleared the selection · 0 selected. Focus stays on Clear.');
      return;
    }

    var link = t.closest('a[href]');
    if (link) {
      e.preventDefault();
      hud(parts, describe(link), 'Activated link “' + nameOf(link) + '” (simulated, no navigation).');
      return;
    }

    var btn = t.closest('button');
    if (btn) {
      hud(parts, describe(btn), 'Activated “' + nameOf(btn) + '” (simulated). Focus stays on the button.');
      return;
    }

    var wrapper = t.closest('[role="link"]');
    if (wrapper) hud(parts, describe(wrapper), 'Clickable wrapper activated — it nests other controls (WCAG 4.1.2 [A]).');
  }

  function onWireFocusIn(e) {
    if (!live()) return;
    var n = e.target;
    state.lastLiveEl = n;
    var i = stopFor(n);
    state.liveKey = i >= 0 ? state.seq[i].key : null;
    var comp = n.closest('[data-tm-composite]');
    if (comp && n.hasAttribute('data-tm-item') && rovingOn(comp.getAttribute('data-tm-stop'))) {
      $$('[data-tm-item]', comp).forEach(function (it) { it.setAttribute('tabindex', it === n ? '0' : '-1'); });
      state.memory[rovingKey(comp.getAttribute('data-tm-stop'))] = n.getAttribute('data-tm-item');
    }
    if (n.classList.contains('tm-w-info')) n.classList.remove('is-dismissed');
    if (el.hudFocus) el.hudFocus.textContent = describe(n);
    applyActive();
  }

  /* ====================================================================== */
  /* Markdown report                                                         */
  /* ====================================================================== */

  function cell(s) { return String(s).replace(/\|/g, '\\|').replace(/\n/g, ' '); }

  function hopText(n) {
    if (n === null || n === undefined) return 'unreachable';
    if (n < 0) return plural(-n, 'Shift+Tab press', 'Shift+Tab presses') + ' (reversed)';
    return plural(n, 'Tab press', 'Tab presses');
  }

  function deltaRow(label, a, b, fmt) {
    var f = fmt || function (v) { return String(v); };
    var d = typeof a === 'number' && typeof b === 'number' ? signed(b - a) : '—';
    return '| ' + cell(label) + ' | ' + cell(f(a)) + ' | ' + cell(f(b)) + ' | ' + d + ' |';
  }

  function buildReport() {
    var sc = scenario();
    var ev = evaluate();
    var out = [];
    var ov = overlayOf(sc);
    var od = ov ? overlayDef(sc, ov) : null;
    var statusLine = ev.text + (ev.codes.length ? ' · ' + ev.codes.join(' · ') : '');

    out.push('# Tab Map handoff: ' + sc.name, '');
    out.push('## 1. Overview, compliance level & landmarks', '');
    out.push('- **Scenario:** ' + sc.name);
    out.push('- **Challenge:** ' + sc.challenge);
    out.push('- **Enterprise context:** ' + sc.context);
    out.push('- **Spec mode:** ' + (state.broken ? 'Broken' : 'Accessible'));
    if (od) out.push('- **Overlay state:** ' + od.label);
    out.push('- **Compliance status:** ' + statusLine);
    out.push('- **Target:** WCAG 2.2 AA, with the 2.4.13 Focus Appearance (AAA) benchmark and W3C WAI-ARIA APG composite patterns');
    out.push('- **Page-level Tab stops:** ' + metricsText(ev), '');
    out.push('**Semantic landmark tree**', '');
    sc.landmarks.forEach(function (l) {
      out.push(new Array(l.depth + 1).join('  ') + '- `' + l.tag + '` — ' + l.label);
    });
    out.push('');

    out.push('## 2. DOM source order (page-level Tab stops)', '');
    if (od) out.push('_Overlay state: ' + od.label + '._', '');
    if (isMismatch()) out.push('> DOM order mismatch: the Tab sequence below differs from DOM source order. Reorder the source HTML; never use positive `tabindex` (1+) · WCAG 2.4.3 [A].', '');
    out.push('| Stop | Element | Pattern | Name | Description | DOM / ARIA Contract | Keys | Standard |');
    out.push('|---|---|---|---|---|---|---|---|');
    state.seq.forEach(function (s, i) {
      var d = s.def;
      var naming = s.naming || namingOf(s.el);
      var nameCell = naming.name.source + (naming.name.ok ? '' : ' · FAIL') + (naming.name.text ? ' (“' + naming.name.text + '”)' : '');
      var descCell = naming.desc.source + (naming.desc.ok ? '' : ' · FAIL') + (naming.desc.text && naming.desc.source !== 'none' ? ' (“' + naming.desc.text + '”)' : '');
      out.push('| ' + (i + 1) + ' | ' + cell(d.label) + (d.issue ? ' (issue: ' + std(d.issue.std).label + ')' : '') + ' | ' + cell(d.pattern) + ' | ' +
        cell(nameCell) + ' | ' + cell(descCell) + ' | `' + cell(d.contract) + '` | ' +
        cell(d.keys.join(', ')) + ' | ' + cell(stdLabel(d.std)) + ' |');
    });
    out.push('');

    out.push('## 3. Composite widget & overlay contracts', '');
    var seenComp = {};
    $$('[data-tm-composite]', el.wire).forEach(function (n) {
      var k = n.getAttribute('data-tm-stop');
      var d = sc.stops[k];
      if (seenComp[k] || !d || !d.composite) return;
      seenComp[k] = true;
      var on = rovingOn(k);
      out.push('### ' + d.label + ' (`role="' + d.composite.role + '"`) · ' + stdLabel(d.std), '');
      out.push('- **Current state:** ' + (on ? 'roving tabindex on (1 Tab stop)' : 'roving tabindex removed (every child is its own Tab stop; restore before shipping)'));
      if (d.issue) out.push('- **Failing:** ' + std(d.issue.std).label + ' — ' + d.issue.fix);
      d.composite.report.forEach(function (line) { out.push('- ' + line); });
      out.push('');
    });
    (sc.contracts || []).forEach(function (c) {
      out.push('### ' + c.title + ' · ' + stdLabel(c.std), '');
      c.lines.forEach(function (line) { out.push('- ' + line); });
      out.push('');
    });
    if (sc.overlayStates) {
      out.push('### Overlay state matrix', '');
      out.push('| State | Accessible stops | Broken stops | Delta | Initial focus (Accessible) | Initial focus (Broken) |');
      out.push('|---|---|---|---|---|---|');
      sc.overlayStates.forEach(function (o) {
        var A = measure(sc, false, o.id);
        var B = measure(sc, true, o.id);
        out.push('| ' + cell(o.label) + (o.id === ov ? ' (current)' : '') + ' | ' + A.count + ' | ' + B.count + ' | ' + signed(B.count - A.count) + ' | ' + cell(A.initial) + ' | ' + cell(B.initial) + ' |');
      });
      out.push('');
    }

    out.push('## 4. "Do not focus" exclusions, guardrails & Broken deltas', '');
    var info = excludedInfo();
    info.all.forEach(function (n) {
      var bad = info.bad.indexOf(n) >= 0;
      out.push('- ' + n.getAttribute('data-tm-excluded') + (bad ? ' — currently tabbable; remove `tabindex="0"` · WCAG 2.4.3 [A]' : ' — static, no `tabindex`'));
    });
    info.pointer.forEach(function (n) {
      out.push('- ' + n.getAttribute('data-tm-pointer-only') + ' — pointer-only; add a keyboard and single-pointer alternative · WCAG 2.1.1 [A] · WCAG 2.5.7 [AA]');
    });
    out.push('- No positive tabindex (1+) · WCAG 2.4.3 [A]');
    out.push('- No nested interactive controls · WCAG 4.1.2 [A]');

    var A = measure(sc, false, ov);
    var B = measure(sc, true, ov);
    out.push('', '**Broken deltas (vs Accessible, measured from the rendered DOM' + (od ? ', ' + od.label : '') + ')**', '');
    out.push('| Measure | Accessible | Broken | Delta |');
    out.push('|---|---|---|---|');
    out.push(deltaRow('Page-level Tab stops', A.count, B.count));
    out.push(deltaRow('Composite zones (1 Tab stop each) · W3C APG', A.zones, B.zones));
    if (A.positive || B.positive) out.push(deltaRow('Positive `tabindex` (1+) · WCAG 2.4.3 [A]', A.positive, B.positive));
    if (A.pointer || B.pointer) out.push(deltaRow('Pointer-only controls · WCAG 2.1.1 [A] / 2.5.7 [AA]', A.pointer, B.pointer));
    if (A.wrong || B.wrong) out.push(deltaRow('Static elements wrongly tabbable · WCAG 2.4.3 [A]', A.wrong, B.wrong));
    if (A.padding.length && A.padding.join() !== B.padding.join()) {
      out.push('| `scroll-padding-bottom` on scroll panes · WCAG 2.4.11 [AA] / 2.4.12 [AAA] | ' + A.padding.map(function (p) { return p + 'px'; }).join(', ') +
        ' | ' + B.padding.map(function (p) { return p + 'px'; }).join(', ') + ' | — |');
    }
    (sc.hops || []).forEach(function (h, i) {
      var o = h.overlay || ov;
      var ha = measure(sc, false, o).hops[i];
      var hb = measure(sc, true, o).hops[i];
      var label = h.label + (h.overlay && sc.overlayStates ? ' (' + overlayDef(sc, h.overlay).label + ')' : '');
      out.push('| ' + cell(label) + ' | ' + cell(hopText(ha)) + ' | ' + cell(hopText(hb)) + ' | ' + (ha !== null && hb !== null && ha >= 0 && hb >= 0 ? signed(hb - ha) : (hb !== null && hb < 0 ? 'direction reversed' : '—')) + ' |');
    });

    if (state.broken) {
      out.push('', '**Active violations (Broken spec)**', '');
      sc.broken.issues.forEach(function (iss) {
        out.push('- ' + std(iss.std).label + ' — ' + iss.text);
      });
    }
    out.push('');

    out.push('## 5. 30-second keyboard QA checklist', '');
    sc.qa.forEach(function (q) { out.push('- [ ] [' + q.level + '] ' + q.text); });
    var namingFails = state.seq.map(function (s, i) {
      var nm = s.naming || namingOf(s.el);
      var bits = [];
      if (!nm.name.ok) bits.push('name ' + nm.name.source);
      if (!nm.desc.ok) bits.push('description ' + nm.desc.text);
      return bits.length ? 'Stop ' + (i + 1) + ' ' + s.def.label + ' (' + bits.join(', ') + ')' : '';
    }).filter(Boolean);
    out.push('- [ ] [A] Name and Description: every stop announces a specific name and any described-by text resolves' +
      (namingFails.length ? '. Measured defects: ' + namingFails.join('; ') : '. Measured: all resolve') + ' (4.1.2).');
    out.push('');
    out.push('_Standards: WCAG 2.2 · WebAIM Keyboard Accessibility · W3C WAI-ARIA Authoring Practices Guide._');
    return out.join('\n');
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.setAttribute('aria-hidden', 'true');
    ta.style.position = 'fixed';
    ta.style.top = '0';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    el.copy.focus();
    return ok;
  }

  var copyTimer = null;
  function copyReport() {
    var md = buildReport();
    function done(ok) {
      var doneLabel = $('#tm-copy-done');
      doneLabel.textContent = ok ? 'Copied' : 'Failed';
      el.copy.classList.add('is-done');
      announce(ok ? 'Copied handoff Markdown to the clipboard.' : 'Copy failed. Clipboard access is unavailable.');
      window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(function () { el.copy.classList.remove('is-done'); }, 2000);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(md).then(function () { done(true); }, function () { done(fallbackCopy(md)); });
    } else {
      done(fallbackCopy(md));
    }
  }

  /* ====================================================================== */
  /* Controls & shortcuts                                                    */
  /* ====================================================================== */

  /* Segmented controls are APG radio groups: aria-checked plus roving tabindex on the checked radio. */
  function setRadio(btn, on) {
    btn.setAttribute('aria-checked', String(on));
    btn.setAttribute('tabindex', on ? '0' : '-1');
  }

  function bindRadioGroup(group) {
    group.addEventListener('keydown', function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      var radios = $$('[role="radio"]', group);
      var i = radios.indexOf(document.activeElement);
      if (i < 0) return;
      var n = radios.length;
      var j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % n :
        e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + n) % n :
        e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
      if (j < 0) return;
      e.preventDefault();
      e.stopPropagation();
      radios[j].focus();
      if (radios[j].getAttribute('aria-checked') !== 'true') radios[j].click();
    });
  }

  function syncControls() {
    el.broken.setAttribute('aria-checked', String(state.broken));
    el.overlay.setAttribute('aria-checked', String(state.overlay));
    el.paths.setAttribute('aria-checked', String(state.paths));
    el.numbers.setAttribute('aria-checked', String(state.numbers));
    el.wireThemeBtn.setAttribute('aria-pressed', String(state.wireTheme === 'dark'));
    el.wireThemeBtn.setAttribute('aria-label', state.wireTheme === 'dark' ? 'Wireframe dark' : 'Wireframe light');
    el.stage.setAttribute('data-wire-theme', state.wireTheme);
    el.landmarks.setAttribute('aria-checked', String(state.landmarks));
    el.stage.setAttribute('aria-label', live() ?
      'Wireframe, Test live. Tab moves between stops, Escape closes an overlay or exits.' :
      'Wireframe, Annotate mode. The Focus Sequence list describes every stop.');
    syncWireClasses();
  }

  function renderTabs() {
    el.tabs.innerHTML = DATA.scenarios.map(function (s) {
      var sel = s.id === state.scenarioId;
      return '<button type="button" class="tm-tab" role="tab" id="tm-tab-' + esc(s.id) + '" aria-selected="' + sel +
        '" aria-controls="tm-canvas-panel" tabindex="' + (sel ? '0' : '-1') + '" data-scenario="' + esc(s.id) + '">' + esc(s.name) + '</button>';
    }).join('');
    $('#tm-canvas-panel').setAttribute('aria-labelledby', 'tm-tab-' + state.scenarioId);
  }

  function renderOverlayPill() {
    var sc = scenario();
    var list = sc.overlayStates || [];
    var cur = overlayOf(sc);
    el.ostate.innerHTML = list.length ? '<span class="tm-ostate-label" aria-hidden="true">Overlay</span>' + list.map(function (o) {
      var on = o.id === cur;
      return '<button type="button" class="tm-seg-btn" role="radio" data-ostate="' + esc(o.id) + '" aria-checked="' + on + '" tabindex="' + (on ? '0' : '-1') + '">' + esc(o.label) + '</button>';
    }).join('') : '';
    el.ostate.hidden = !list.length;
  }

  function syncOverlayPill() {
    var cur = overlayOf();
    $$('[data-ostate]', el.ostate).forEach(function (b) { setRadio(b, b.getAttribute('data-ostate') === cur); });
  }

  function setOverlayState(id) {
    var sc = scenario();
    if (!overlayDef(sc, id) || overlayOf(sc) === id) return;
    state.overlayState[sc.id] = id;
    state.hover = null;
    state.selected = null;
    state.escArmed = false;
    syncOverlayPill();
    refresh({ rerender: true });
    announce('Overlay state: ' + overlayDef(sc, id).label + '. ' + plural(state.seq.length, 'Tab stop', 'Tab stops') + '.');
    if (live() && !focusInitialOverlay(['Click'])) {
      el.stage.focus({ preventScroll: true });
      hud(['Click'], 'Wireframe stage', overlayDef(sc, id).label + ' · press Tab to reach Stop 1.');
    }
  }

  function selectScenario(id, focusTab) {
    var changed = id !== state.scenarioId;
    var y = window.scrollY;
    if (changed) {
      exitLive(false);
      state.scenarioId = id;
      state.hover = null;
      state.selected = null;
      state.expanded = {};
    }
    renderTabs();
    renderContext();
    renderOverlayPill();
    refresh({ rerender: true });
    if (changed) el.stage.scrollTop = 0;
    if (focusTab) $('#tm-tab-' + id).focus({ preventScroll: true });
    if (changed) window.scrollTo(0, y);
    if (changed) {
      var ev = evaluate();
      announce('Scenario: ' + scenario().name + '. ' + metricsText(ev) + '. ' + ev.text + '.');
    }
  }

  function renderContext() {
    var sc = scenario();
    el.captionLine.textContent = sc.caption || (sc.challenge + ' ' + sc.context);
  }

  /* Display ▾ disclosure: closes on Esc (focus back to the button), outside click, or focus leaving it. */
  function setDisplayOpen(open, refocus) {
    el.displayBtn.setAttribute('aria-expanded', String(open));
    el.displayPanel.hidden = !open;
    if (!open && refocus) el.displayBtn.focus();
  }

  function displayOpen() { return !el.displayPanel.hidden; }

  function setSpec(broken) {
    if (state.broken === broken) return;
    state.broken = broken;
    state.hover = null;
    state.selected = null;
    syncControls();
    refresh({ rerender: true });
    var ev = evaluate();
    announce((broken ? 'Common mistakes shown. ' : 'Accessible spec. ') + metricsText(ev) + '. ' + ev.text + '.');
    if (live() && !focusInitialOverlay(['Click'])) el.stage.focus({ preventScroll: true });
  }

  function toggleOverlay() {
    state.overlay = !state.overlay;
    syncControls();
    drawOverlay();
    announce('Focus Overlay ' + (state.overlay ? 'on' : 'off'));
  }

  function togglePaths() {
    state.paths = !state.paths;
    syncControls();
    drawOverlay();
    announce('Paths ' + (state.paths ? 'shown' : 'hidden'));
  }

  function toggleNumbers() {
    state.numbers = !state.numbers;
    syncControls();
    drawOverlay();
    announce(state.numbers ? 'Stop numbers shown' : 'Resting stops shown as dots');
  }

  function setWireTheme(t) {
    if (state.wireTheme === t) return;
    state.wireTheme = t;
    syncControls();
    queueDraw();
    announce('Wireframe ' + t);
  }

  function toggleExcluded() {
    state.excludedPinned = !state.excludedPinned;
    syncWireClasses();
    renderExcluded();
    queueDraw();
    announce(state.excludedPinned ? 'Non-tabbable items highlighted on the wireframe.' : 'Non-tabbable highlight off.');
  }

  function toggleLandmarks() {
    state.landmarks = !state.landmarks;
    syncControls();
    queueDraw();
    announce('Landmarks ' + (state.landmarks ? 'shown' : 'hidden'));
  }

  function isEditable(n) {
    if (!n || !n.closest) return false;
    return !!n.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') || !!n.isContentEditable;
  }

  function selectAnnotated(dir) {
    if (!state.seq.length) return;
    var n = state.seq.length;
    var i = state.selected ? stopIndex(state.selected) : -1;
    var j = i < 0 ? (dir > 0 ? 0 : n - 1) : (i + dir + n) % n;
    var s = state.seq[j];
    state.hover = null;
    state.selected = s.key;
    applyActive();
    if (!isMobile()) {
      var card = el.seq.querySelector('.tm-card[data-key="' + cssEsc(s.key) + '"]');
      if (card) card.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
    }
    hud(dir > 0 ? ['Tab'] : ['Shift', 'Tab'], s.def.label + ' · ' + s.def.pattern, 'Stop ' + (j + 1) + ' of ' + n + (plainDetail(s.def.contract) ? ' · ' + plainDetail(s.def.contract) : '') + ' · ' + stdLabel(s.def.std));
  }

  function bind() {
    /* Passive no-op touchstart listener enables reliable :active press feedback on iOS Safari. */
    document.addEventListener('touchstart', function () {}, { passive: true });
    el.theme.addEventListener('click', toggleTheme);
    darkQuery.addEventListener('change', function () { if (!themeOverride()) applyTheme(); });
    /* In-page jumps move real focus to the tabindex="-1" target (WCAG 2.4.1); smooth scroll only without reduced motion. */
    function jumpTo(target, hash) {
      return function (e) {
        e.preventDefault();
        target.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
        target.focus({ preventScroll: true });
        if (history.replaceState) history.replaceState(null, '', hash);
      };
    }
    el.skip.addEventListener('click', jumpTo(el.main, '#tm-main'));
    el.aboutLink.addEventListener('click', jumpTo(el.about, '#tm-about'));

    $$('.tm-seg[role="radiogroup"]').forEach(bindRadioGroup);

    el.tabs.addEventListener('click', function (e) {
      var t = e.target.closest('[role="tab"]');
      if (t) selectScenario(t.getAttribute('data-scenario'), false);
    });
    el.tabs.addEventListener('keydown', function (e) {
      var tabs = $$('[role="tab"]', el.tabs);
      var i = tabs.indexOf(document.activeElement);
      if (i < 0) return;
      var j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length :
        e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
      if (j < 0) return;
      e.preventDefault();
      selectScenario(tabs[j].getAttribute('data-scenario'), true);
    });

    el.broken.addEventListener('click', function () { setSpec(!state.broken); });
    el.overlay.addEventListener('click', toggleOverlay);
    el.paths.addEventListener('click', togglePaths);
    el.numbers.addEventListener('click', toggleNumbers);
    el.wireThemeBtn.addEventListener('click', function () {
      setWireTheme(state.wireTheme === 'dark' ? 'light' : 'dark');
    });
    el.landmarks.addEventListener('click', toggleLandmarks);
    el.ostate.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ostate]');
      if (b) setOverlayState(b.getAttribute('data-ostate'));
    });

    el.stepBack.addEventListener('click', function () {
      if (live()) step(-1, state.lastLiveEl, ['Shift', 'Tab']);
      else selectAnnotated(-1);
    });
    el.step.addEventListener('click', function () {
      if (live()) step(1, state.lastLiveEl, ['Tab']);
      else selectAnnotated(1);
    });

    el.copy.addEventListener('click', copyReport);

    el.seqToggle.addEventListener('click', function () {
      setMobileSeqOpen(!state.mobileSeqOpen);
      announce('Focus sequence list ' + (state.mobileSeqOpen ? 'expanded' : 'collapsed') + ', ' + plural(state.seq.length, 'stop', 'stops') + '.');
    });

    el.mobileActive.addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn || btn.getAttribute('aria-disabled') === 'true') return;
      var action = btn.getAttribute('data-action');
      if (action === 'roving') toggleRoving(btn.getAttribute('data-composite'), true);
      else if (action === 'help') {
        var hint = document.getElementById(btn.getAttribute('aria-controls'));
        var open = btn.getAttribute('aria-expanded') !== 'true';
        btn.setAttribute('aria-expanded', String(open));
        if (hint) hint.hidden = !open;
      }
    });

    el.excluded.addEventListener('click', toggleExcluded);
    function previewExcluded(on) { return function () { state.excludedHover = on; syncWireClasses(); queueDraw(); }; }
    el.excluded.addEventListener('mouseenter', previewExcluded(true));
    el.excluded.addEventListener('mouseleave', previewExcluded(false));
    el.excluded.addEventListener('focus', previewExcluded(true));
    el.excluded.addEventListener('blur', previewExcluded(false));

    /* Rail delegation */
    el.seq.addEventListener('click', function (e) {
      var card = e.target.closest('.tm-card');
      if (!card) return;
      var key = card.getAttribute('data-key');
      var btn = e.target.closest('button');
      if (btn) {
        if (btn.getAttribute('aria-disabled') === 'true') return;
        var action = btn.getAttribute('data-action');
        if (action === 'expand') toggleExpand(key);
        else if (action === 'roving') toggleRoving(btn.getAttribute('data-composite'), false);
        else if (action === 'help') {
          var hint = document.getElementById(btn.getAttribute('aria-controls'));
          var open = btn.getAttribute('aria-expanded') !== 'true';
          btn.setAttribute('aria-expanded', String(open));
          if (hint) hint.hidden = !open;
        }
        return;
      }
      if (e.target.closest('.tm-card-main')) {
        state.hover = null;
        if (isMobile()) {
          state.selected = key;
          applyActive();
        } else {
          state.selected = state.selected === key ? null : key;
          toggleExpand(key);
          applyActive();
        }
      }
    });
    el.seq.addEventListener('mouseover', function (e) {
      if (isMobile()) return;
      var card = e.target.closest('.tm-card');
      setHover(card ? card.getAttribute('data-key') : null);
    });
    el.seq.addEventListener('mouseleave', function () { setHover(null); });
    el.seq.addEventListener('focusin', function (e) {
      if (isMobile()) return;
      var card = e.target.closest('.tm-card');
      if (card) setHover(card.getAttribute('data-key'));
    });
    el.seq.addEventListener('focusout', function (e) {
      if (!e.relatedTarget || !el.seq.contains(e.relatedTarget)) setHover(null);
    });

    /* Stage pointer: spotlight + selection */
    var moveQueued = false;
    var lastPt = null;
    el.stage.addEventListener('mousemove', function (e) {
      if (isMobile()) return;
      lastPt = e;
      if (moveQueued) return;
      moveQueued = true;
      window.requestAnimationFrame(function () {
        moveQueued = false;
        var badge = lastPt.target.closest && lastPt.target.closest('.tm-badge-g');
        setHover(badge ? badge.getAttribute('data-key') : hitTest(lastPt.clientX, lastPt.clientY));
      });
    });
    el.stage.addEventListener('mouseleave', function () { setHover(null); });
    el.stage.addEventListener('click', function (e) {
      if (live() || e.target.closest('[data-tm-live-safe]')) return;
      var badge = e.target.closest('.tm-badge-g');
      var key = badge ? badge.getAttribute('data-key') : hitTest(e.clientX, e.clientY);
      state.hover = null;
      if (isMobile()) {
        if (key) state.selected = key;
      } else {
        state.selected = key && state.selected !== key ? key : null;
      }
      applyActive();
      if (state.selected) {
        if (!isMobile()) {
          var card = el.seq.querySelector('.tm-card[data-key="' + cssEsc(state.selected) + '"]');
          if (card) card.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
        }
        var s = findStop(state.selected);
        if (s) hud(['Click'], s.def.label + ' · ' + s.def.pattern, 'Stop ' + (stopIndex(state.selected) + 1) + ' of ' + state.seq.length + (plainDetail(s.def.contract) ? ' · ' + plainDetail(s.def.contract) : ''));
      }
    });

    /* Annotate mode: a mouse press on a mock control must not focus it or open a native select. */
    el.wire.addEventListener('mousedown', function (e) { if (!live()) e.preventDefault(); });
    el.wire.addEventListener('click', onWireClick);
    el.wire.addEventListener('focusin', onWireFocusIn);
    el.wire.addEventListener('change', function (e) {
      if (e.target.matches('input[type="checkbox"]')) { syncRowSelected(e.target); updateSelCount(); }
    });
    el.wire.addEventListener('scroll', queueDraw, true);

    /* Clicking outside the stage exits Test live without moving focus. */
    document.addEventListener('pointerdown', function (e) {
      if (!live()) return;
      if (el.stage.contains(e.target) || e.target.closest('[data-tm-live-safe]')) return;
      exitLive(false);
    });

    el.sumBtn.addEventListener('click', function () { setSumOpen(el.sumBtn.getAttribute('aria-expanded') !== 'true'); });
    el.sumHelp.addEventListener('pointerleave', function () { el.sumHelp.classList.remove('is-dismissed'); });
    el.sumHelp.addEventListener('focusout', function (e) {
      if (e.relatedTarget && el.sumHelp.contains(e.relatedTarget)) return;
      el.sumBtn.setAttribute('aria-expanded', 'false');
      el.sumHelp.classList.remove('is-dismissed');
    });
    el.sumHelp.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || el.sumHelp.classList.contains('is-dismissed')) return;
      e.preventDefault();
      e.stopPropagation();
      setSumOpen(false);
    });
    document.addEventListener('pointerdown', function (e) {
      if (!el.sumHelp.contains(e.target)) el.sumBtn.setAttribute('aria-expanded', 'false');
    });

    el.displayBtn.addEventListener('click', function () { setDisplayOpen(!displayOpen(), false); });
    document.addEventListener('pointerdown', function (e) {
      if (displayOpen() && !el.display.contains(e.target)) setDisplayOpen(false, false);
    });
    el.display.addEventListener('focusout', function (e) {
      if (displayOpen() && e.relatedTarget && !el.display.contains(e.relatedTarget)) setDisplayOpen(false, false);
    });

    /* Global keyboard: Display popover, then live simulator, then guarded O / P / N / L / H shortcuts (WCAG 2.1.4). */
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !live() && el.sumHelp.matches(':hover') && !el.sumHelp.classList.contains('is-dismissed')) {
        e.preventDefault();
        setSumOpen(false);
        return;
      }
      if (e.key === 'Escape' && displayOpen() && (el.display.contains(e.target) || !live())) {
        e.preventDefault();
        setDisplayOpen(false, el.display.contains(e.target));
        return;
      }
      if (live()) {
        var inStage = el.stage.contains(e.target) && !e.target.closest('[data-tm-live-safe]');
        if (inStage) {
          onLiveKey(e);
          if (e.defaultPrevented) return;
        } else if (e.key === 'Escape') {
          e.preventDefault();
          liveEscape(keyParts(e));
          return;
        }
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (isEditable(e.target)) return;
      var k = e.key.toLowerCase();
      var shortcuts = { o: toggleOverlay, p: togglePaths, n: toggleNumbers, l: toggleLandmarks, h: toggleExcluded };
      if (shortcuts[k]) { e.preventDefault(); shortcuts[k](); }
    });

    /* Responsive layout sync & Focus Overlay stability */
    mobileQuery.addEventListener('change', function () {
      syncLayoutMode();
      if (isMobile() && !state.selected && state.seq.length) state.selected = state.seq[0].key;
      state.scaleDims = null;
      state.mobileActiveSig = '';
      applyActive();
      queueDraw();
    });
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(queueDraw);
      ro.observe(el.panel);
      ro.observe(el.inner);
      ro.observe(el.wire);
    }
    window.addEventListener('resize', queueDraw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueDraw);
  }

  /* ====================================================================== */
  /* Init                                                                    */
  /* ====================================================================== */

  function init() {
    applyTheme();
    syncLayoutMode();
    setMobileSeqOpen(false);
    renderTabs();
    renderContext();
    renderOverlayPill();
    syncControls();
    bind();
    refresh({ rerender: true });
    hudIdle();
  }

  init();
})();
