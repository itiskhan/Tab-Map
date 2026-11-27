# AGENTS.md — Tab Map conventions

Read this before editing. These rules keep Tab Map a calm, precise, zero-dependency utility.

## 1. Architecture

- **Zero dependencies.** Vanilla HTML, CSS, and JavaScript only. No frameworks, CSS utilities, bundlers, package managers, CDNs, web fonts, or external requests.
- **Six root files.** `index.html`, `styles.css`, `scenarios-data.js`, `app.js`, `README.md`, `AGENTS.md`. Only the first four are deployed. Do not add folders or build output.
- **Static deployment.** Deploy only the four web files, side by side in one directory, to any static host. No server code, build step, or environment configuration. An export or handoff bundle contains exactly the six root files at its root, with no `.git`, `.cursor`, `.DS_Store`, `node_modules`, or editor caches.
- **Document head.** `<title>` reads `Tab Map — Keyboard Accessibility Handoff`. The meta description stays neutral and cites only WCAG 2.2 and the W3C APG. Page load produces zero console errors or warnings.
- **Tokens.** All colour comes from semantic custom properties declared on `html.tm-root` and its `[data-theme="dark"]` / `prefers-color-scheme` variants (host) and re-declared on `.tm-stage[data-wire-theme]` (wireframe). Never hard-code colours in selectors.
- **Handoff export.** `Copy handoff` writes the current spec (Accessible or Broken, current scenario and overlay state) as Markdown to the clipboard, falling back to a hidden `<textarea>` where the Clipboard API is unavailable. The report is generated from the same measured model as the rail.
- **Relative paths only.** `./styles.css`, `./scenarios-data.js`, `./app.js`. Never load assets from absolute URLs, and never add personal domains or local machine paths to any file.
- **Load order.** `scenarios-data.js` defines `window.TabMapData`; `app.js` is a single IIFE that reads it. `app.js` adds no other globals.
- **Data-driven scenarios.** All scenario content lives in `scenarios-data.js` and follows the schema in its header comment. The engine never hard-codes scenario content. To add a scenario, append to `scenarios`.
- **The DOM is the source of truth.** The Tab sequence is derived from the rendered wireframe: native focusability, `tabindex`, and roving state. Never maintain hand-counted stop totals. Counts, deltas, badges, and the report must always agree with what a real browser would do.
- **Wireframe contract.** Use `data-tm-stop`, `data-tm-composite`, `data-tm-item`, `data-tm-label`, `data-tm-excluded`, `data-tm-landmark`, and `data-tm-landmark-label` exactly as documented. Behaviour attributes are generic and documented in the `scenarios-data.js` header: `data-tm-focus="row"`, `data-tm-flat`, `data-tm-pointer-only`, `data-tm-scroll`, `data-tm-sticky`, overlays (`data-tm-overlay`, `data-tm-opens`, `data-tm-close`, `data-tm-initial`, `data-tm-trap`, `data-tm-return`, `data-tm-noesc`, `data-tm-background`, `data-tm-scrim`), `data-tm-slot`, `data-tm-disclosure`, the selection and inspector hooks, and the board hooks (`data-tm-column`, `data-tm-move-to`). Never add engine code keyed to one scenario's content. In `Annotate` mode the wireframe is held out of the host Tab order (see §4 Host isolation), never `inert`. It is live only in `Test live`.
- **Measured, not counted.** Broken deltas, overlay-state stop counts, hop distances, and accessible name/description sources come from the rendered DOM (offscreen `.tm-wire.tm-measure` for deltas; live stops for naming). Never write totals into copy or data.
- **Wireframe landmarks.** The specimen's main region is a `div[data-tm-main]` so the host page keeps a single `<main>`.
- **State.** In-memory only, except the theme override in `sessionStorage` key `tm-theme`.
- **Wireframe theme.** The stage (`.tm-stage[data-wire-theme="light|dark"]`) re-declares the palette tokens, so the specimen, its canvas and the Focus Overlay never follow the host theme. It defaults to light and lives in memory.
- **Layout.** The workspace is a two-column grid: the wireframe canvas, then a sticky Focus Sequence rail. Below `1180px` the rail stacks under the canvas.

## 2. Naming

