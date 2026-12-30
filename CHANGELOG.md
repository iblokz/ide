# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### (none)

## [1.37.3] - 2026-12-30

### Fixed

- CI: Intel MacPorts ImageMagick install omits `-b`, so a missing binary archive compiles instead of failing the job

### Added

- Docs: future Intel MacPorts ports-tree freeze if archive gaps need a binary-only install again ([docs/ci-macos-imagemagick.md](docs/ci-macos-imagemagick.md))

## [1.37.2] - 2026-12-30

### Fixed

- CI: Intel MacPorts ImageMagick install skips `port selfupdate` and uses the pinned pkg ports tree with binary archives

## [1.37.1] - 2026-12-30

### Changed

- CI: Intel macOS ImageMagick install uses MacPorts binary archives instead of Homebrew source builds

## [1.37.0] - 2026-12-30

### Added

- Explorer recent list: `...` loads the next page of projects when more are stored

### Changed

- Recent projects: remember up to 24 folders (was 8)

### Fixed

- CI: macOS ImageMagick install succeeds when Homebrew’s `python@3.15` cannot link over the runner’s existing Python 3.15
- Editor: treat `.env`, `.env.*`, and `*.env` as `env` (hash comments, plain highlighting)
- Tabs: keep leading-dot names such as `.env` in LTR order
- Tabs: show the full short filename (`.env`) instead of clipping it to a leading dot plus ellipsis

## [1.36.0] - 2026-12-19

### Added

- Tabs and stack panes: muted relative parent path next to the filename (last two folders)

### Changed

- Parcel / HMR default port **4135** (was Parcel’s 1234); override with `--port` / `PARCEL_PORT` / `IDE_HMR_PORT`
- Header HMR detection: any loopback Parcel origin counts as HMR (port may be non-default)

### Fixed

- Hotkeys: match physical letter keys (`KeyE`, …) so **Mod+Shift+E** and similar work on non-Latin layouts
- Go to File: dropdown root is a `div` so the search field stays focusable; Electron no-drag on the query/clear controls

## [1.35.1] - 2026-11-22

### Fixed

- AppImage install: writing the HMR launcher no longer follows/overwrites the binary (or hardlinked artifact); copy instead of hardlink; refuse tiny/non-ELF artifacts; restore valid `.desktop` entry
- Electron: restore `window.app.close` (dropped when adding `onOpenPath`)
- `ide <path>` after a desktop-launched window: resolve relative paths with the second-instance shell cwd
- Second-instance: only honor `--new-window` from the new launch (not the first process argv)
- HMR: dispose `onOpenPath` listener on hot reload

## [1.35.0] - 2026-11-21

### Added

- Start screen version badge next to the title (from `package.json`)
- Launcher wrappers (`ide`, `iblokz-ide`) auto-route to Parcel HMR when the dev server is listening; opt out with `IDE_HMR=0`

### Changed

- Electron preload: expose `onOpenPath` bridge so second-instance CLI open requests reach the renderer

### Fixed

- Single-instance lock defaults to on; `ide <dir>` reuses the window instead of spawning duplicates
- CLI open-path: folder targets resolve against the caller's cwd (no more mis-rooted relative paths)

## [1.34.0] - 2026-11-21

### Added

- Markdown preview: copy button on fenced code blocks
- Electron: hold theme toggle (mouse / touch) to switch static ↔ HMR load mode

### Fixed

