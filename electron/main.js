'use strict';

const {app, dialog, BrowserWindow, ipcMain, nativeImage, Menu, nativeTheme, shell, clipboard} = require('electron');
const fs = require('fs');
const path = require('path');
const {spawn, execFile} = require('child_process');
const {promisify} = require('util');
const execFileAsync = promisify(execFile);
const {watch} = require('chokidar');
const fileUtil = require('./util/file');
const {detectWindowManager} = require('./util/wm');
const {loadSettings, userSettingsPath} = require('./util/settings');
const {
	OMARCHY_CURRENT,
	detectHostTheme,
	toHostThemePayload
} = require('./util/host-theme');

const bootLogPath = () => {
	try {
		return path.join(app.getPath('userData'), 'boot.log');
	} catch (err) {
		return path.join(require('os').tmpdir(), 'iblokz-boot.log');
	}
};
const bootLog = msg => {
	try {
		fs.appendFileSync(bootLogPath(), `[${new Date().toISOString()}] ${msg}\n`);
	} catch (err) { /* ignore */ }
};
const windowManager = detectWindowManager();
bootLog(`start electron=${process.versions.electron} chrome=${process.versions.chrome} packaged=${app.isPackaged} wm=${JSON.stringify(windowManager)}`);

const electronMajorEarly = parseInt(String(process.versions.electron || '0').split('.')[0], 10) || 0;
if (electronMajorEarly > 0 && electronMajorEarly < 12) {
	// MacBookPro8,1 / Yosemite: Chromium 87 GPU process often never paints; load hangs.
	app.disableHardwareAcceleration();
	app.commandLine.appendSwitch('disable-gpu');
	app.commandLine.appendSwitch('disable-software-rasterizer');
	bootLog('legacy: disableHardwareAcceleration + disable-gpu');
}
const APP_VERSION = (() => { try { return require('../package.json').version || ''; } catch (_) { return ''; } })();

/** VSCode-like CLI: `iblokz-ide [--new-window|--reuse-window] [--help|--version] [path]` */
const CLI_HELP = `Usage: iblokz-ide [options] [path]
  alias: ide [options] [path]  (bin shim)

Options:
  -h, --help            Show this help
  -v, --version         Show version
  -n, --new-window      Force a new window even when singleInstance is on
  -r, --reuse-window    Reuse existing window (default)
  --goto <file[:line[:col]]>  Open file (optionally at line/col)

Arguments:
  [path]  Folder or file to open (default: start screen)
  .       Current directory
`;

function isHelpFlag(a) { return a === '-h' || a === '--help'; }
function isVersionFlag(a) { return a === '-v' || a === '--version'; }
function isNewWindowFlag(a) { return a === '-n' || a === '--new-window'; }
function isReuseWindowFlag(a) { return a === '-r' || a === '--reuse-window'; }

function parseCliArgs(rawArgv) {
  // Drop electron + app binary (app.isPackaged ? first arg is app, else script).
  // process.argv already excludes them when called from AppImage via wrapper.
  const args = rawArgv.slice(app.isPackaged ? 1 : 1);
  let forceNewWindow = false;
  let explicitReuse = false;
  let help = false;
  let version = false;
  const positionals = [];
  let gotoPending = false;
  let gotoTarget = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (gotoPending) { gotoTarget = a; gotoPending = false; positionals.push(a); continue; }
    if (a === '--goto') { gotoPending = true; continue; }
    if (a.startsWith('--goto=')) { gotoTarget = a.slice('--goto='.length); positionals.push(gotoTarget); continue; }
    if (isHelpFlag(a)) { help = true; continue; }
    if (isVersionFlag(a)) { version = true; continue; }
    if (isNewWindowFlag(a)) { forceNewWindow = true; continue; }
    if (isReuseWindowFlag(a)) { explicitReuse = true; continue; }
    // Ignore Electron/Chromium switches (e.g. --no-sandbox passed by AppImage runtime)
    if (a.startsWith('-')) continue;
    positionals.push(a);
  }
  const rawTarget = positionals[0] || gotoTarget || null;
  return {forceNewWindow, explicitReuse, help, version, rawTarget, positionals};
}

const cliArgs = parseCliArgs(process.argv);
if (cliArgs.help) { console.log(CLI_HELP); app.exit(0); }
if (cliArgs.version) { console.log(APP_VERSION || 'unknown'); app.exit(0); }
// --- CLI: resolve a user-supplied path → {folder, file, line, col} ---
function parseGotoSuffix(s) {
	const m = String(s || '').match(/^(.*?)(?::(\d+))?(?::(\d+))?$/);
	if (!m) return {path: s, line: null, col: null};
	return {path: m[1], line: m[2] ? parseInt(m[2], 10) : null, col: m[3] ? parseInt(m[3], 10) : null};
}
/**
 * @param {string} raw
 * @param {string} [cwdOverride] — second-instance shell cwd (desktop-started
 *   first process often has cwd=$HOME; relative `ide ../foo` must use the
 *   invoking shell's directory, not the first process's).
 */