- Every CSS selector is scoped under a `.tm-` class. Wireframe specimen classes use `.tm-w-`. No bare element selectors at top level.
- Call the visual annotation layer the **Focus Overlay**. Never use any other name for it.
- Call the stop list the **Focus Sequence** rail (`.tm-rail`). Its visible heading reads "Keyboard focus sequence", and its landmark label matches.
- Product name: **Tab Map**. The top bar label stays neutral: "Accessibility handoff utility".

## 3. Standards accuracy

Keep conformance levels exact everywhere: UI, code, report, and docs. The `wcag` catalog in `scenarios-data.js` is the single source.

- **A:** 2.1.1, 2.1.2, 2.1.4, 2.4.1, 2.4.3, 3.2.1, 4.1.2
- **AA:** 2.4.7, 2.4.11, 2.5.7
- **AAA:** 2.4.12, 2.4.13 (2px perimeter, ≥3:1 contrast change)
- **APG:** composite usability patterns, such as roving `tabindex`. Never label APG as a WCAG level.

Format references as `WCAG 2.4.3 [A]` or `W3C APG`. QA checklist lines carry `[A]`, `[AA]`, `[AAA benchmark]`, or `[APG]`.

**Compliance-tagging model.**

- A stop's `std` is one ref or an array of refs, for example `['APG', '3.2.1', '2.4.11', '2.4.12']`. Every ref resolves through the `wcag` catalog.
- Broken `issue` entries carry their own `std`. `broken.failing` drives the Compliance Status. A failing or at-risk rail shows those codes as tags, such as `2.4.3 [A]`. A passing rail does not repeat `A` / `AA` / `2.4.13 [AAA]` / `APG`. The handoff sentence stays `Fails WCAG 2.2 A / AA · Broken · <code> [<level>] …`.
- `broken.flatten` lists the composites the Broken spec flattens. Omit it to flatten all of them.
- `contracts` hold overlay and placement rules, each with tags. Explain any role choice there, such as `role="alertdialog"` vs `role="dialog"`.
- Tag focus hidden behind sticky bars as 2.4.11 [AA] when fully hidden and 2.4.12 [AAA] when partly covered. Tag drag alternatives 2.5.7 [AA].
- Accessible name and description are measured per stop: name from `aria-labelledby`, `aria-label`, associated `<label>`, `alt`, visible text, or `none`; description from `aria-describedby`, helper/status text, tooltip, or `none`. Broken specs may omit names or break `aria-describedby` targets; generic names (`button`, `icon`, `click here`, `more`, …) count as vague and fail. Surface failures as 4.1.2 [A] in the expanded stop, the handoff report, and a measured `Name and Description` line appended to the QA checklist. In the expanded stop, sources are quiet mono micro-tags (`.tm-src`) and turn rose only on a defect. Resting sequence cards stay clear of name and description tags.

## 1a. Scenarios

| Scenario | Composites and overlays | Broken failures |
|---|---|---|
| Operations Dashboard | Toolbar, sortable grid, tooltips, row menu | 2.4.3 [A] · 4.1.2 [A] |
| Master-Detail Triage | Row-focus multi-select grid, Bulk Action Toolbar directly after the queue in the DOM, tabs, `scroll-padding-bottom` | 2.4.3 [A] · 2.4.11 [AA] · 4.1.2 [A] |
| Workflow Board | Filter toolbar, column-major lanes, `Move ▾` menu button as drag alternative | 2.1.1 [A] · 2.4.3 [A] · 2.5.7 [AA] · 4.1.2 [A] |
| Settings & Overlays | Tree, radio group, sticky footer, non-modal drawer, `role="alertdialog"` | 2.1.2 [A] · 2.4.3 [A] · 2.4.11 [AA] · 4.1.2 [A] |

Each scenario owns its Challenge, Enterprise Context, arcs, report contracts, and QA checklist. Under the wireframe, each scenario's `caption` (one 12–15 word line combining challenge and context) renders directly below the scenario tabs; `challenge` and `context` stay separate fields for the handoff report. The wireframe theme icon sits at the right edge of the scenario tabs row. Scenarios with `overlayStates` get the **Overlay State** control in their wireframe header. It is a host control positioned over `[data-tm-slot="overlay-state"]`, it stays operable in both modes, and changing it is browsing, not a modification.

