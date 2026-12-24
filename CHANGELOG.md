# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.6.0] - 2026-12-24

Minor release: a new option, off by default. Sites that do not set it render
exactly as in 0.5.3 (checked by building the test site before and after and
comparing every page).

### Added

- **Start the map closed: `params.hb.ags_markmap.collapsed: true`.** The
  auto-detect map waits in a native `<details>` box whose summary reads
  `collapsed_label` (default "See this page as a mind map"). Nothing is loaded
  from unpkg.com until the reader opens it: the D3 and markmap-view script
  tags and the `preconnect` / `dns-prefetch` hints are left out of the page.
  - On the first opening the box shows "Loading the mind map...", adds D3,
    waits for it, then adds markmap-view (scripts added by code do not keep
    their order by themselves), and draws the map. The map is drawn only while
    the box is open, because a closed box has no size.
  - Later openings reuse the map. Closing and opening during loading reuses
    the same attempt. If loading ends while the box is closed, the map is
    drawn on the next opening.
  - A failed download, or one that takes longer than 10 seconds, shows "The
    mind map could not load. Close and open this box to try again." Unfinished
    script tags are removed, and the next opening tries again.
  - Front matter `ags_markmap_collapsed: true|false` overrides the site
    setting in both directions; `ags_markmap_collapsed_label` overrides the
    label for one page.
  - The setting is read as text, so `HUGOxPARAMSxHBxAGS_MARKMAPxCOLLAPSED=true`
    (which Hugo passes as the string "true") works as well as YAML `true`.
  - Pages that use the `ags-markmap` shortcode stay open.
  - The box's styles live in the head hook's inline `<style>`, so PurgeCSS on
    production sites cannot remove them. Visible focus ring, light and dark
    mode, and 360px phones were checked.
- New file `layouts/partials/hugopress/modules/ags-markmap/functions/collapsed.html`
  decides the setting for a page; `js/lazy/lazyMarkmap.ts` runs the box.

### Changed

- `SVGRenderer.render()` now resolves `true` or `false` instead of nothing,
  and a failed draw leaves `isInitialized` false so it can be tried again. No
  visible change for open maps.
- `DependencyLoader.loadDependencies()` returns at once when D3 and
  markmap-view are already present, instead of waiting for its first 500 ms
  check.

### Notes

- HBStack bundles `assets/hb/modules/*/js/index.ts` into the site's `main.js`,
  so the module's script runs twice on a page (its own bundle and `main.js`).
  The closed box is marked when bound, so a second copy cannot bind it again.
  On the test site only one copy reaches the box, so this guard is a safety
  net and is not exercised by the tests.

## [0.5.3] - 2026-12-15

### Fixed

- **Root node showed the whole browser title.** The root node took the page title by cutting `document.title` at `" - "`, so a site whose title separator is `" · "` (for example "Lesson · Module 01 · Course · Learn · Ghafoor") got the full line. The root node now uses the page's `og:title` meta tag, which holds the page title alone, and otherwise cuts the browser title at the first of `" · "`, `" - "`, `" | "`, `" — "` or `" – "`. The old fallback to `" | "` never ran, because the first split always returned text.
- `extractContentElements()` now returns an empty list when the page has no content container, instead of failing on `null`. This also lets the parser type-check under ts-jest.

### Tests

- `__tests__/ags-markmap-page-title.test.ts` (workspace root): og:title is preferred, each separator is handled, a title without a separator is kept, an empty og:title is ignored.

## [0.5.2] - 2026-12-08

### Fixed

- **Mind map too tall on phones.** The script set a default `height: 400px` and wrote it onto the container and the SVG as an inline style, which beat the stylesheets' phone rules, so phones always got a 400px map. The script now writes a height only when a page asks for one (`height:` in `ags_markmap_opts`); otherwise the stylesheets decide: 400px on desktop and tablets, 300px on phones (480px wide or less).
- The hook's desktop height for `#ags-markmap-container` is now 400px (was 500px, but the script's 400px always overrode it), so desktop looks exactly as before.
- A TypeScript cast in `svgRenderer.ts` (`fo as unknown as HTMLElement`) so the renderer type-checks under ts-jest. No behaviour change.

### Tests

- `__tests__/ags-markmap-height.test.ts` (workspace root): no default height, a page's height is kept, no inline SVG height by default, and the hook keeps 400px desktop and 300px phones.