function resolveInitialTarget(raw, cwdOverride) {
	if (!raw) return null;
	const expanded = raw.startsWith('~') ? path.join(require('os').homedir(), raw.slice(1)) : raw;
	// Do NOT re-parse :line:col after absolutizing — that reintroduces the doubled path
	// seen in the bug report (ext/omarchy/widgets/... → /app/dist/.../ext/...). Parse first,
	// then absolutize only the path part.
	let parsed = parseGotoSuffix(expanded);
	let p = parsed.path;
	if (!raw.includes(':')) parsed = {path: p, line: null, col: null};
	else p = parsed.path;
	// Resolve relative paths against the caller cwd; AppImage may cwd to the mount point.
	let cwd = (cwdOverride && typeof cwdOverride === 'string' && cwdOverride) || process.cwd();
	try { if (!fs.existsSync(cwd)) cwd = require('os').homedir(); } catch (_) {}
	const targetPath = path.isAbsolute(p) ? p : path.resolve(cwd, p);
	try {
		const stat = fs.statSync(targetPath);
		if (stat.isDirectory()) return {kind: 'folder', folder: targetPath, file: null, line: parsed.line, col: parsed.col};
		if (stat.isFile()) return {kind: 'file', folder: path.dirname(targetPath), file: targetPath, line: parsed.line, col: parsed.col};
	} catch (_) {}
	const parent = path.dirname(targetPath);
	try { const ps = fs.statSync(parent); if (ps.isDirectory()) return {kind: 'folder', folder: parent, file: null, line: null, col: null}; } catch (_) {}
	bootLog(`resolveInitialTarget miss raw=${raw} cwd=${cwd} targetPath=${targetPath}`);
	return null;
}
let pendingInitialTarget = cliArgs.rawTarget ? resolveInitialTarget(cliArgs.rawTarget) : null;
if (cliArgs.rawTarget && !pendingInitialTarget) bootLog(`cli: no such path: ${cliArgs.rawTarget}`);
else if (pendingInitialTarget) bootLog(`cli target: ${JSON.stringify(pendingInitialTarget)}`);

/** Parcel HMR URL — IDE_HMR_URL, else IDE_HMR_PORT / PARCEL_PORT (default 4135). */
const DEV_URL = process.env.IDE_HMR_URL
	|| `http://127.0.0.1:${process.env.IDE_HMR_PORT || process.env.PARCEL_PORT || '4135'}`;
const ICONS_DIR = path.join(__dirname, '..', 'build', 'assets', 'icons');
/** Pixel sizes generated by bin/assets.sh (icon-${size}.png). */
const ICON_SIZES = [16, 32, 48, 64, 128, 256, 512];
/** Logical 1x size for scaleFactor = size / ICON_BASE (Linux often uses only 1.0). */
const ICON_BASE = 128;

const WATCH_IGNORED = [
	/(^|[/\\])\../,
	'**/node_modules/**',
	'**/.git/**',
	'**/dist/**',
	'**/.parcel-cache/**',
	'**/artifacts/**'
];

let win = null;
let dirty = false;
let allowClose = false;
let watcher = null;
/** Absolute project root currently watched (also gates gitStatus cwd). */
let watchRoot = null;
/** Session load source: static dist (default) or Parcel HMR. Toggle: CmdOrCtrl+Shift+H. */
let loadMode = 'static';
/** ELECTRON_START_URL wins until the first manual mode toggle this session. */
let useEnvStartUrl = Boolean(process.env.ELECTRON_START_URL);

let hostTheme = toHostThemePayload(detectHostTheme());
let hostThemeWatcher = null;
let gsettingsMonitor = null;
let hostThemeBroadcastTimer = null;

const getHostThemePayload = () => hostTheme;

const refreshHostTheme = (reason = 'refresh') => {
	const next = toHostThemePayload(detectHostTheme());
	const changed = JSON.stringify(next) !== JSON.stringify(hostTheme);
	hostTheme = next;
	if (changed) {
		bootLog(`hostTheme ${reason} ${JSON.stringify(hostTheme)}`);
	}
	if (win && !win.isDestroyed()) {
		win.webContents.send('host-theme', hostTheme);
	}
	return hostTheme;
};

const scheduleHostThemeRefresh = reason => {
	if (hostThemeBroadcastTimer) clearTimeout(hostThemeBroadcastTimer);
	hostThemeBroadcastTimer = setTimeout(() => {
		hostThemeBroadcastTimer = null;
		refreshHostTheme(reason);
	}, 120);
};

