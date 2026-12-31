# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - Unreleased

### Added

- Real refraction in Safari and Firefox: the `backdrop` option takes an image, video or canvas and bends it with WebGL, using the same maps as the Chrome version
- `renderer` option to force `'svg'`, `'webgl'` or `'blur'`
- `dispersion` option for colour fringing at the rim, in both renderers
- `createLiquidCard()`, `createLiquidDialog()`, `createLiquidTabs()` and `createLiquidNavbar()`, with React components for each
- shadcn registry: all 19 components, up from three
- `init()` reads `data-liquid-card`, `data-liquid-dialog` and `data-liquid-navbar`, plus `data-backdrop`, `data-renderer` and `data-dispersion`

### Changed

- The shadcn button, slider and switch now build on the React package and share its props. Files already copied into a project are not affected
- **Breaking:** the unused `.lg-clone` and `.lg-clone-world` elements and their CSS are gone
- **Breaking:** where the SVG filter is not used, its `<svg>` is no longer added to the element
- Browsers that only show the blur no longer compute refraction maps

### Fixed

- Controlled React inputs keep the caret in place when the parent changes the text

## [1.3.0] - 2026-12-31

### Added

- `@avenra/liquid-glass/react`: React components for all 15 factories, with controlled and uncontrolled values, `ref`, `handleRef`, StrictMode and server rendering support
- Form support: `name`, `required` and `disabled` options, form reset, and `id` for the inner field of input, textarea, select and file upload
- `disabled` property on the handle of every interactive component
- Keyboard control for switch, slider, dial and date picker, and ARIA roles and states for every component
- `ariaLabel` option
- `data-lg-theme="light"`, `"dark"` and `"auto"`, plus the `--lg-fg`, `--lg-popup`, `--lg-well` and `--lg-focus` properties
- Visible keyboard focus rings
- `init()` reads `data-name`, `data-required`, `data-disabled`, `data-id`, `data-aria-label` and `data-autocomplete`

### Changed

- Arrow keys in a radio group now select the option they move to, as native radio buttons do
- `--lg-tint`, `--lg-border` and the `--lg-shadow-*` properties now take effect. Their defaults changed to "off", so nothing looks different unless you set them
- Components jump to their end state when the system asks for reduced motion

### Fixed

- Animations no longer run twice as fast on 120 Hz screens
- The date picker reopens on the selected month
- Dropped files respect `accept` and `multiple`, and are submitted with the form
- Tooltips can be dismissed with Escape
- Input, select, textarea, date picker and tooltip have rounded corners in CSS too, so tints and borders follow the glass shape
- README option tables render correctly

## [1.2.1] - 2026-12-31

### Fixed

- `destroy()` now removes everything each component injected and resets its inline styles. This also fixes the React switch and slider not responding under `StrictMode`
- `init()` reads `data-min`, `data-max` and `data-value` as numbers for slider, dial and progress, and leaves them untouched elsewhere. Previously a slider with `data-min="0"` started at its maximum, text such as `"2025 Main St"` became `2025`, and date pickers with a preset date failed to render
- `init()` can initialise an element again after its handle was destroyed
- Refraction now works on pill shapes (`border-radius: 9999px`), percentage radii and square corners
- Native ESM imports work on every supported Node version (new `dist/liquid-glass.mjs` entry)
- TypeScript resolves `@avenra/liquid-glass/styles`
- shadcn registry items now install `@avenra/liquid-glass` automatically
- Focus/open spring now plays on input, textarea, select, file upload and date picker
- Slider: clicking the track moves the thumb, and decimal steps no longer produce values like `0.30000000000000004`
- Setting `dial.angle` turns the knob
- Cursor orb grows only over interactive elements, instead of staying enlarged after entering the container
- Text and other content inside `createLiquidGlass()` elements stays sharp instead of being refracted by its own glass
- Cursor orb is centred on the pointer whatever the container's layout
- Dial keeps its glass effect while turned
- Buttons no longer block touch scrolling
- Slider and dial no longer get stuck when the browser cancels a touch drag