## [0.5.1] - 2026-12-07

### Fixed

- Gated all `[ags-markmap]` `console.log` and `console.warn` calls in `layouts/partials/hugopress/modules/ags-markmap/hooks/head-end.html` behind `isDebug` (`hugo.Environment === "development"` / `window.HUGO_ENVIRONMENT === "development"`) so production builds keep the browser console clean.

## [0.5.0] - 2026-11-28

Minor bump: this adds an opt-in capability (a new front-matter flag) without
changing any existing page. Pages that do not set the flag render exactly as
in 0.4.4. Per semver for 0.x, new backwards-compatible features go in a minor.

### Added

- **`ags_markmap_link_from_toc: true`** (front matter, opt-in): auto-detected
  heading nodes become clickable and navigate to their section.
  - Links come from the theme's "On this Page" TOC (`nav#TableOfContents`,
    rendered by HBStack docs and blog layouts as nested `ul > li > a[href="#id"]`).
  - **Heading depth comes from the rendered TOC, not from Hugo config.** Hugo
    has already filtered the TOC to `markup.tableOfContents.startLevel..endLevel`,
    so keeping only the headings the TOC links to respects those levels by
    construction. No config plumbing, and the map cannot disagree with the TOC.
  - **Fallback when there is no TOC** (e.g. `layout: landing`): headings link to
    `#<id>`; a heading without an `id` stays non-clickable; the map still renders.
    A TOC that matches none of the page's headings is treated the same way.
  - **Shortcode data wins**: shortcode pages keep their data-file `url:` links.
  - Also available as `ags_markmap_opts.linkFromToc`.
- **Keyboard access for clickable nodes** (all clickable nodes, shortcode
  included): `role="link"`, `tabindex="0"`, `aria-label` from the node text,
  Enter activates, and a visible `:focus-visible` ring (WCAG 2.1.1, 2.4.7).

### Fixed

- Clickable nodes with the same text no longer all navigate to the last one's
  URL: the href is now read from each node's own bound data, with the old
  text lookup kept as a fallback.

## [0.4.4] - 2026-05-22

### Fixed

- **Bug 1 — head-end `customSelector` JSON double-escape**: Hugo's `html/template`
  contextual auto-escaping re-escapes `jsonify` output inside `<script>` blocks,
  producing an invalid CSS selector like `"&#34;.hb-blog-post-content&#34;"`.
  Now uses `jsonify | safeJS` (matching the pattern already used in
  `load-deps.html` and the shortcode), yielding a clean string literal.
- **Bug 2 — `body-begin` hook not firing on hbstack/blog posts**: hugopress's
  `partialCached "hugopress/functions/partial-exists"` permanently memoises
  negative probe results, so the `body-begin` hook would silently drop
  `load-deps.html` for the entire `hugo server` lifetime. The hook output (CSS
  + container script) was emitted by `head-end`, but D3 / markmap-view / the
  TS bundle were never loaded, leaving the green container empty. The primary
  dep-loading site has been moved into `head-end` (which fires reliably).
  `body-begin` is kept as defence-in-depth; `load-deps.html`'s
  `.Page.Scratch` guard makes the second dispatch a no-op.
- **Bug 3 — auto-detect failed on hbstack/blog posts**: added
  `.hb-blog-post-content` and `.hb-blog-post` to the default `contentSelectors`
  list so blog posts work with zero per-page configuration.

See `bug-reported/ags-markmap-v0.4.3-auto-detect-bugs.md` for the full report
and consumer-side reproducer.

## [0.4.3] - 2026-05-15

### Added

- **Clickable nodes with URL navigation**: nodes with `url:` in YAML data are clickable — navigates browser via delegated SVG click + MutationObserver for nodes created on expand
- **Cursor distinctions**: `grab` on canvas background, default on text, `pointer` on clickable links, blue underline hover
- **code_of_conduct.md**: no release without permission, test before commit

### Fixed

- **Debug widget**: now appears when `ags_markmap_debug: true` is set alone (without `ags_markmap: true`)
- **Placeholder container**: auto-detect `#ags-markmap-container` hidden when shortcode is active
- **Landing page error**: downgraded selector-failure `console.error` to `console.warn` on landing layouts

## [0.4.2] - 2026-05-15