const stopHostThemeWatch = () => {
	if (hostThemeBroadcastTimer) {
		clearTimeout(hostThemeBroadcastTimer);
		hostThemeBroadcastTimer = null;
	}
	if (hostThemeWatcher) {
		hostThemeWatcher.close().catch(() => {});
		hostThemeWatcher = null;
	}
	if (gsettingsMonitor) {
		try {
			gsettingsMonitor.kill();
		} catch (err) { /* ignore */ }
		gsettingsMonitor = null;
	}
	try {
		nativeTheme.removeListener('updated', onNativeThemeUpdated);
	} catch (err) { /* ignore */ }
};

const onNativeThemeUpdated = () => scheduleHostThemeRefresh('nativeTheme');

const startHostThemeWatch = () => {
	stopHostThemeWatch();
	nativeTheme.on('updated', onNativeThemeUpdated);

	if (fs.existsSync(OMARCHY_CURRENT)) {
		hostThemeWatcher = watch(OMARCHY_CURRENT, {
			ignoreInitial: true,
			depth: 2,
			awaitWriteFinish: {
				stabilityThreshold: 200,
				pollInterval: 100
			}
		});
		hostThemeWatcher.on('all', () => scheduleHostThemeRefresh('omarchy'));
	}

	if (process.platform === 'linux') {
		try {
			gsettingsMonitor = spawn(
				'gsettings',
				['monitor', 'org.gnome.desktop.interface'],
				{stdio: ['ignore', 'pipe', 'ignore']}
			);
			gsettingsMonitor.stdout.on('data', () => scheduleHostThemeRefresh('gsettings'));
			gsettingsMonitor.on('error', () => {
				gsettingsMonitor = null;
			});
		} catch (err) {
			gsettingsMonitor = null;
		}
	}
};

/** Multi-size app icon — ICO on Windows, PNG representations elsewhere. */
const loadAppIcon = () => {
	const icoPath = path.join(ICONS_DIR, 'icon.ico');
	if (process.platform === 'win32' && fs.existsSync(icoPath)) {
		const ico = nativeImage.createFromPath(icoPath);
		if (ico && !ico.isEmpty()) return ico;
	}

	// macOS dock / Linux: prefer a single high-res PNG (multi-rep is flaky for dock).
	if (process.platform === 'darwin' || process.platform === 'linux') {
		for (const size of [512, 256, 128, 1024]) {
			const filePath = path.join(ICONS_DIR, `icon-${size}.png`);
			if (!fs.existsSync(filePath)) continue;
			const img = nativeImage.createFromPath(filePath);
			if (img && !img.isEmpty()) return img;
		}
	}

	const image = nativeImage.createEmpty();
	for (const size of ICON_SIZES) {
		const filePath = path.join(ICONS_DIR, `icon-${size}.png`);
		if (!fs.existsSync(filePath)) continue;
		image.addRepresentation({
			scaleFactor: size / ICON_BASE,
			dataURL: `data:image/png;base64,${fs.readFileSync(filePath).toString('base64')}`
		});
	}
	return image.isEmpty() ? null : image;
};

const resolveStaticIndex = () => path.join(app.getAppPath(), 'dist', 'index.html');

const resolveStart = () => {
	if (useEnvStartUrl && process.env.ELECTRON_START_URL) {
		return {type: 'url', value: process.env.ELECTRON_START_URL, mode: 'env'};
	}
	if (loadMode === 'dev') {
		return {type: 'url', value: DEV_URL, mode: 'dev'};
	}
	return {type: 'file', value: resolveStaticIndex(), mode: 'static'};
};

const applyStart = browserWindow => {
	if (!browserWindow || browserWindow.isDestroyed()) return null;
	const start = resolveStart();
	bootLog(`applyStart ${JSON.stringify(start)}`);
	if (start.type === 'file') {
		bootLog(`loadFile exists=${fs.existsSync(start.value)} path=${start.value}`);
		if (!fs.existsSync(start.value)) {
			console.error('Static index missing:', start.value);
			bootLog('Static index missing');
		}
		browserWindow.loadFile(start.value).catch(err => {
			bootLog(`loadFile catch ${err}`);
			console.error('Failed to load', start.value, err);
		});
	} else {
		browserWindow.loadURL(start.value).catch(err => {
			bootLog(`loadURL catch ${err}`);
			console.error('Failed to load', start.value, err);
		});
	}
	return start;
};

const setLoadMode = mode => {
	if (mode !== 'static' && mode !== 'dev') return loadMode;
	useEnvStartUrl = false;
	if (loadMode === mode) return loadMode;
	loadMode = mode;
	bootLog(`setLoadMode ${loadMode}`);
	if (win && !win.isDestroyed()) {
		applyStart(win);
	}
	return loadMode;
};