## [1.2.0] - 2026-06-15

### Added

- `createLiquidTextarea()` — auto-resizing glass textarea with `focus`, `blur`, `input`, and `change` events
- `createLiquidSelect()` — native `<select>` with glass skin and spring-animated chevron
- `createLiquidCheckbox()` — spring-animated glass checkmark, keyboard-accessible
- `createLiquidRadio()` — exclusive radio group with spring-animated selection dot and roving-tabindex keyboard navigation
- `createLiquidFileUpload()` — glass dropzone with click-to-browse, drag-and-drop (`dragenter`/`drop`), and spring scale-up on hover
- `createLiquidDatePicker()` — glass trigger that opens a spring-animated calendar popup; closes on outside click
- `data-liquid-textarea`, `data-liquid-select`, `data-liquid-checkbox`, `data-liquid-radio`, `data-liquid-file-upload`, `data-liquid-datepicker` attributes for zero-JS auto-init via `init()`

### Fixed

- `rebuild()` in `core.ts` now updates `feImage` `width`/`height` attributes on resize, so the displacement map always covers the full element (previously the glass border stayed at its initial size when the element grew)
- Textarea auto-resize now correctly sets both the `<textarea>` and the wrapper element height on each input event

## [1.1.0] - 2026-06-07

### Added

- shadcn/ui component registry integration — Button and Input components available as registry entries
- CDN distribution: library assets now served from CDN; registry components import via CDN URL

## [1.0.0] - 2026-06-04

### Added

- Physics-based liquid glass refraction via Snell's law SVG displacement maps
- `createLiquidGlass()` — apply the glass effect to any selector or element
- `createLiquidButton()` — spring-animated hover/press button with `.on('click')` events
- `createLiquidSwitch()` — draggable toggle switch with `.on('change')` events
- `createLiquidSlider()` — fluid horizontal slider with `.on('input')` / `.on('change')` events
- `createLiquidCursor()` — glass orb that replaces the system cursor inside a container
- `createLiquidInput()` — glass `<input>` with micro-vibration on each keystroke
- `createLiquidDial()` — rotary knob with continuous drag and `.on('change')` events
- `createLiquidTooltip()` — spring-animated glass pill above a trigger element
- `createLiquidProgress()` — fluid progress bar with squish-spring on value update
- `init()` — zero-JS data-attribute auto-initialisation (`data-liquid-button`, `data-liquid-switch`, etc.)
- TypeScript support with full `.d.ts` declaration files (`dist/types/`)
- CSS custom properties for theming (`--lg-tint`, `--lg-border`, `--lg-shadow-out`, `--lg-accent`)
- CDN-compatible builds — UMD dev (`liquid-glass.umd.js`) and production (`liquid-glass.umd.min.js`)
- Non-Chrome fallback: CSS `blur + saturate` applied automatically when SVG `backdrop-filter` is unsupported
- Chainable `.on()` / `.off()` / `.once()` typed event API on every component handle
- Four distribution bundles: ESM (tree-shakeable), CJS, UMD, UMD minified
- Spring physics engine (`Spring` class) exposed as a low-level export
- Full low-level API: `compute1D`, `compute2D`, `computeSpecular`, `buildMaps`, `createFilterSVG`, `setScale`

[unreleased]: https://github.com/DevSam7t3/liquid-glass/compare/v2.0.0...HEAD
[2.0.0]: https://github.com/DevSam7t3/liquid-glass/compare/v1.3.0...v2.0.0
[1.3.0]: https://github.com/DevSam7t3/liquid-glass/compare/v1.2.1...v1.3.0
[1.2.1]: https://github.com/DevSam7t3/liquid-glass/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/DevSam7t3/liquid-glass/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/DevSam7t3/liquid-glass/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/DevSam7t3/liquid-glass/releases/tag/v1.0.0