## 4. Accessibility of Tab Map itself (dogfood WCAG 2.2 AA)

- **Focus.** Every host control gets `outline: 2px solid var(--tm-accent-solid); outline-offset: 2px` on `:focus-visible`, meeting the 2.4.13 benchmark at ≥3:1 in light and dark mode. Never remove the ring without replacing it.
- **Semantics.** Use these patterns:
  - Scenarios: `role="tablist"` / `role="tab"` / `aria-selected`, roving `tabindex="0/-1"`, `←` / `→` wrapping, and `Home` / `End`. The whole switcher is 1 Tab stop.
  - Segmented controls (Overlay State): `role="radiogroup"` / `role="radio"` / `aria-checked`, with roving `tabindex` on the checked radio. Arrow keys, `Home` and `End` move focus and check the radio. Never mix in `aria-pressed`.
  - `Show mistakes` (`#tm-broken`): a single `role="switch"` that flips the whole spec between Accessible (default, the prescriptive answer) and Broken (the common-mistakes comparison). It lives in a quiet footer at the bottom of the rail (`.tm-rail-foot`, below the scrolling stop list), beside the muted prompt "What if the markup is wrong?", so the worst case is available but never prominent. The footer note (`#tm-mistakes-note`, the switch's `aria-describedby`) is `hidden` while off, so the footer is a single quiet row. When on it appears above the switch row: a short measured lead (`38 Tab presses instead of 24, and vague or missing names. Fails WCAG 2.2 A / AA:`), then each `broken.failing` rule as a rose code tag with its plain-language meaning. Above `1180px` the rail fills the canvas row (`height: 0; min-height: min(100%, 100vh - 32px)`), so the footer's bottom edge is fixed and the note grows upward into the stop list. The switch never moves under the pointer. While on, the top caption and status tags stay quiet so the explanation is said once, in the footer. When checked its track and label turn rose.
  - Focus Overlay (`Overlay`, `O`), `Paths` (`P`), `Show all numbers` (`N`), `Show landmarks` (`L`), `Highlight non-tabbable items` (`H`), and per-widget roving toggles: `role="switch"` / `aria-checked`. Overlay, Paths and Show all numbers default on; landmarks and highlighting default off. The canvas toolbar holds only `Overlay`, `Paths` and a `Display options` disclosure on the left (borderless switches with a hover tint), and Back and Next on the right, all on one row.
  - `Display options` (`#tm-display-btn`, visible label and accessible name): a disclosure button with `aria-expanded` / `aria-controls` opening `#tm-display-panel` (`role="group"`, `aria-label="Display options"`), a hairline popover (8px inset, `--tm-radius-lg`, menu-style 36px rows with 12px side padding and the hint right-aligned) holding Show all numbers, Show landmarks and Highlight non-tabbable items. It is not a `role="menu"`. `Esc` closes it and returns focus to the button (handled before the `Test live` Esc logic when focus is inside it); outside pointer presses and focus moving elsewhere close it without moving focus. Every view toggle has a single-letter shortcut, a matching `aria-keyshortcuts`, and an `aria-hidden` hint (`.tm-switch-hint`). Hints are quiet keycaps: 18px square-ish, a faint `--tm-line` hairline, no fill, muted mono text, right-aligned in the popover. Keep this consistent: never give one toggle a hint without the others. Shortcuts work while the popover is closed. `Highlight non-tabbable items` appends only defect counts (such as `2 tabbable`) in rose; the full count stays in its accessible name.
  - Dark mode and the wireframe theme: `<button type="button" aria-pressed>`. The wireframe theme is a sun/moon icon at the right edge of the scenario tabs row under the wireframe.
  - Drawers: `aria-expanded` / `aria-controls`.
- **Host landmarks (2.4.1).** The page has exactly one of each: `<header>`, `<main id="tm-main" tabindex="-1">`, `<section aria-label="Wireframe stage">`, `<aside aria-label="Keyboard focus sequence and engineering handoff">`, and `<footer id="tm-about" tabindex="-1" aria-labelledby="tm-about-heading">` (the only `contentinfo`). `Skip to workspace` is the first focusable element. It is visually hidden until focused and moves real focus to `#tm-main`. `About` moves focus to `#tm-about`. Both jumps scroll smoothly only under `prefers-reduced-motion: no-preference`.
- **Decorative graphics.** Every `<svg>` (the Focus Overlay layer, icons, and wireframe icons) carries `aria-hidden="true" focusable="false"`.
- **Host isolation (2.4.3).** In `Annotate`, no mock control sits in the host Tab sequence:
  - `holdWire()` sets `tabindex="-1"` on every mock focusable and parks the authored value in `data-tm-hold` (`""` means no attribute).
  - The wireframe gets `aria-hidden="true"`, because the Focus Sequence rail is its accessible equivalent.
  - Mouse presses on the mock are `preventDefault`ed so they never focus it.
  - Never use `inert` here, because stage hover and click spotlighting must keep working.
  - The sequence model reads tabindex only through `tiAttr()` / `setTi()`, so counts are identical in both modes. CSS that matches authored tabindex must also match `[data-tm-hold="…"]`.
- **Live entry and exit.** The toolbar has no mode control; the stage stays in `Annotate`, and Back / Next walk the sequence. Entering `Test live` moves focus to Stop 1, or to the open overlay's `data-tm-initial`, and announces it. Exiting, by the second `Esc` or any exit that would strand focus inside the wireframe, returns focus to the Overlay switch.
- **No nested interactive elements (4.1.2).** Sequence cards are `<li>` elements. The spec trigger (`aria-expanded` / `aria-controls`) sits beside the label, and the roving switch lives in the drawer. The sequence follows the rendered DOM, so cards have no reorder controls.
- **Rail summary.** Under the `Keyboard focus sequence` heading, one quiet 12px line (`#tm-rail-sum`) is measured from the rendered stops: a position (`24 Tab stops` at rest, `Stop 12 of 24` while a stop is hovered, selected or live), set in the same type and 8px gap as a card's second line (12px UI font, `--tm-ink-2`, tabular numbers), then a quiet `?` button (`#tm-sum-btn`, `button.tm-help`, always visible, a 16px target with a 12px `--tm-muted` glyph that turns `--tm-accent-text` on hover (as do all icon buttons) and no hover border, clear of other targets so it passes the 2.5.8 spacing exception, `aria-expanded` / `aria-controls`, `aria-label="Stops by pattern"`). Its panel (`#tm-sum-pop`) lists the per-pattern breakdown (`12 links`, `5 buttons` …) with 6px `-solid` dots matching the card tag colours. It opens on hover (a 4px padding bridge keeps it open while the pointer moves onto it) or on click / `Enter`, and meets WCAG 1.4.13: `Esc` dismisses it without moving the pointer or focus, and it stays dismissed until the pointer or focus leaves. Outside presses and focus leaving close it. The summary is not a live region.
- **Rail card detail.** Every card shows two lines at rest: badge, label, a right-aligned hairline pattern tag tinted by group, then its keycaps and a short plain-language note. All cards keep the same height, and hover only tints the row. Rail number badges rest as hairline outlines with muted numbers (rose outline for issues) and take the filled gradient badge only on hover, focus, selection, or the active step, mirroring the canvas micro-dots. The expanded drawer is the Selected Stop inspector and holds at most three rows: **Screen reader name** (the announced name plus a quiet source tag; a description line appears only when one exists or is broken), **Keyboard keys** (key names rendered as keycaps), and **WCAG standard** (**APG pattern** when the stop cites only APG;the catalog's `plain` meaning first, then `WCAG x.x.x [L] · Name`), which becomes **Fix** with its rose tag when the stop has an issue. The drawer is responsive through a container query on `#tm-seq-wrap`: each label stacks above its value by default, and labels sit in a 152px column only when the container is at least 440px wide. Rows are separated by a `1px` `--tm-line` hairline with 12px padding; labels are 12px muted and values 13px ink, and the WCAG code sits on its own muted line under the plain meaning (the rail stacks full width below 1180px). Values wrap inside the drawer (`overflow-wrap: anywhere`, tags `white-space: normal`), so nothing spills past the drawer edge. Composites add only the roving switch below. Markup, selector, focus rules and guardrails live in the copied handoff, not the drawer.
- **Plain language first.** Inspector copy leads with wording a non-specialist understands, followed by the exact technical term. Each technical row label carries a `?` disclosure (`button.tm-help`, `aria-expanded` / `aria-controls`, `aria-label="Explain <row>"`) that opens a short inline explanation (`.tm-help-text`). On hover-capable devices the `?` rests at `opacity: 0` and appears on row hover, `:focus-visible`, or while expanded; it never leaves the Tab order or shifts layout. Never use hover-only tooltips for these explanations.
- **Focus not obscured (2.4.11 / 2.4.12).** The rail scroller uses `scroll-padding-block` and cards use `scroll-margin-block`, so a focused card never sits under the rail header or the scroller edge.
- **Shortcuts.** `O`, `P`, `N`, `L`, and `H` are ignored inside `input`, `textarea`, `select`, and `[contenteditable]` (including mock `Search` and `Title` fields in `Test live`), and when Ctrl, Meta, or Alt is held (2.1.4).
- **No traps.** In `Test live`, `Esc` is strictly two-step. The first press closes the open menu, tooltip, drawer or dialog and returns focus to its trigger. The next press exits. A Broken overlay that ignores `Esc` is reported as a 2.1.2 trap, and the next press still exits. Clicking outside the stage also exits.
- **Motion.** Transitions and smooth scrolling exist only under `prefers-reduced-motion: no-preference`.
- **Announcements.** Use the single visually hidden polite live region (`#tm-sr-status`, `role="status"`, `aria-atomic="true"`) for host state changes: scenario switch, `Show mistakes` on / off with the compliance status, Focus Overlay, Paths, Landmarks, Highlight non-tabbable items, theme, wireframe theme, roving, Show all numbers, copy (`Copied handoff Markdown`), Overlay State, and entering or exiting `Test live`.
- **No Reset control.** Every setting is a direct toggle that is undone by toggling it again, so the top bar holds only `About` and the theme button. Do not add a global reset.

## 5. Visual craft

Aim for the calm restraint of a senior design-systems tool, not a generic prototype.

1. **Zero-shadow hierarchy.** Separate surfaces only with `1px` hairlines (`--tm-line`, `--tm-line-2`) and neutral steps (`--tm-bg`, `--tm-surface`, `--tm-surface-2`). No drop shadows, neon, or glassmorphism, and no emojis. The only gradient is the slight vertical shade on number badges. The stage uses the recessed `--tm-canvas-bg` so the wireframe frame sits clearly inside it. The canvas is the focal surface (`--tm-surface`, `--tm-line-2` border); the rail steps back (transparent fill, `--tm-line` border).
2. **8px rhythm.** Spacing uses only `4 / 8 / 12 / 16 / 24 / 32px`. Controls are `32–36px` high (inner segmented buttons 28px). Never 48px+ buttons.
3. **Typography.** UI: `Inter, -apple-system, BlinkMacSystemFont, sans-serif`. Use 14px body, 12px micro-labels, 600 headings, 500 controls, and 400 muted text. Use `ui-monospace, SFMono-Regular, Menlo, monospace` with `tabular-nums` only for ARIA and DOM snippets, keycaps, WCAG codes, and counters.
4. **Two-tier semantic palette** (accent, emerald, amber, rose) in light and dark:
   - `-solid` for 6px dots, SVG strokes, and focus rings.
   - `-text` for AA-legible text.
   - `-soft` for 4–6% fills, used only on hover, selection, or spotlight. Never on resting panels.
5. **Pill restraint.** Pattern labels are 12px tags with a 1px `currentColor` hairline and no fill, tinted by group (links accent, buttons emerald, menus amber, fields muted, widgets accent). WCAG codes and naming tags are monospace micro-tags. `<kbd>` caps are 20px high with 11px mono text and a hairline border. Avoid boxes inside boxes.
6. **Zero layout shift.** Icon buttons in cards keep `border: 1px solid transparent` at rest and reveal on hover or `:focus-within`. Hover never changes a card's height. `Copy handoff` swaps text in a fixed-width grid cell.
7. **Icons.** Use an icon only where it earns its place: 14×14 inline SVG, `stroke="currentColor"`, `stroke-width="1.6"`, `aria-hidden="true"`.
8. **Focus Overlay.**
   - `Show all numbers` is on by default, so every stop shows its numbered badge. With it off, resting stops are 8px micro-dots (accent, or rose for issues) with a 1.5px surface halo and no number. Full numbered badges show on Stop 1, the active (hovered or selected) stop, and the next stop. `Show all numbers` shows every badge. Placement always uses the full badge footprint, so revealing a badge never moves a dot, a path, or another badge.
   - Badges are 22px circles for a single digit and 30×22 pills for two digits, with 11px tabular numbers, a slight vertical accent (or rose) gradient, and a 1.5px surface halo. Most of the badge hangs outside the corner and about 6px stays on the control. Neighbouring badges keep a 4px gap. Try top-left, top-right, bottom-left, then bottom-right (wrappers that contain other stops start top-right), and take the first corner that clears both rendered wireframe text and other badges. Never cover control text.
   - Connector paths are cubic curves whose tangents follow the dominant axis, so they leave and enter badges orthogonally. At rest they are dotted `1px` `--tm-muted` hairlines at 45% opacity with small muted arrowheads. The active stop's outgoing segment turns solid accent at `1.5px` and full opacity. The `Paths` switch hides every connector and leaves badges in place.
   - The active badge and the next stop's badge get a ring that pulses slowly under `prefers-reduced-motion: no-preference`. Under `reduce` the ring is static.
   - The overlay redraws on `ResizeObserver` (stage and wireframe), window resize, and `document.fonts.ready`.
   - Composite frames are `1px` dashed with the element's radius plus a 2px outward offset. They are transparent at rest and get a soft fill only when active.
   - Arcs are `1px` hairlines with 11px mono labels: a solid trap loop, a dotted `Esc ↩` return, a dashed rose leak, a pass-through marker for non-trapping drawers, and a dashed scroll-padding line labelled below its scroller. Arcs starting inside an inert background are not drawn.
   - Pointer-only controls get a dashed rose frame and no badge.
   - Spotlighting dims badges and arcs to `0.35` and resting paths to `0.2`. The active outgoing path, the active and next badges, and arcs that touch the active stop stay at full opacity.
   - Hovering, focusing, or switching on `Highlight non-tabbable items` gives each correctly excluded element a `1px` dotted `--tm-muted` outline and a muted 10px mono `No stop` cue (wrongly tabbable ones get a dashed rose outline instead). The cue layer (`#tm-svg-cues`) stays visible when the Focus Overlay is off.
9. **Spec sheet footer.** The page ends with one `<footer class="tm-about" id="tm-about">`: a single `1px` `--tm-line` top hairline, no box or fill, `padding: 24px 0 32px`, and nothing below it. It is a 42 / 58 grid (`gap: 48px`) that stacks below `760px`. Left: the uppercase `What is Tab Map?` eyebrow (`h2#tm-about-heading`) and two short plain-English paragraphs, the first naming the tool. Each is a `p.tm-about-copy` with an 8px gap, wraps freely within its column, and has no fixed measure. Right: a `<dl class="tm-spec-sheet">` with four rows (`How to use`, `Standards`, `Shortcuts`, `Built with`): 12px muted `<dt>` in a 96px column with no colons, 13px `--tm-ink-2` `<dd>`, 8px rhythm, and `1px` hairlines between rows. `Shortcuts` lists only keys wired in `app.js` (`O`, `P`, `N`, `L`, `H`, `Esc`) as quiet hairline keycaps; keep it in sync when shortcuts change. The drawer's WCAG help text carries the A / AA / AAA / APG level key. No brand, personal, or other-tool references. The wireframe stage keeps a fixed height, so switching scenarios does not move the page.
10. **Say it once.** Never duplicate legends, metrics, or explanatory copy across panels.

## 6. Content rules

- No personal URLs, domains, personal names, brand names, hosting or platform names, references to other tools or repositories, or local machine paths in any file, including comments, meta tags, and scenario fixtures. The top bar label is plain, non-linked muted text. The only external links allowed are standards references (W3C, WebAIM) in `README.md`.
- Scenario fixtures use generic, invented product and team names (`Ops Console`, `Review Desk`, `Release board`).
- Write copy in plain English. Copy strings in data may use `backticks`; the engine renders them as `<code>`.
- Include the honesty note on every grid spec: "Use role=\"grid\" only for interactive cell/row workflows; use a native <table> for read-only data."