### Added

- **Clickable nodes**: nodes with a `url:` field in YAML data now navigate the browser on click via markmap-view `onClick` handler


## [0.4.1] - 2026-05-14

### Fixed

- **CDN race condition on first load**: Added `preconnect`/`dns-prefetch` hints to `<head>` for `unpkg.com`, increased default timeout from 10s to 20s (40 attempts)
- **Configurable CDN timeout**: Added `loadTimeout` option (ms) to frontmatter for slow connections

### Changed

- **Module data mount**: Added `data/` mount to `config.toml` so sample course YAML ships with the module and is available via `site.Data`

## [0.4.0] - 2026-05-14

### Added

- **Shortcode mode**: `{{< ags-markmap "path.to.data" >}}` renders markmap from YAML data files — ideal for landing pages and course catalogs
- **Data-driven trees**: `buildTreeFromYaml()` converts structured YAML to MarkmapNode trees with recursive `children` and optional `url` fields for clickable nodes
- **Shared dependency loader**: `load-deps.html` partial ensures CSS/JS loads exactly once, shared by auto-detect and shortcode paths
- **List items as child nodes**: `includeListItems: true` option renders bullet/numbered list items as children in the markmap tree
- **Content element extraction**: `extractContentElements()` walks the DOM capturing both headings and list items in order
- **Configurable mind map height**: `height` option (string, e.g. `"700px"`) controls the SVG container height
- **Shortcode container**: `#ags-markmap-shortcode-container` with dedicated SCSS styling matching the auto-detect container
- **`containerId` option support**: `createMarkmap()` accepts optional container ID for shortcode path
- **Planning document**: `docs/PLANNING-linking-and-duplication.md` documents architecture, both paths, and future work

### Fixed

- **Hugo jsonify key lowering**: `normalizeKeys()` maps lowercase JSON keys back to camelCase, fixing silently ignored options (`includeListItems`, `initialExpandLevel`, `maxDepth`, `colorFreezeLevel`)
- **`initialExpandLevel` not working**: Pre-fold nodes via `foldTreeByDepth()` before rendering, bypassing markmap-view v0.15.8's broken option handling
- **Sibling `.md` files in branch bundles**: Documentation added to avoid `README.md` without `title:` in content folders (crashes blog archives template)

### Changed

- **body-begin hook** simplified to delegate to shared `load-deps.html`
- **`markmapMain.ts`** handles two init paths: shortcode (checks `__agsMarkmapData`) and auto-detect (checks `#ags-markmap-container`)
- **SCSS selectors** updated to style both `#ags-markmap-container` and `#ags-markmap-shortcode-container`
- **`MarkmapNode.payload`** extended with `nodeType`, `href`, and `fold` fields
- **`ContentElement`** interface added for mixed heading+list-item extraction
- **`configuration.ts`** default `includeListItems: false` (opt-in)

## [0.3.2] - 2026-05-13

### Added

- Theme-aware styling for dark mode support
- CSS custom properties for dynamic background colors using `--bs-body-bg`
- Dark mode specific styles for SVG container and content
- Support for HBStack theme toggle (light/dark/auto modes)

### Fixed

- Dark mode visibility issue where light text appeared on white background
- SVG container now adapts background color to match theme
- Code blocks inside markmap now readable in dark mode
- Mark/highlight elements properly styled for dark mode

### Changed

- Removed hardcoded inline styles from SVG renderer
- Migrated inline styles to theme-aware CSS classes
- SCSS now uses ID selector `#ags-markmap-container` matching actual HTML structure
- Added SCSS loading in body-begin.html hook

## [0.3.1] - 2025-11-23

### Fixed

- Asset mounting conflict with other AGS modules
- JavaScript assets now correctly mounted to `hb/modules/ags-markmap/js/` instead of `hb/modules/agsayyed/js/`
- Added missing `[module]` configuration in config.toml
- Removed conflicting asset path that caused overwrites when used with ags-mcq

### Changed

- Asset path in body-begin.html: `hb/modules/agsayyed/js/index.ts` → `hb/modules/ags-markmap/js/index.ts`
- Diagnostic panel reference updated to match new asset path
- Module now properly defines mounts in config.toml for standalone usage

### Added

- Module mounts configuration for layouts and assets
- Documentation of asset mounting standards in MODULE_ASSET_STANDARDS.md

