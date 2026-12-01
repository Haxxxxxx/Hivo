# Hivo UI: conventions

Hivo is a desktop app for a rap crew's music projects: songs move through stages (Creation → Production → Prep → Release → Promotion), get mixdowns, stems and a Launch Kit for release. The look is **System 02, "built like a rack unit"**: hardware panels, engraved labels and LED status for structure; loud condensed type and one orange for attitude. Dark, dense, music-first.

## Wrap everything in `Theme`

Every component is designed for the app's chassis (`#0D0D0C`, body text `#C9C5BB`, IBM Plex Sans 14px). Without `Theme`, text is light on white and invisible.

```jsx
<Theme padded>
  <Card title="Coming out">
    <SongLines items={[{ id: "1", title: "Night Run", sub: "Ana feat. Ben", right: "2026-11-13" }]} onOpen={() => {}} />
  </Card>
</Theme>
```

## Principles

1. **Engraved, not tinted.** Labels are small mono caps (`engrave`). No pastel `/15` pills: status is a lit LED (`StatusDot`) next to a word.
2. **One loud voice.** Orange (`hot`) only for the main action, "needs you" and active LEDs. Selection is cream on black, never orange.
3. **Solid surfaces.** Warm greys, not white-alpha layers. 4px corners, hard 1px rules, heavy 3px section rules.
4. **Provenance by shape.** Detected, Suggested, AI draft, Edited, Needs you differ by fill and border style, not just hue (`SourceBadge`). AI has no special colour.

## Styling idiom: Tailwind utility classes with theme tokens

Components are styled with Tailwind classes. `styles.css` holds the classes the app already uses, and only those exist; reuse this vocabulary for layout glue instead of inventing classes:

