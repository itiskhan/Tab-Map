# Tab Map

Tab Map demonstrates how complex apps work without a mouse. It’s built to give engineers a clear keyboard and screen reader spec before code is written.

Four illustrative enterprise layouts (`Operations Dashboard`, `Master-Detail Triage`, `Workflow Board`, and `Settings & Overlays`) map real browser Tab order directly from the rendered DOM, check accessible names and ARIA contracts, compare compliant patterns against a `Show mistakes` view, and export a ticket-ready Markdown handoff spec—with zero dependencies.

## Try it (10 seconds)

Open the live utility at **[tab-map.saadnama.com](https://tab-map.saadnama.com/)**:

1. **Pick an example screen** to see its numbered Focus Overlay and dotted Tab paths.
2. **Step through stops** with **Back / Next** (or tap any numbered badge) to inspect keys, accessible names, and ARIA/DOM specs.
3. **Toggle `Show mistakes`** at the bottom of the rail to see what broken markup costs (extra Tab stops, missing labels, focus traps, or obscured focus).
4. **Click `Copy handoff`** to copy a structured Markdown engineering spec ready to paste into Jira or GitHub.

## Scope & standards coverage

Tab Map focuses on aligning designers and engineers on keyboard architecture before code is written (it uses illustrative screens rather than crawling live external URLs).

| Level | Criteria |
|---|---|
| A | 2.1.1 · 2.1.2 · 2.1.4 · 2.4.1 · 2.4.3 · 3.2.1 · 4.1.2 |
| AA | 2.4.7 · 2.4.11 · 2.5.7 |
| AAA | 2.4.12 · 2.4.13 (benchmark) |
| APG | Composite widget patterns such as roving `tabindex`. Usability guidance, not a WCAG level. |

## Architecture (4 deployed files)

Vanilla HTML, CSS, and JavaScript only—no frameworks, bundlers, external fonts, or runtime dependencies. All icons and diagrams are inline SVG.

| File | Role |
|---|---|
| `index.html` | App shell: header, wireframe canvas, Focus Sequence rail, and `#tm-about` guide (focus-order primer, visual best-practice diagrams, FAQ, and standards links). |
| `styles.css` | All styles, scoped under `.tm-` classes, using Light/Dark semantic tokens and an independent wireframe theme. |
| `scenarios-data.js` | Scenario definitions (`window.TabMapData`): WCAG catalog, wireframe markup, stops, Broken issues, and QA checklists. |
| `app.js` | Engine: DOM-derived Tab sequence model, scale-locked Focus Overlay, rail, mobile walkthrough, compliance evaluator, and Markdown handoff generator. |
| `README.md` | This file. |
| `AGENTS.md` | Architecture, visual, accessibility, and content conventions. Read before editing. |

## Run locally & deploy

No install or build step. Open `index.html` in a browser, or serve the folder locally:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. `Copy handoff` uses the Clipboard API on `localhost` and HTTPS, and falls back to a hidden `<textarea>` elsewhere.

To deploy to any static host, upload only the four web files side by side in one directory:

```text
index.html
styles.css
scenarios-data.js
app.js
```

## Keyboard shortcuts

`O` Overlay · `P` Paths · `N` Show all numbers · `L` Show landmarks · `H` Highlight non-tabbable items · `Esc` close, then exit `Test live`. Single-letter shortcuts are ignored while typing in a field or when Ctrl, Meta, or Alt is held (WCAG 2.1.4).

## Adding scenarios

Append an object to `scenarios` in `scenarios-data.js`, following the schema in that file's header comment. Tab stops are derived from the rendered DOM, so a scenario needs only markup following the `data-tm-*` contract plus a `stops` entry for each `data-tm-stop` key.

## Standards & further reading

- **WCAG 2.2** — [Understanding 2.4.3: Focus Order](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html) — Preserving meaning and operability in focus sequences.
- **WCAG 2.2** — [Understanding 2.1.1: Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html) — Making all functionality operable through a keyboard interface.
- **WCAG 2.2** — [Understanding 2.1.2: No Keyboard Trap](https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html) — Ensuring users can always move focus away from modals and widgets.
- **APG** — [WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/) — Canonical keyboard patterns for tabs, dialogs, menus, and grids.
- **W3C** — [Keyboard Compatibility Overview](https://www.w3.org/WAI/perspective-videos/keyboard/) — Short, plain-English introduction to keyboard navigation.
- **UK GOV** — [Home Office User-Centred Design Manual: Focus](https://design.homeoffice.gov.uk/accessibility/interactivity/keyboard/focus) — Practical UK public-sector guidance on focus order and visibility.
- **BBC** — [BBC Accessibility for Products](https://www.bbc.co.uk/accessibility/forproducts/) — Product-level accessibility guidelines across web, mobile, and TV.