/** Guard against menu accelerator + before-input-event both firing once. */
let loadModeToggleAt = 0;
const toggleLoadMode = () => {
	const now = Date.now();
	if (now - loadModeToggleAt < 500) {
		bootLog(`toggleLoadMode ignored (debounce, mode=${loadMode})`);
		return loadMode;
	}
	loadModeToggleAt = now;
	return setLoadMode(loadMode === 'dev' ? 'static' : 'dev');
};

const stopWatch = () => {
	if (watcher) {
		watcher.close().catch(() => {});
		watcher = null;
	}
	watchRoot = null;
};

const startWatch = rootPath => {
	stopWatch();
	if (!rootPath) return;
	watchRoot = rootPath;
	watcher = watch(rootPath, {
		ignoreInitial: true,
		ignored: WATCH_IGNORED,
		awaitWriteFinish: {
			stabilityThreshold: 300,
			pollInterval: 100
		}
	});
	watcher.on('all', (event, filePath) => {
		if (!win || win.isDestroyed()) return;
		win.webContents.send('fs-change', {event, path: filePath});
	});
};

const isLegacyElectron = () => {
	const major = parseInt(String(process.versions.electron || '0').split('.')[0], 10) || 0;
	return major > 0 && major < 12;
};

/** Normalize Electron 6+ `{canceled,filePaths}` and older `string[]` return shapes. */
const pickOpenPaths = result => {
	if (result == null) return [];
	if (Array.isArray(result)) return result.filter(Boolean);
	if (result.canceled) return [];
	return Array.isArray(result.filePaths) ? result.filePaths.filter(Boolean) : [];
};

const selectRootFolder = async () => {
	const parent = win && !win.isDestroyed() ? win : undefined;
	// alwaysOnTop (legacy debug) buries NSOpenPanel behind the BrowserWindow.
	const wasOnTop = !!(parent && typeof parent.isAlwaysOnTop === 'function' && parent.isAlwaysOnTop());
	if (wasOnTop) parent.setAlwaysOnTop(false);
	if (parent) {
		try {
			parent.show();
			parent.focus();
		} catch (err) { /* ignore */ }
	}

	// Prefer home over macOS default (Documents) for "Open Project".
	const opts = {
		title: 'Open Project Folder',
		defaultPath: app.getPath('home'),
		properties: ['openDirectory', 'createDirectory']
	};

	bootLog('selectRootFolder: showing dialog');
	let result;
	try {
		// Sync dialog is more reliable on Electron 11 / Yosemite (promise + DevTools races).
		if (isLegacyElectron() && typeof dialog.showOpenDialogSync === 'function') {
			result = parent
				? dialog.showOpenDialogSync(parent, opts)
				: dialog.showOpenDialogSync(opts);
		} else {
			result = parent
				? await dialog.showOpenDialog(parent, opts)
				: await dialog.showOpenDialog(opts);
		}
	} catch (err) {
		bootLog(`selectRootFolder dialog error ${err && err.message ? err.message : err}`);
		console.error('selectRootFolder dialog failed', err);
		return null;
	} finally {
		if (wasOnTop && parent && !parent.isDestroyed()) parent.setAlwaysOnTop(true);
	}

	const filePaths = pickOpenPaths(result);
	bootLog(`selectRootFolder: paths=${JSON.stringify(filePaths)}`);
	if (!filePaths[0]) return null;

	const root = await fileUtil.openRoot(filePaths[0]);
	if (root && root.path) {
		startWatch(root.path);
	}
	return root;
};

const confirmDiscardIfDirty = async () => {
	if (!dirty || !win || win.isDestroyed()) return true;
	const {response} = await dialog.showMessageBox(win, {
		type: 'warning',
		buttons: ['Cancel', 'Discard'],
		defaultId: 0,
		cancelId: 0,
		title: 'Unsaved changes',
		message: 'You have unsaved changes. Discard and quit?'
	});
	return response === 1;
};

const requestClose = async () => {
	if (!(await confirmDiscardIfDirty())) return false;
	allowClose = true;
	stopWatch();
	if (win && !win.isDestroyed()) {
		win.close();
	}
	app.quit();
	return true;
};

