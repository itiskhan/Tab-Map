# Tab Map

Tab Map is a static, zero-dependency accessibility handoff utility. It maps and tests keyboard navigation for dense enterprise screens, shows the accessible spec by default, and can switch to a `Show mistakes` comparison that measures what a broken build costs (extra Tab presses, missing names, failing WCAG rules). `Copy handoff` exports a ticket-ready Markdown engineering spec.

Guidance is based on WCAG 2.2, the [W3C WAI-ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/) (APG), and [WebAIM Keyboard Accessibility](https://webaim.org/techniques/keyboard/).

| Level | Criteria |
|---|---|
| A | 2.1.1 · 2.1.2 · 2.1.4 · 2.4.1 · 2.4.3 · 3.2.1 · 4.1.2 |
| AA | 2.4.7 · 2.4.11 · 2.5.7 |
| AAA | 2.4.12 · 2.4.13 (benchmark) |
| APG | Composite widget patterns such as roving `tabindex`. Usability guidance, not a WCAG level. |

## Files

| File | Role |
|---|---|
| `index.html` | App shell: header, wireframe canvas, Focus Sequence rail, and spec sheet footer. Loads the other files with relative paths. |
| `styles.css` | All styles, scoped under `.tm-` classes, with light and dark tokens and an independent wireframe theme. |
| `scenarios-data.js` | Scenario data (`window.TabMapData`): WCAG catalog, wireframe markup, stops, Broken issues, and QA checklists. |
| `app.js` | Engine: Tab sequence model, Focus Overlay, rail, compliance evaluator, live keyboard test, and Markdown report. |
| `README.md` | This file. |
| `AGENTS.md` | Architecture, visual, accessibility, and content conventions. Read before editing. |

## Run locally

No install or build step. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`. `Copy handoff` uses the Clipboard API on `localhost` and HTTPS, and falls back to a hidden `<textarea>` elsewhere.

## Deploy

Upload only the four web files, in the same directory, to any static host:

```
index.html
styles.css
scenarios-data.js
app.js
```

## Keyboard shortcuts

`O` Overlay · `P` Paths · `N` Show all numbers · `L` Show landmarks · `H` Highlight non-tabbable items · `Esc` close, then exit `Test live`. Single-letter shortcuts are ignored while typing in a field or when Ctrl, Meta, or Alt is held (WCAG 2.1.4).

## Adding scenarios

Append an object to `scenarios` in `scenarios-data.js`, following the schema in that file's header comment. Tab stops are derived from the rendered DOM, so a scenario needs only markup that follows the `data-tm-*` contract plus a `stops` entry for each `data-tm-stop` key.