## [0.3.0] - 2025-11-23

### Added

- Comprehensive diagnostic panel for debugging module issues
- Real-time status monitoring for all module components and dependencies
- Visual status indicators (✓/✗) for quick issue identification
- Actionable diagnostic reports with step-by-step troubleshooting solutions
- Color-coded severity levels (Error, Warning, Success) for recommendations
- Console log capture for markmap-related messages (30-second window)
- Site and page configuration detection and display
- Heading extraction and tree structure validation
- State information display (heading count, tree depth, initialization status)
- Keyboard shortcut (Ctrl+Shift+D) for toggling diagnostic panel
- User-facing documentation (debug/README.md)
- Developer documentation (docs/DEBUGGING_GUIDE.md)

### Changed

- Diagnostic panel positioned globally for availability across all pages
- Hugo template integration using index function for proper param access
- JavaScript state management improved to avoid scope conflicts

### Fixed

- Variable scope issues in diagnostic panel JavaScript
- Hugo template parameter access for keys with underscores
- Configuration detection now properly reads hb.ags_markmap settings
- AGS Markmap state checking now uses getState().isInitialized

### Improved

- Developer experience with self-service troubleshooting capabilities
- Debugging time reduced from hours to minutes
- Clear visibility into module state and dependencies
- Eliminates guesswork with targeted recommendations

## [0.2.0] - 2025-07-06

### Added

- Modular TypeScript architecture following MVC pattern
- Type definitions for all core interfaces (MarkMapConfig, MarkMapOptions, etc.)
- Model-View-Controller separation with dedicated classes
- Configuration validation and error handling
- Component-based architecture similar to MCQ module pattern
- Comprehensive architecture documentation with UML diagrams

### Changed

- **BREAKING**: Refactored from inline JavaScript to modular TypeScript
- Module now follows established project patterns and conventions
- Improved code organization with dedicated directories for types, models, views, controllers
- Enhanced maintainability and testability
- Hugo partial updated to use asset pipeline for TypeScript compilation
- Better separation of concerns and modularity

### Improved

- Code quality and maintainability significantly enhanced
- Better error handling and debugging capabilities
- Cleaner codebase following TypeScript best practices
- Documentation includes detailed component diagrams and architecture overview

## [0.1.2] - 2025-07-06

### Changed

- Removed emoji symbol from markmap info box for cleaner UI appearance
- Info box now shows clean text: "Interactive mindmap - zoom & pan enabled"

## [0.1.1] - 2025-07-06

### Added

- Environment-aware debug logging
- Smart development/production detection
- Conditional console logging that only shows in development

### Changed

- Debug messages now only appear in development environment
- Improved logging with `[AGS-Markmap Debug]` prefix
- Better developer experience with detailed debugging in dev mode

### Fixed

- Production console output is now clean without debug noise

## [0.1.0] - 2025-07-05

### Added

- Initial release of ags-markmap Hugo module
- Automatic mindmap generation from page headings
- Front matter activation with `ags_markmap: true`
- HBStack/HugoPress integration via hooks
- CDN-based dependencies (Markmap.js, D3.js)
- Interactive navigation (click to scroll to sections)
- Responsive design for mobile and desktop
- SCSS customization support
- Zero build dependencies

### Features

- Dynamic heading extraction (H1-H6)
- SVG-based interactive mind maps
- Click-to-navigate functionality
- Configurable height, autoFit, duration
- Compatible with Hugo >= 0.110.0

[Unreleased]: https://github.com/agsayyed/ags-markmap/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/agsayyed/ags-markmap/compare/v0.5.3...v0.6.0
[0.5.3]: https://github.com/agsayyed/ags-markmap/compare/v0.5.2...v0.5.3
[0.5.2]: https://github.com/agsayyed/ags-markmap/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/agsayyed/ags-markmap/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/agsayyed/ags-markmap/compare/v0.4.4...v0.5.0
[0.3.1]: https://github.com/agsayyed/ags-markmap/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/agsayyed/ags-markmap/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/agsayyed/ags-markmap/compare/v0.1.2...v0.2.0
[0.1.2]: https://github.com/agsayyed/ags-markmap/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/agsayyed/ags-markmap/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/agsayyed/ags-markmap/releases/tag/v0.1.0