const createWindow = () => {
	const icon = loadAppIcon();
	// Electron 11 / Yosemite: frameless + show:false often never surfaces a window
	// (ready-to-show may never fire if the renderer stalls on modern bundle syntax).
	const electronMajor = parseInt(String(process.versions.electron || '0').split('.')[0], 10) || 0;
	const legacyShell = electronMajor > 0 && electronMajor < 12;

	const browserWindow = new BrowserWindow({
		width: 1280,
		height: 800,
		show: legacyShell,
		// Legacy: native frame (frameless often never shows on 10.10). Modern: frameless.
		frame: legacyShell,
		...(icon ? {icon} : {}),
		webPreferences: {
			devTools: true,
			preload: path.join(__dirname, 'preload.js'),
			contextIsolation: true,
			nodeIntegration: false,
			webSecurity: true,
			spellcheck: false
		}
	});

	const reveal = () => {
		if (browserWindow.isDestroyed()) return;
		if (icon && typeof browserWindow.setIcon === 'function') {
			browserWindow.setIcon(icon);
		}
		if (!browserWindow.isVisible()) browserWindow.show();
		browserWindow.focus();
	};

	browserWindow.once('ready-to-show', reveal);
	// Fallback when ready-to-show never fires (common on older Electron).
	setTimeout(reveal, legacyShell ? 1500 : 4000);

	if (legacyShell) {
		// Auto-DevTools on load races first paint on Electron 11 (white screen until refresh).
		// Use View → Toggle DevTools, or ELECTRON_LEGACY_DEVTOOLS=1.
		if (process.env.ELECTRON_LEGACY_DEVTOOLS === '1') {
			try {
				browserWindow.webContents.openDevTools({mode: 'bottom'});
			} catch (err) {
				console.error('openDevTools failed', err);
				browserWindow.webContents.openDevTools();
			}
		}
		// Optional bring-to-front while debugging; leave off by default so
		// native open/save panels are not hidden behind the window.
		if (process.env.ELECTRON_LEGACY_ALWAYS_ON_TOP === '1') {
			browserWindow.setAlwaysOnTop(true);
		}
	}

	browserWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
		const lineOut = `[renderer L${level}] ${message} (${sourceId}:${line})\n`;
		if (level >= 2) console.error(lineOut.trim());
		try {
			fs.appendFileSync(path.join(app.getPath('userData'), 'renderer.log'), lineOut);
		} catch (err) { /* ignore */ }
	});

	browserWindow.on('close', e => {
		if (allowClose || !dirty) {
			stopWatch();
			return;
		}
		e.preventDefault();
		confirmDiscardIfDirty().then(ok => {
			if (!ok) return;
			allowClose = true;
			stopWatch();
			if (!browserWindow.isDestroyed()) browserWindow.close();
			app.quit();
		});
	});

	bootLog(`createWindow loadMode=${loadMode} legacyShell=${legacyShell}`);
	browserWindow.webContents.on('dom-ready', () => {
		bootLog('dom-ready');
		browserWindow.webContents.executeJavaScript(`
			window.addEventListener('error', function (e) {
				window.__iblokzErr = String(e.message || e.error || e);
			});
			window.addEventListener('unhandledrejection', function (e) {
				window.__iblokzErr = String((e.reason && e.reason.message) || e.reason || e);
			});
			true
		`).catch(err => bootLog(`dom-ready inject failed ${err}`));
	});
	browserWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
		const start = resolveStart();
		bootLog(`did-fail-load code=${code} desc=${desc} url=${url}`);
		console.error('did-fail-load', {code, desc, url, start});
		reveal();
	});
browserWindow.webContents.on('did-finish-load', () => {
		bootLog('did-finish-load');
		if (!browserWindow.isDestroyed()) {
			browserWindow.webContents.send('load-mode', loadMode);
			browserWindow.webContents.send('host-theme', hostTheme);
		}
		browserWindow.webContents.executeJavaScript(
			`({href: location.href, bodyKids: document.body ? document.body.children.length : -1, title: document.title, scripts: document.scripts.length, err: window.__iblokzErr || null})`
		).then(info => {
			bootLog(`page ${JSON.stringify(info)}`);
		}).catch(err => bootLog(`executeJavaScript failed ${err}`));
		reveal();
		if (pendingInitialTarget) {
			const t = pendingInitialTarget;
			pendingInitialTarget = null;
			browserWindow.webContents.send('open-path', t);
			bootLog(`cli: sent open-path ${JSON.stringify(t)}`);
		}
	});
	// CmdOrCtrl+Shift+H — sole handler (menu accel would double-fire with this).
	browserWindow.webContents.on('before-input-event', (event, input) => {
		if (input.type !== 'keyDown' || input.isAutoRepeat) return;
		if (!input.control && !input.meta) return;
		if (!input.shift || input.alt) return;
		if (String(input.key || '').toLowerCase() !== 'h') return;
		event.preventDefault();
		toggleLoadMode();
	});
	// Electron has no Chromium default context menu — wire a minimal one.
	// Copy uses params.selectionText: opening the menu can clear the live selection,
	// so role:'copy' often pastes nothing in contenteditable editors.
	browserWindow.webContents.on('context-menu', (_event, params) => {
		const {editFlags} = params;
		const isEditable = !!params.isEditable;
		const selectionText = params.selectionText != null ? String(params.selectionText) : '';
		const hasSelection = !!selectionText;
		const copyItem = {
			label: 'Copy',
			enabled: hasSelection || !!editFlags.canCopy,
			click: () => {
				if (selectionText) clipboard.writeText(selectionText);
				else browserWindow.webContents.copy();
			}
		};
		const items = [];
		if (isEditable) {
			items.push(
				{role: 'undo', enabled: !!editFlags.canUndo},
				{role: 'redo', enabled: !!editFlags.canRedo},
				{type: 'separator'},
				{role: 'cut', enabled: !!editFlags.canCut && hasSelection},
				copyItem,
				{role: 'paste', enabled: !!editFlags.canPaste},
				{role: 'selectAll', enabled: !!editFlags.canSelectAll}
			);
		} else if (hasSelection) {
			items.push(copyItem);
			if (editFlags.canSelectAll) {
				items.push({role: 'selectAll'});
			}
		}
		if (!app.isPackaged || process.env.ELECTRON_ENABLE_INSPECT === '1') {
			if (items.length) items.push({type: 'separator'});
			items.push({
				label: 'Inspect Element',
				click: () => {
					browserWindow.webContents.inspectElement(params.x, params.y);
					if (!browserWindow.webContents.isDevToolsOpened()) {
						browserWindow.webContents.openDevTools({mode: 'detach'});
					}
				}
			});
		}
		if (!items.length) return;
		Menu.buildFromTemplate(items).popup({window: browserWindow});
	});
	applyStart(browserWindow);

	return browserWindow;
};