| Role | Classes |
|---|---|
| Surfaces | `bg-chassis` (#0D0D0C app), `bg-panel` (#161614 cards), `bg-raised` (#1F1F1C hover, modal) |
| Panel | `rounded border border-rule bg-panel p-5 shadow-panel` |
| Rules | `border-rule` (#2C2B27), `border-rule-strong` (#3D3C37), `divide-rule` |
| Ink | `text-cream` (#F2EFE8 values, selected), `text-body` (#C9C5BB prose), `text-engrave` (#8D897F labels) |
| Engraved label | `engrave` export = `font-mono text-[10.5px] uppercase tracking-[0.14em] text-engrave` |
| Signal | `bg-hot`/`text-hot` (#FF5A1F) for the main action and "needs you". LED colours ok #3DDC84, warn #FFC233, missing #FF4040: pass the hex to `StatusDot`. As classes: `text-ok`, `bg-ok`, `text-warn`, `bg-warn`, `border-warn`, `text-missing`, `bg-missing`, `border-missing` (no `border-ok`) |
| Type | `font-display` (Barlow Condensed: titles in caps, buttons, big figures), `font-sans` (IBM Plex Sans), `font-mono` (IBM Plex Mono: labels, data, BPM, dates) |
| Selected | `bg-cream text-chassis` |
| Numbers | `font-display text-4xl font-semibold tabular-nums text-cream` for figures, `font-mono tabular-nums` in columns |

Class-string exports for native elements: `btn` (secondary), `btnPrimary`, `btnQuiet` (Cancel), `input` (recessed field), `engrave`, `sectionLabel`. Prefer the components `Button` (`variant="primary"` for the one main action per screen, `"quiet"` for Cancel) and `Input`.

Song stage colors are one blue ramp, dark → light (use with `StatusDot`, never color alone, always with the stage name): Unsorted `#5B5B63`, Creation `#1C5CAB`, Production `#2A78D6`, Prep `#5598E7`, Release `#86B6EF`, Promotion `#B7D3F6`. Blue means "stage" only: charts stay neutral (cream → grey).

## Building blocks

- Brand: `LogoMark` (the Hivo hive cell with a lit LED; `tone="light"` on cream) and `Wordmark` ("Hiv" + the cell as the "o").
- Layout and numbers: `Card` (engraved title + optional `action`), `StatTile`, `HeroStat`, `Stat`, `Meter` (segmented LED bar), `Section`, `Fact` (inside a `<dl>`).
- Controls: `Button`, `Input`, `Chip` (filter, cream when selected), `Toggle` (LED switch), `StatusSelect` (stage picker), `TagEditor`, `ConfirmButton` (two-click destructive, arms red), `Modal`.
- Music: `StatusDot` (LED), `MixdownBadge` (LED + Mix current / Mix outdated / No mixdown), `SongLines`, `FileRow`, `Avatar` (initials key).
- Launch Kit: `FieldRow` (one release field with source badge, note, editor, checks, AI review), `SourceBadge`, `KitStatus`, `CheckLine`, `AiLine` (dashed panel).

## Where the truth lives

Read `styles.css` (and its `@import`s) before styling, and each component's `README.md` and `.d.ts` for its props. Every value a `FieldRow` shows says where it came from (Detected, Suggested, AI draft, Edited, Needs you): keep that provenance visible in any redesign.

## Language

Every visible word in the components comes in English and French. They follow the viewer's browser: French when it prefers `fr`, else English (the app pins it from Settings → Language). Leave room for the French, which runs longer: "Mix current" is "Mix à jour", "Needs you" is "À compléter", "2 need you · 1 to check" is "2 à compléter · 1 à vérifier".

## Not synced

Synced from the app's code at `main@d16fa20` (`src/ui`, `src/theme.css`, the compiled app stylesheet). Not carried: the screens built from these components (Dashboard, Launch Kit, Library…), which read app stores; previews still show the October examples (no card yet for `KitStatus` with `onJump`).

# FLManagerUI (fl-manager-ui@0.1.0)

This design system is the published fl-manager-ui React library, bundled as a single
browser global. All 29 components are the real upstream code.

## Where things are

- `components/bundle.js` — the whole-DS bundle; loads every component to `window.FLManagerUI`. First line is a `/* @ds-bundle: … */` metadata header. React 19 (React and ReactDOM in one file) is `components/lib/react.js`.
- `styles.css` — the single stylesheet entry: it `@import`s the fonts, the tokens (`tokens.css`) and component styles (`components/bundle.css`). Link this one file.
- `components/<Name>/README.md` (example JSX + variants), `<Name>.d.ts` (types), `preview.html` (variant grid). All types together: `components/index.d.ts`.
- `tokens.json` — the brand's CSS custom properties, names verbatim from upstream; `tokens.css` is compiled from it.
- `fonts/` — `@font-face` files + `fonts.css` (when the package ships fonts).

For a specific component, `read_file("components/<Name>/README.md")`.

## Loading

Add these two lines to your page once (React must be on the page first):

```html
<link rel="stylesheet" href="styles.css">
<script src="components/bundle.js"></script>
```

Components are then available at `window.FLManagerUI.*`. Mount into a dedicated child node (e.g. `<div id="ds-root">`), not the host page's own React root, so the two trees don't collide:

```jsx
const { AiLine } = window.FLManagerUI;
ReactDOM.createRoot(document.getElementById('ds-root')).render(<AiLine />);
```

Wrap the tree in the provider — most components read theme/i18n from context:

```jsx
<Theme padded={true}>{children}</Theme>
```

## Tokens

149 CSS custom properties from fl-manager-ui. Names are
preserved verbatim from upstream. The brand colours, font stacks, spacing step, radii and container widths live in `tokens.json` (compiled to `tokens.css`); the rest stay declared inside `components/bundle.css`.

- **color** (65): `--tw-border-spacing-x`, `--tw-border-spacing-y`, `--tw-border-style`, …
- **spacing** (5): `--tw-space-y-reverse`, `--tw-inset-shadow`, `--tw-inset-shadow-alpha`, …
- **typography** (13): `--tw-font-weight`, `--tw-tracking`, `--font-sans`, …
- **radius** (5): `--radius-sm`, `--radius-md`, `--radius-lg`, …
- **shadow** (7): `--tw-shadow`, `--tw-shadow-alpha`, `--tw-ring-shadow`, …
- **other** (54): `--tw-translate-x`, `--tw-translate-y`, `--tw-translate-z`, …

## Components

### general
- `AiLine` — The AI reviewer's verdict on a field, with its suggestion and a Use button.
- `Avatar` — Initials on a small square key.
- `Button` — The app's button. Secondary (outlined) by default primary for the one main action on a screen quiet for Cancel.
- `Card` — A panel with an engraved title. action sits at the right of the title row.
- `CheckLine` — A warning (amber LED) or missing-answer (red LED) line; the LED is labelled "To check" / "Missing" for screen readers.
- `Chip` — Filter chip. Selected is cream on black, never orange.
- `ConfirmButton` — Two-step button for anything destructive: first click arms, second acts. Disarms after a few seconds, never while focused; the armed state is announced.
- `Fact` — Definition-list label/value (use inside a dl).
- `FieldRow` — One Launch Kit field: label, source badge, note, editor, checks and AI review.
- `FileRow` — One file location: icon, label, detail and a Show-in-folder button on hover or keyboard focus.
- `HeroStat` — Compact figure over an engraved label, for a row of hero figures.
- `Input` — Text input with the app's recessed field styling.
- `KitStatus` — Launch Kit readiness: how many fields need you, or reviewed/ready.
- `LogoMark` — The Hivo mark: one hive cell with a lit LED (a song that's live).
- `Meter` — Label, value/total and a segmented LED bar (green when complete).
- `MixdownBadge` — Whether the newest mixdown is current, outdated, or missing: an LED and
- `Modal` — A titled dialog: keeps the focus inside, Escape closes the top one only, the focus goes back where it was.
- `ResizeHandle` — The grab edge of a side panel: drag, arrow-key nudge, double-click to reset. A real `role="separator"` with live `aria-valuenow`; pair it with the `useResizablePanel` hook.
- `Section` — Labelled block inside a side panel.
- `SongLines` — Clickable list of songs: title, optional sub-label, right-aligned value.
- `SourceBadge` — The source badge for one Launch Kit field.
- `Stat` — Boxed label/value pair.
- `StatTile` — Big figure with an icon and an engraved label.
- `StatusDot` — A lit LED; `glow={false}` for an unlit or dense one. Pass `label` when no word sits next to it.
- `StatusSelect` — LED + stage name (never color alone), backed by a native select.
- `TagEditor`
- `Theme` — The app's chassis: background, text color and font (the same values as
- `Toggle` — On/off switch with an LED: lit orange when on.
- `Wordmark` — The wordmark: Hiv in Oswald with the hive cell standing in for the

## Song stage tokens

The stage ramp is in `tokens.json` as `stage-unsorted` … `stage-promotion`, with the same hex values as above.