- Toggle comment (**Mod+/**): `//` for C/C++ and other slash-comment languages (Java, Go, Rust, …)

## [1.33.0] - 2026-11-12

### Added

- Recent projects: hover × to remove from the list (Explorer panel + start screen)
- Stack editors: find + save on the focused expanded pane (not a single column overlay)

### Changed

- Start screen recent list: name over path, wider panel, clearer hierarchy

### Fixed

- Stack editors: resize gutter above a mid-stack collapsed group (under the expanded pane above it)

## [1.32.0] - 2026-11-11

### Added

- Cycle recent projects: **Mod+`** / **Mod+Shift+`** (next / prev in MRU list)
- Persist expanded file-tree folders in the per-project session (restore on reopen)
- Stack editors layout (**Mod+Shift+E** / layout menu): vertical accordion of open tabs vs tab strip

### Fixed

- Preview URL bar: treat `localhost:3000` as a host (prepend `http://`), not a scheme
- Editor: Enter at start of file / column 0 inserts a visible blank line on top
- Stack editors: fair heights for newly opened tabs; scroll when panes exceed the column

## [1.31.0] - 2026-11-06

### Added

- Source Control write ops: stage / unstage (per-file + all), auto-growing commit message, pull / push / fetch
- Source Control: pull/push enabled from ahead/behind; quiet autofetch every 3 min (VS Code default) + on focus
- Source Control: dismissible / expandable / copyable action-error banner
- Commits graph: show remote chips and ↑/↓ on the current branch tip

### Changed

- Stage / unstage optimistic UI with quiet files-only refresh (no pane flicker)
- Background git refresh skipped while push / pull / fetch / commit is in flight

## [1.30.0] - 2026-10-28

### Added

- Source Control Commits graph: topo lanes SVG, branch/tag chips, select-to-expand file changes, delayed hover card (author/date/stats)
- Explorer: muted gitignored paths via compact `git ls-files --directory` listing
- Electron: minimal context menu (copy uses selection at right-click; Inspect when unpackaged)

### Changed

- HMR indicator: right-edge header inset instead of badge pill
- Panel and markdown-preview scrollbars match editor / file-tree thin theme scrollbars

## [1.29.0] - 2026-10-27

### Added

- Explorer Recent and Source Control Commits: collapsible / vertically resizable bottom panels (chevron + gutter)
- Explorer: untracked files listed with `-uall`; `?` on new files and untracked dirs

### Changed

- Left sidebar UI split into `ui/side-bar/` sections (`file-tree`, `search`, `git`)
- Editor dirty-diff skipped for untracked files (Explorer `?` only)

## [1.28.0] - 2026-10-27

### Added

- Explorer: muted git status letters on dirty files (placeholder slot always reserved); ancestor folders tinted when they contain changes
- Editor dirty-diff (Electron): dim added/modified washes vs `HEAD`; faint hairline where lines were deleted (`git show` bridge)

### Changed

- Denser chrome: header 36px / panel row 24px

## [1.27.0] - 2026-10-18

### Added

- Markdown preview: `![alt](src)` images (http(s) as-is; relative paths via object URL; max 8MB / CSS max-height)

## [1.26.0] - 2026-10-18

### Added

- Markdown preview: relative links open in audition; directory links resolve `README.md` / `readme.md` / `index.md`
- File preview chrome: clickable path breadcrumbs (parents open that folder’s index doc)
- Preview chrome: expand / restore and close controls
- PDF open as preview-only tabs (renders in the file-preview pane; editor stays a placeholder)

### Changed

- Shared `preview-nav` path for markdown links and breadcrumbs; tree lookup returns node + index path for folder expand
- Preview maximize keeps the pane right-pinned while the editor share collapses

## [1.25.0] - 2026-10-14

### Added

- Audition (preview) tabs: tree single-click / Mod+P reuse one italic tab to the right of the active editor; tree or tab double-click, or editing, pins the tab
- Electron `settings.yml` `editor.enablePreview` / `enablePreviewFromQuickOpen` / `openPositioning` (VS Code defaults); exposed to the renderer via `getSettings`

### Changed

- Tab open/close/cycle/pin live in `state/tabs`; `util/tabs` keeps factories and lookups only

### Fixed

- Markdown/SVG file preview: strip embedded `<script>` from sandboxed `srcdoc` (silence Chromium allow-scripts warnings from mermaid SVG)

## [1.24.0] - 2026-10-14

### Added

- Markdown preview: code-prettify syntax highlighting for fenced code blocks (same token colors as the editor)
- Open/reload: sniff file content for NUL bytes before treating as text (Electron/web sample read; Cap after UTF-8 read)

## [1.23.0] - 2026-10-12

### Added

- Source Control sidebar (Electron): read-only git status — branch, ahead/behind, changed files; open on click; recent commits (`git log`); refreshes on project open, section switch, and debounced fs-change

## [1.22.0] - 2026-10-10

### Added

- File tree UI: new file / new folder on the root node; folders selectable; rename (edit) icon on the selected item; long-press toggles a delete icon
- File tree: inline name field for rename / new file / new folder (Enter / ✓ commits, Esc / ✕ cancels) — no `window.prompt`
- **F2** renames the selected file-tree item (skipped while typing in the editor)
- Filesystem mutations wired across Electron, Capacitor, and web FSA (`createFile` / `mkdir` / `rename` / `remove`); gated by `canWrite`
- Markdown preview: GFM tables, task-list checkboxes (`- [ ]` / `- [x]`), mermaid fenced diagrams (SVG via `mermaid@10`)
- Left sidebar section switcher placeholder: Explorer / Search / Source Control (`layout.sideBarSection`)

### Changed

- Move FS backends `services/fs` → `adapters/fs`; `drop-files` → `util/drop-files` (app `services/` keeps `viewport` / `hotkeys`)
- Electron: auto-reload open tabs when the file changes on disk if the tab is not dirty (dirty tabs still get `externalChange`)
- File tree state/actions extracted to `state/file-tree` (`state.fileTree.nodes` / `selectedPath` / `treeEdit`; `actions.fileTree.*`)

### Fixed

- File tree: new file / new folder from the root actions create under the selected folder (or the selected file’s parent), not always the project root
- File tree: action buttons do not activate/select the row (`preventDefault` / `stopPropagation`)
- File tree: delete after long-press no longer uses `window.confirm` (unusable on mobile)
- File tree: `resolveFileInTree` is files-only — create-parent resolution uses folder-capable lookup so selected folders work

## [1.21.0] - 2026-10-06

### Added

- Tab / Shift+Tab indent from the opened project’s `.editorconfig` (`indent_style`, `indent_size`, `tab_width`); search stays inside the project root
- **Mod+[** / **Mod+]** outdent / indent (same as Shift+Tab / Tab)
- `pnpm run build:check` writes to `.tmp/parcel-check` so compile checks don’t overwrite `dist/` or race Parcel HMR

### Fixed

- Shift+Tab on existing space indents strips a full `indent_size` (not one space when style is tab)
- Markdown / SVG file preview no longer inverts when toggling light/dark (theme tokens snapshotted after the host class update)

---

## [1.20.0] - 2026-10-03

### Added

- [docs/storage.md](docs/storage.md) — what we persist (`localStorage` keys) and where it lands per platform
- Electron user settings YAML (`config/settings.yml` defaults → `userData/settings.yml`): `windows.singleInstance` (default `false`); File → Open Settings File…
- Phase 2 workspace shell: `body.app` → `aside.left-pane` + `main.layout` (`header` + `.workspace` with `.editor` / `.preview`)
- Codebin kit split: `editor` / `preview` / `console` / `vm` / `preview-pane` / `embed` under `ui/codebin/` (IDE picks pieces; `embed` for slides-style compose)
- Workspace columns as folders: `ui/workspace/editor`, `ui/workspace/preview`
- Preview state domain (`actions.preview.*`): File | URL toggle (chrome left); default `about:blank`, preview pane off; Markdown + SVG file previews under `workspace/preview/file` (themed via host `--app-*` tokens)
- Preview open/close animation (flex-basis, same timing as left-pane)
- Per-project workspace sessions (`iblokz-ide-project-sessions`): layout, preview URL/mode, open tab paths + active file — restored on folder open

### Changed

- README: correct layout persistence claim; link preferences docs
- Docs under `docs/` use lowercase kebab filenames (`storage.md`, `release.md`); keep uppercase only for conventional roots (`README`, `CHANGELOG`, …)
- Second Electron launch opens another window unless `windows.singleInstance: true` in user settings
- Dropped `codebin.panes-*` layout modes; preview is a workspace sibling of the editor
- Sidebar DOM/class: `.side-bar` → `aside.left-pane`; save/find float → `.editor-toolbox` under `.editor`

---

## [1.19.0] - 2026-10-03

### Added

- Editor toggle comment (**Mod+/**): `actions.editor.toggleComment` — line comments for JS/TS/CSS/`#` langs; `<!-- -->` for HTML-like; no-op for strict JSON
- Enter in the editor copies the current line’s leading indentation onto the new line
- Per-tab editor scroll (`scroll.top` / `scroll.left`): restored on tab switch / remount; debounced save while scrolling

### Changed

- `deploy.sh`: `--hmr-server` (alias `--hrm-server`) starts Parcel HMR after a successful deploy; `--build` already builds matching targets first
- State actions split into nested domains: `layout`, `theme`, `editor`, `project` (`actions.layout.toggle`, `actions.editor.updateSource`, …)
- Theme state moved to `state.theme.mode` / `state.theme.host` (was `themeMode` / `hostTheme`)
- Hotkeys resolve dotted action paths (`layout.toggle leftSideBar`, `project.openFolder`)

---

## [1.18.0] - 2026-10-01

### Added

- JSON syntax highlighting: object keys styled distinctly from string values (`iblokz-json`)

### Changed

- Sidebar open/close: 180ms delay before width/border/shadow slide (border fades with the slide)
- Find bar and project file search: 90ms delay on expand/collapse
- Soften tab hover and active background/border

---

## [1.17.1] - 2026-09-30

### Fixed

- Project file search (**Mod+P**) indexes all subdirectories (not only the loaded / expanded tree)
- File search and find bar expand/collapse animate again (stable snabbdom selectors; search stays right-anchored and grows left)
- Opening a file clears / closes project file search
- Header dropdowns stack above the editor floating controls

### Changed

- File search results: path before the filename (middle-ellipsis when long) with match highlights; multi-word / slash queries match path chunks in order
- File search and find: shared inset clear **×** (find close uses a right chevron); sidebar-like width slide
- Header / tabs spacing polish; tab close hit target and hover

---

## [1.17.0] - 2026-09-30

### Added

- Multi-file editor tabs in the header (activate, close, dirty marker); buffers kept in `tabs[]` with active projection
- Keyboard tab cycle: **Mod+Tab** / **Mod+Shift+Tab** and **Mod+PageDown** / **Mod+PageUp**
- Project file search (**Mod+P**) after the tab strip — dropdown + filter over the loaded tree; preview toggle moved to **Mod+Shift+P**
- Notes-style sidebar open/close width slide and hamburger ↔ X morph

### Changed

- Shell layout: `sidebar | main(header → editor)` flex fill; Save sits with the floating find control (no second toolbar row)
- Sidebar highlights the active file; Electron dirty flag / beforeunload use any open dirty tab

---

## [1.16.0] - 2026-09-30

### Added

- Electron host theme: detect **Omarchy** `colors.toml` (full palette + light/dark), else GNOME `gsettings` / macOS accent, and map onto `--app-*` tokens; Omarchy `mode` drives syntax highlighting (`.theme-mode-*`) when the desktop theme changes
- Live updates via Omarchy theme dir watch, `gsettings monitor`, and `nativeTheme.updated` (non-Omarchy builds keep the stock IDE palette)

---

## [1.15.1] - 2026-09-30

### Fixed

- CI: bump `android-actions/setup-android` to **v4** and install SDK packages via the action (cmdline-tools 16 / `sdkmanager --licenses` hung interactive on ubuntu-latest under v3)

---

## [1.15.0] - 2026-09-30

### Added

- Electron load mode: default **static** (`dist/`); `CmdOrCtrl+Shift+H` toggles Parcel HMR (`http://127.0.0.1:1234`); header **HMR** chip when attached (click returns to static)
- Electron: detect tiling WMs/compositors (Hyprland, i3, Sway, …) and hide custom −/× chrome + titlebar dblclick-maximize on those sessions (already hidden on web / Capacitor)

### Fixed

- Sandboxed preload: do not `require()` sibling modules (broke `window.app` when loading `./util/wm`); inline WM detect in preload
- Load-mode toggle: debounce / avoid double-fire so one chord does not flip twice; read mode live via `getLoadModeSync` after `loadURL` navigations

---

## [1.14.1] - 2026-09-06

### Fixed

- CI: move `electron-macos-legacy` from retired `macos-13` to `macos-15-intel` so the Yosemite x64 DMG job can get a runner

---

## [1.14.0] - 2026-09-06

### Added

- Legacy macOS track: Electron **11.2.3** x64 DMG for Yosemite 10.10+ (`./bin/build.sh --macos-legacy`, `artifacts/macos-legacy/`); LAN deploy `./bin/deploy.sh --macos-legacy --host` (`YOSEMITE_HOST` / `.env`)
- CI: `electron-macos-legacy` job on `macos-13` builds and attaches `iblokz-ide-*-macos-legacy-x64.dmg` to `v*` releases
- `./bin/spike-electron-yosemite.sh` — on-device Electron boot spike (`loadFile` → `did-finish-load`; pinned **11.2.3** on MacBookPro8,1 / 10.10.5)
- Electron File → Open Project… (Cmd/Ctrl+O) via main-process menu for all Electron shells

### Fixed

- Modern macOS Electron: restore frameless window (`frame: false`) — legacy shell had inverted `frame: !legacyShell`, which showed a native title bar on Electron 33
- Electron packaging: replace Parcel `type=module` with `defer` classic scripts (sync head scripts run before `<body>` → Snabbdom `nodeType` of null; modules/`defer` wait until parse completes)
- Electron CSS: restore `-webkit-mask-*` for layout icons (Parcel drops prefixes; Chromium &lt;120 / Electron 11 ignores unprefixed `mask-image`)
- Legacy Electron: Open Project folder dialog — parent panel to window, sync dialog on Electron 11, `defaultPath` = home (not macOS Documents), live `window.app` bridge detection
- Legacy Electron: do not auto-open DevTools on launch (raced first paint → white screen); use View menu or `ELECTRON_LEGACY_DEVTOOLS=1`
- Legacy Electron shell: framed window, force-show, application menu with Toggle DevTools
- Legacy macOS package: `asar: false` — Electron 11 on Yosemite never finishes `loadFile` from `app.asar`

---

## [1.13.1] - 2026-09-06

### Fixed

- `init.sh` hang after ImageMagick check: deriving `JAVA_HOME=/usr` from macOS `/usr/bin/java` made later `java -version` hang; now uses `/usr/libexec/java_home` / real JDK layouts (MacPorts, `/Library/Java/...`)
- `pod install` under init/build/start: force UTF-8 `LANG`/`LC_ALL` so MacPorts CocoaPods does not crash on ASCII-8BIT

---

## [1.13.0] - 2026-08-31

### Added

- Find: collapsed search icon in the editor top-right (semi-transparent until hover); expands to the find bar; close / Escape collapses back to the icon
- `start.sh`: combinable `--electron` / `--android` / `--ios` on one shared Parcel host
- Init / deploy: require Java 17+ for Android (auto-pick a suitable JDK when installed); Linux `plugdev` alert + hard check on USB adb deploy

### Changed

- `start.sh` / `pnpm start`: always bind Parcel on `0.0.0.0:1234` for web, desktop, and mobile clients; platform flags only attach shells
- Find bar: softer match-line wash; search icon aligns with the close control

### Removed

- In-memory demo project (`Open Demo`, `DEMO_TREE`, `openDemo`) — start screen opens a real project / recent folder only

---

## [1.12.0] - 2026-08-31

### Added

- In-document find: floating find bar (`Mod+F`), live search on plain `state.source`, next/prev (`Enter` / `F3`), match case, `Tab` to select the match in the editor
- `Mod+O` → open folder; hotkeys service supports non-toggle actions (`openFolder`, `openFind`)

### Changed

- Find: live query always jumps to the first match (avoids jumping on every keystroke); `Mod+F` with a selection pre-fills the search string and highlights that occurrence
- Find highlight: subtle row wash + CSS Highlight API (or `<mark>` fallback) for the match range while the find bar keeps keyboard focus

---

## [1.11.0] - 2026-08-31

### Added

- Prettify post-pass: highlight call/method callees (`.fun`) and destructured bindings (`.var`) for JS/TS

### Changed

- `ext/prettify-js` converted to ESM; destructured-binding token color aligned to cyan

---

## [1.10.1] - 2026-08-31

### Added

- Custom code-prettify JS/TS handler (`iblokz-js`): template literals, modern keywords, no C false-positives

### Fixed

- Stage layout SVG icons into `src/assets` so Parcel resolves Sass `mask-image` urls
- Electron: disable Chromium spellchecker on the BrowserWindow (contenteditable `spellcheck=false` was not enough)
- File tree: re-expand prior folders after FS refresh (`onFsChange`) instead of collapsing to a shallow listing
- HMR: unsubscribe Electron `onFsChange` on dispose so refresh listeners do not stack

### Changed

- Scrollbars: dim thumb until the scroll container is hovered or focus-within
- Prettify theme: stronger punctuation + `.atn` / `.dec` / `.var` / `.fun` token colors

---

## [1.10.0] - 2026-08-24

### Added

- Keyboard shortcuts service: `config/hotkeys.yml` + RxJS `keydown` handler for layout toggles
- Platform util (`runtime`, `os`, `deviceType`, `browser`, `modKey` / `modKeyLabel`, Electron/Capacitor detection)
- Hotkey util: platform-aware labels from YAML chords (`Ctrl+Shift+B` vs macOS `⇧⌘B`)

### Changed

- Layout menu hotkey column driven from `hotkeys.yml` (no hardcoded `Ctrl+…` strings)
- Electron / Capacitor / browser checks consolidated in `util/platform.js`
- Add `@parcel/transformer-yaml` for hotkey config bundling

---

## [1.9.0] - 2026-08-23

### Added

- Boilerplate-style theme pipeline (`theme/registry` → emit → mixins → components) with IDE light/dark family tokens (`.theme-ide-*` + `.theme-mode-*` for chrome like prettify/scrollbars)
- Layout state submodule (`toggles` / `dim`) and header layout menu (left/right side bar, bottom panel, preview) with SVG icons and hotkey labels
- Shared dropdown component for header chrome
- Syntax highlighting: depend on `github:iblokz/code-prettify`; map common file extensions and load CSS/YAML handlers; console logs use `json` lang

### Fixed

- Split gutters on touch: `touch-action: none`, wider hit target, commit last move delta on `pointercancel` so short drags no longer snap back
- Opening a folder keeps other layout toggles when forcing the left sidebar open (`state.layout.toggles`, not a missing top-level `toggles`)

### Changed

- UI prep prefers compositional `fn.pipe` / `[].concat` conditional children (documented preference in `.cursor/rules`)
- Drop panes cycle helpers and `util/layout.js`; layout defaults live in `state/layout` (persistence deferred to Phase 2 — see `planning/`)

---

## [1.8.2] - 2026-08-16

### Fixed

- CI / Cap Android: commit `@iblokz/scoped-folder` native sources (gitignore had been matching nested `android`/`ios`/`dist`, so CI only had the package stub)

---

## [1.8.1] - 2026-08-16

### Fixed

- Capacitor packaged Android/iOS: keep `<head>` in Parcel’s minified `index.html` so the native bridge can inject (Open Project / plugins were dead in build+deploy while live-reload worked)

---

## [1.8.0] - 2026-08-16

### Changed

- Capacitor Android/iOS: Open Project uses the system folder picker (SAF / document picker) instead of a fixed Documents/`iblokz-ide` workspace; cancel leaves the start screen

### Fixed

- Capacitor: re-detect FS backend after the native bridge is ready so Open Project uses SAF/`ScopedFolder` instead of the web directory input (which does nothing in the Android WebView)
- Capacitor Android: request legacy storage permission before the folder picker (API ≤32), and detect native via `androidBridge` so live-reload builds call `ScopedFolder.pickFolder`
- Android start/build: prefetch the Gradle wrapper zip with visible progress — Capacitor’s “Running Gradle build” spinner was hiding the ~200MB first-time download
- `start.sh`: recover from Parcel SIGABRT (corrupt `.parcel-cache` / LMDB mutex) by clearing the cache and retrying up to 3 times

---

## [1.7.1] - 2026-08-04

### Fixed

- Android Cap 5 / JDK 21: bump Gradle wrapper to 8.5 after `cap add` (template 8.0.2 cannot run on Java 21)
- Android Cap 5 / JDK 21: bump AGP to 8.2.2 after `cap add` (AGP 8.0 `androidJdkImage` / jlink failure)

---

## [1.7.0] - 2026-08-04

### Added

- macOS Electron DMG packaging (`./bin/build.sh --macos`), unsigned; run target macOS 11+ (Electron 33)
- Capacitor iOS init/start/build/deploy (Simulator zip; unsigned CI smoke)
- Capability-gated `--all` on init/build/deploy (skip missing toolchains with a message)
- Init prints an upfront OS-dependency report (`[ok]` / `[missing]`) with MacPorts/Homebrew/apt install hints
- Init is scaffold-only: `cap add` android/ios if missing; no `build:cap` / `dist/` (build/start create those)
- Dev Electron sets the macOS Dock icon via `app.dock.setIcon` (BrowserWindow `icon` is ignored there)
- `deploy --macos` installs `.app` (or from `.dmg`) into `~/Applications`, parallel to AppImage → `~/.local`
- Deploy installs only (no start fallback); prompts to build missing artifacts on a TTY (or pass `--build`)
- Generate macOS `icon.icns` via `iconutil` for Spotlight/Finder (avoid broken electron-builder PNG→icns)
- Init detects missing Xcode CoreSimulator (first-launch packages) for iOS and prints `xcodebuild -runFirstLaunch` hints
- iOS capability check requires Xcode 14.1+ (Capacitor 5)
- MacPorts-first install hints for JDK, adb, ImageMagick, CocoaPods
- CI: universal macOS DMG + iOS Simulator zip on `macos-latest`

### Changed

- Capacitor stack pinned to **5.7.x** (Xcode 14.1+) so Monterey / Xcode 14.2 can build and deploy iOS Simulator locally
- iOS deploy extracts simulator UDIDs by UUID (names like `iPhone SE (3rd generation)` broke `awk` on parentheses)
- Linux AppImage packaging flag renamed to `--app-image` (`--electron` remains for the desktop shell; deprecated as a packaging alias)
- `dist:electron` → `dist:app-image`; added `dist:macos`, `start:macos` / `start:ios`, `init:macos` / `init:ios`

### Fixed

- Packaged Electron white screen: clear Parcel cache before `public-url ./` builds (avoid stale absolute `/` asset URLs)

---

## [1.6.1] - 2026-07-26

### Added

- Empty editor placeholder when a project is open but no file is selected
- Documented release order (bump → commit → tag) in `docs/release.md` and `.cursor/rules/releases.mdc`

### Fixed

- Header title rendering `undefined` on the start screen
- `package.json` version now matches the release tag so AppImage/APK names stay in sync

### Changed

- Opening / switching real projects clears the open file (demo still opens Untitled.js)

---

## [1.6.0] - 2026-07-26

### Added

- Start screen: open project, recent list, and open in-memory demo (no longer boots into the demo editor)
- Electron recent reopen by path (`openRootFolder` / `openFolderByPath`)
- README logo in the title

### Changed

- Native artifact names share one pattern: `iblokz-ide-<version>-linux-<arch>.AppImage` and `iblokz-ide-<version>-android-debug.apk`

---

## [1.5.1] - 2026-07-26

### Fixed

- CI: generate favicons (`prebuild:cap`) and install ImageMagick on runners
- Electron CI: disable electron-builder publish (`--publish never`; workflow attaches assets)

---

## [1.5.0] - 2026-07-26

### Added

- Linux AppImage packaging (`electron-builder`), production Electron load of `dist/`
- Native CI (AppImage + Android APK; macOS/iOS stubs); tag releases attach artifacts
- Dirty close confirm, drag-and-drop open, light Electron FS watch (`chokidar`)
- `./bin/deploy.sh --electron` installs AppImage + `.desktop` / icon / `~/.local/bin` launcher
- SemVer history, Keep a Changelog, and [docs/release.md](docs/release.md)

### Fixed

- Packaged AppImage: CJS-compatible `chokidar@3`, include `src/app/util/file-tree.js`
- Desktop favorites: `StartupWMClass=iblokz-ide` (matches Electron executable)

---

## [1.4.0] - 2026-07-26

### Added

- Capacitor 6 Android shell with Documents/`iblokz-ide` workspace FS
- `bin/start.sh --android` live-reload via LAN Parcel host
- Parcel HMR fix (`module.hot.accept` without webpack-style deps)

---

## [1.3.0] - 2026-07-26

### Added

- Electron desktop shell (frameless window, IPC FS, preload bridge)
- Shared `bin/` tooling (`start`, `build`, `deploy`, `init`, `assets`)
- Asset/icon pipeline (`bin/assets.sh`) and multi-size Electron / Android launcher icons
- Richer file/media browsing; lazy-loaded file tree

### Changed

- Header maximize on empty chrome (Electron); icon representations via `nativeImage`

---

## [1.2.0] - 2026-07-26

### Added

- GitHub Pages deploy workflow (`/ide/`)
- Editor + console vertical layout in the panes cycle
- AGPL-3.0 license; README refresh

### Fixed

- Web save/open for browsers without File System Access
- Codebin Enter/caret: EOF newlines, empty-line pads, backspace race

---

## [1.1.0] - 2026-07-25

### Added

- Web FS: folder open / read / save (File System Access + directory-input fallback)
- Resizable sidebar, editor, preview, and console panes; layout cycle; thin scrollbars

### Fixed

- Editor layout collapse when opening folders

---

## [1.0.0] - 2026-07-25

### Added

- App shell under `src/app/` (state, UI, services)
- Theme toggle, recent roots, save indicators

### Changed

- **Stack modernization:** Parcel 2, pnpm, RxJS 7, `iblokz-state` (breaking vs pre-1.0 Webpack/Browserify era)

---

## [0.3.0] - 2024-05-22

### Changed

- Switched bundler/tooling to Parcel and pnpm

---

## [0.2.0] - 2020-08-15

### Added

- Initial IDE UI and interaction
- Examples, code loading, basic AST parsing

---

## [0.1.0] - 2016-12-27

### Added

- Project setup and initial editor functionality (hot reload / UI boilerplate lineage)

---

[Unreleased]: https://github.com/iblokz/ide/compare/v1.37.3...HEAD
[1.37.3]: https://github.com/iblokz/ide/compare/v1.37.2...v1.37.3
[1.37.2]: https://github.com/iblokz/ide/compare/v1.37.1...v1.37.2
[1.37.1]: https://github.com/iblokz/ide/compare/v1.37.0...v1.37.1
[1.37.0]: https://github.com/iblokz/ide/compare/v1.36.0...v1.37.0
[1.36.0]: https://github.com/iblokz/ide/compare/v1.35.1...v1.36.0
[1.35.1]: https://github.com/iblokz/ide/compare/v1.35.0...v1.35.1
[1.35.0]: https://github.com/iblokz/ide/compare/v1.34.0...v1.35.0
[1.34.0]: https://github.com/iblokz/ide/compare/v1.33.0...v1.34.0
[1.33.0]: https://github.com/iblokz/ide/compare/v1.32.0...v1.33.0
[1.32.0]: https://github.com/iblokz/ide/compare/v1.31.0...v1.32.0
[1.31.0]: https://github.com/iblokz/ide/compare/v1.30.0...v1.31.0
[1.30.0]: https://github.com/iblokz/ide/compare/v1.29.0...v1.30.0
[1.29.0]: https://github.com/iblokz/ide/compare/v1.28.0...v1.29.0
[1.28.0]: https://github.com/iblokz/ide/compare/v1.27.0...v1.28.0
[1.27.0]: https://github.com/iblokz/ide/compare/v1.26.0...v1.27.0
[1.26.0]: https://github.com/iblokz/ide/compare/v1.25.0...v1.26.0
[1.25.0]: https://github.com/iblokz/ide/compare/v1.24.0...v1.25.0
[1.24.0]: https://github.com/iblokz/ide/compare/v1.23.0...v1.24.0
[1.23.0]: https://github.com/iblokz/ide/compare/v1.22.0...v1.23.0
[1.22.0]: https://github.com/iblokz/ide/compare/v1.21.0...v1.22.0
[1.21.0]: https://github.com/iblokz/ide/compare/v1.20.0...v1.21.0
[1.20.0]: https://github.com/iblokz/ide/compare/v1.19.0...v1.20.0
[1.19.0]: https://github.com/iblokz/ide/compare/v1.18.0...v1.19.0
[1.18.0]: https://github.com/iblokz/ide/compare/v1.17.1...v1.18.0
[1.17.1]: https://github.com/iblokz/ide/compare/v1.17.0...v1.17.1
[1.17.0]: https://github.com/iblokz/ide/compare/v1.16.0...v1.17.0
[1.16.0]: https://github.com/iblokz/ide/compare/v1.15.1...v1.16.0
[1.15.1]: https://github.com/iblokz/ide/compare/v1.15.0...v1.15.1
[1.15.0]: https://github.com/iblokz/ide/compare/v1.14.1...v1.15.0
[1.14.1]: https://github.com/iblokz/ide/compare/v1.14.0...v1.14.1
[1.14.0]: https://github.com/iblokz/ide/compare/v1.13.1...v1.14.0
[1.13.1]: https://github.com/iblokz/ide/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/iblokz/ide/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/iblokz/ide/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/iblokz/ide/compare/v1.10.1...v1.11.0
[1.10.1]: https://github.com/iblokz/ide/compare/v1.10.0...v1.10.1
[1.10.0]: https://github.com/iblokz/ide/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/iblokz/ide/compare/v1.8.2...v1.9.0
[1.8.2]: https://github.com/iblokz/ide/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/iblokz/ide/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/iblokz/ide/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/iblokz/ide/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/iblokz/ide/compare/v1.6.1...v1.7.0
[1.6.1]: https://github.com/iblokz/ide/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/iblokz/ide/compare/v1.5.1...v1.6.0
[1.5.1]: https://github.com/iblokz/ide/compare/v1.5.0...v1.5.1
[1.5.0]: https://github.com/iblokz/ide/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/iblokz/ide/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/iblokz/ide/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/iblokz/ide/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/iblokz/ide/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/iblokz/ide/compare/v0.3.0...v1.0.0
[0.3.0]: https://github.com/iblokz/ide/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/iblokz/ide/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/iblokz/ide/releases/tag/v0.1.0