let settings = {windows: {singleInstance: false}};
try {
	settings = loadSettings(app.getPath('userData'));
} catch (err) {
	bootLog(`settings load failed ${err && err.message ? err.message : err}`);
}
bootLog(`settings ${JSON.stringify(settings)}`);
const singleInstance = !!(settings.windows && settings.windows.singleInstance);

const openUserSettings = () => {
	const filePath = userSettingsPath(app.getPath('userData'));
	shell.openPath(filePath).catch(err => {
		bootLog(`openUserSettings failed ${err && err.message ? err.message : err}`);
	});
};

const registerIpc = () => {
	ipcMain.handle('selectRootFolder', () => selectRootFolder());
	ipcMain.handle('openRootFolder', async (_ev, dirPath) => {
		if (!dirPath || typeof dirPath !== 'string') return null;
		try {
			const root = await fileUtil.openRoot(dirPath);
			if (root && root.path) startWatch(root.path);
			return root;
		} catch (err) {
			console.error('openRootFolder failed', dirPath, err);
			return null;
		}
	});
	ipcMain.handle('listDir', (_ev, dirPath) => fileUtil.listDir(dirPath));
	ipcMain.handle('readFile', (_ev, filePath) => fileUtil.read(filePath));
	ipcMain.handle('readFileSample', (_ev, filePath, maxBytes) =>
		fileUtil.readSample(filePath, maxBytes));
	ipcMain.handle('readFileDataUrl', (_ev, filePath) => fileUtil.readDataUrl(filePath));
	ipcMain.handle('writeFile', (_ev, filePath, content) => fileUtil.write(filePath, content));
	ipcMain.handle('mkdir', (_ev, dirPath, name) => fileUtil.mkdir(dirPath, name));
	ipcMain.handle('createFile', (_ev, dirPath, name, content) =>
		fileUtil.createFile(dirPath, name, content));
	ipcMain.handle('renamePath', (_ev, oldPath, newName) => fileUtil.rename(oldPath, newName));
	ipcMain.handle('removePath', (_ev, targetPath, opts) => fileUtil.remove(targetPath, opts));
	ipcMain.handle('setDirty', (_ev, value) => {
		dirty = !!value;
		return dirty;
	});
	ipcMain.handle('minimize', () => {
		if (win) win.minimize();
	});
	ipcMain.handle('toggleMaximize', () => {
		if (!win) return false;
		if (win.isMaximized()) {
			win.unmaximize();
			return false;
		}
		win.maximize();
		return true;
	});
	ipcMain.handle('close', () => requestClose());
	ipcMain.on('getLoadModeSync', event => {
		event.returnValue = loadMode;
	});
	ipcMain.handle('getLoadMode', () => loadMode);
	ipcMain.handle('toggleLoadMode', () => toggleLoadMode());
	ipcMain.on('getHostThemeSync', event => {
		event.returnValue = getHostThemePayload();
	});
	ipcMain.handle('getHostTheme', () => getHostThemePayload());
	ipcMain.on('getSettingsSync', event => {
		event.returnValue = settings;
	});
	ipcMain.handle('getSettings', () => settings);

	const resolveGitCwd = cwd => {
		if (!cwd || typeof cwd !== 'string') {
			return {ok: false, error: 'Missing project path'};
		}
		if (!watchRoot) {
			return {ok: false, error: 'No project open'};
		}
		const resolved = path.resolve(cwd);
		const rootResolved = path.resolve(watchRoot);
		const underRoot = resolved === rootResolved
			|| resolved.startsWith(rootResolved + path.sep);
		if (!underRoot) {
			return {ok: false, error: 'Path outside project'};
		}
		return {ok: true, cwd: resolved};
	};

	const runGit = async (cwd, args, failLabel) => {
		const gate = resolveGitCwd(cwd);
		if (!gate.ok) return gate;
		try {
			const {stdout} = await execFileAsync(
				'git',
				args,
				{cwd: gate.cwd, maxBuffer: 2 * 1024 * 1024, windowsHide: true}
			);
			return {ok: true, stdout: String(stdout || '')};
		} catch (err) {
			if (err && err.code === 'ENOENT') {
				return {ok: false, error: 'git not found'};
			}
			const stderr = err && err.stderr != null ? String(err.stderr).trim() : '';
			const stdout = err && err.stdout != null ? String(err.stdout).trim() : '';
			// Prefer git's own output; Node's "Command failed: git …" line is noise.
			let message = [stderr, stdout].filter(Boolean).join('\n').trim();
			if (!message && err && err.message) {
				message = String(err.message)
					.replace(/^Command failed:\s*[^\n]+\n?/i, '')
					.trim() || String(err.message);
			}
			if (message.length > 600) {
				message = `${message.slice(0, 597)}…`;
			}
			return {ok: false, error: message || failLabel};
		}
	};

	/** Relative project paths only — no abs paths, no `..` segments. */
	const normalizeRelPaths = paths => {
		if (!Array.isArray(paths)) {
			return {ok: false, error: 'Invalid paths'};
		}
		const out = [];
		for (let i = 0; i < paths.length; i++) {
			const raw = paths[i];
			if (typeof raw !== 'string' || !raw.trim()) {
				return {ok: false, error: 'Invalid path'};
			}
			const normalized = raw.replace(/\\/g, '/').replace(/^\/+/, '');
			if (!normalized || normalized.split('/').includes('..')) {
				return {ok: false, error: 'Invalid path'};
			}
			out.push(normalized);
		}
		return {ok: true, paths: out};
	};

	// -uall: every untracked file. Do NOT combine with --ignored here — that dumps
	// every file under node_modules/.parcel-cache and blows maxBuffer.
	ipcMain.handle('gitStatus', (_ev, cwd) =>
		runGit(cwd, ['status', '--porcelain=v1', '-b', '-uall'], 'git status failed'));
	// Compact ignored stubs (dirs as `dir/`, not full trees) for Explorer mute.
	ipcMain.handle('gitLsIgnored', (_ev, cwd) =>
		runGit(
			cwd,
			['ls-files', '-o', '-i', '--exclude-standard', '--directory'],
			'git ls-files ignored failed'
		));
	// Parents + decorations + author/date for Commits graph (topo order).
	ipcMain.handle('gitLog', (_ev, cwd) =>
		runGit(
			cwd,
			[
				'log',
				'-n', '50',
				'--topo-order',
				'--decorate=short',
				'--format=%h%x09%p%x09%D%x09%an%x09%aI%x09%s'
			],
			'git log failed'
		));
	ipcMain.handle('gitShow', (_ev, cwd, relPath) => {
		if (!relPath || typeof relPath !== 'string') {
			return Promise.resolve({ok: false, error: 'Missing path'});
		}
		const normalized = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
		if (!normalized || normalized.split('/').includes('..')) {
			return Promise.resolve({ok: false, error: 'Invalid path'});
		}
		return runGit(cwd, ['show', `HEAD:${normalized}`], 'git show failed');
	});
	// Full commit metadata + numstat for hover/expand.
	ipcMain.handle('gitCommitDetail', (_ev, cwd, hash) => {
		if (!hash || typeof hash !== 'string' || !/^[0-9a-f]{4,40}$/i.test(hash)) {
			return Promise.resolve({ok: false, error: 'Invalid commit'});
		}
		return runGit(
			cwd,
			[
				'show',
				'--numstat',
				'--format=%H%x09%h%x09%an%x09%ae%x09%aI%x09%s%x00%b%x00',
				hash
			],
			'git show commit failed'
		);
	});
	// Write ops: fixed argv shapes only (paths validated, no shell).
	// paths === null → all; else non-empty relative path list.
	ipcMain.handle('gitAdd', (_ev, cwd, paths) => {
		if (paths == null) {
			return runGit(cwd, ['add', '-A'], 'git add failed');
		}
		const norm = normalizeRelPaths(paths);
		if (!norm.ok) return Promise.resolve(norm);
		if (!norm.paths.length) {
			return Promise.resolve({ok: false, error: 'No paths'});
		}
		return runGit(cwd, ['add', '--'].concat(norm.paths), 'git add failed');
	});
	ipcMain.handle('gitUnstage', (_ev, cwd, paths) => {
		if (paths == null) {
			return runGit(cwd, ['restore', '--staged', '--', '.'], 'git unstage failed');
		}
		const norm = normalizeRelPaths(paths);
		if (!norm.ok) return Promise.resolve(norm);
		if (!norm.paths.length) {
			return Promise.resolve({ok: false, error: 'No paths'});
		}
		return runGit(
			cwd,
			['restore', '--staged', '--'].concat(norm.paths),
			'git unstage failed'
		);
	});
	ipcMain.handle('gitCommit', (_ev, cwd, message) => {
		if (typeof message !== 'string' || !message.trim()) {
			return Promise.resolve({ok: false, error: 'Empty commit message'});
		}
		// Single -m keeps subject+body; newlines in the arg are fine (no shell).
		return runGit(cwd, ['commit', '-m', message], 'git commit failed');
	});
	ipcMain.handle('gitPull', (_ev, cwd) =>
		runGit(cwd, ['pull', '--ff-only'], 'git pull failed'));
	ipcMain.handle('gitPush', (_ev, cwd) =>
		runGit(cwd, ['push'], 'git push failed'));
	ipcMain.handle('gitFetch', (_ev, cwd) =>
		runGit(cwd, ['fetch'], 'git fetch failed'));
};

const buildAppMenu = () => {
	const electronMajor = parseInt(String(process.versions.electron || '0').split('.')[0], 10) || 0;
	const openProjectItem = {
		label: 'Open Project…',
		accelerator: 'CmdOrCtrl+O',
		click: () => {
			if (!win || win.isDestroyed()) return;
			win.webContents.send('open-folder-request');
		}
	};
	const openSettingsItem = {
		label: 'Open Settings File…',
		click: () => openUserSettings()
	};
	const menuTemplate = [
		{
			label: app.name || 'iBloKz IDE',
			submenu: [
				{role: 'about'},
				{type: 'separator'},
				{role: 'quit'}
			]
		},
		{
			label: 'File',
			submenu: [
				openProjectItem,
				{type: 'separator'},
				openSettingsItem
			]
		},
		{
			label: 'Edit',
			submenu: [
				{role: 'undo'},
				{role: 'redo'},
				{type: 'separator'},
				{role: 'cut'},
				{role: 'copy'},
				{role: 'paste'},
				{role: 'selectall'}
			]
		},
		{
			label: 'View',
			submenu: [
				{role: 'reload'},
				{role: 'toggledevtools'},
				{type: 'separator'},
				{role: 'togglefullscreen'}
			]
		}
	];
	// Always set File → Open Project so Cmd/Ctrl+O works (renderer hotkey defers to this).
	Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));
	if (electronMajor > 0 && electronMajor < 12) {
		bootLog('legacy: application menu set');
	}
};

const startApp = () => {
	app.whenReady().then(() => {
		registerIpc();

		hostTheme = toHostThemePayload(detectHostTheme());
		bootLog(`hostTheme initial ${JSON.stringify(hostTheme)}`);
		startHostThemeWatch();

		const icon = loadAppIcon();
		// Dev / unpackaged: BrowserWindow.icon does not set the macOS Dock icon.
		if (icon && process.platform === 'darwin' && app.dock) {
			app.dock.setIcon(icon);
		}

		buildAppMenu();

		win = createWindow();

		app.on('activate', () => {
			if (BrowserWindow.getAllWindows().length === 0) {
				allowClose = false;
				win = createWindow();
			}
		});
	});

	app.on('window-all-closed', () => {
		stopWatch();
		stopHostThemeWatch();
		if (process.platform !== 'darwin') app.quit();
	});

	app.on('will-quit', () => {
		stopHostThemeWatch();
	});
};

if (singleInstance) {
	const gotLock = app.requestSingleInstanceLock();
	if (!gotLock) {
		app.quit();
	} else {
		const handleExternalOpen = (raw, cwd) => {
			const target = resolveInitialTarget(raw, cwd);
			if (!target) return;
			if (!win || win.isDestroyed()) { pendingInitialTarget = target; return; }
			win.webContents.send('open-path', target);
			if (win.isMinimized()) win.restore();
			win.show(); win.focus();
		};
		app.on('second-instance', (_ev, argv, workingDirectory) => {
			if (!win || win.isDestroyed()) return;
			if (win.isMinimized()) win.restore();
			win.show(); win.focus();
			const args = Array.isArray(argv) ? argv : [];
			const parsed = parseCliArgs(['', ...args.slice(1)]);
			const cwd = workingDirectory || undefined;
			// Only honor -n/--new-window from *this* launch — not the first process's argv.
			if (parsed.forceNewWindow) {
				pendingInitialTarget = parsed.rawTarget
					? resolveInitialTarget(parsed.rawTarget, cwd)
					: null;
				allowClose = false;
				win = createWindow();
			} else if (parsed.rawTarget) {
				handleExternalOpen(parsed.rawTarget, cwd);
			}
		});
		app.on('open-file', (ev, filePath) => {
			ev.preventDefault();
			handleExternalOpen(filePath);
		});
		startApp();
	}
} else {
	startApp();
}
