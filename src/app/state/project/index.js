import {obj} from 'iblokz-data';
import {dispatch} from 'iblokz-state';
import {
	isImageFile,
	isPdfFile,
	fileKind,
	hashPath,
	collectExpandedPaths,
	reapplyExpandedPaths,
	looksBinary,
	BINARY_SAMPLE_BYTES
} from '../../util/file-tree';
import {pushRecent, removeRecent as dropRecent, pickNextRecent, RECENT_PAGE} from '../../util/recent';
import {
	sessionKey,
	loadSession,
	beginSessionRestore,
	endSessionRestore,
	sessionStillCurrent,
	fileStubFromPath,
	resolveFileInTree
} from '../../util/session.js';
import {clearEditorconfigCache, resolveIndent, DEFAULT_INDENT} from '../../util/editorconfig.js';
import {getFs, probeCapabilities, resetFs} from '../../adapters/fs';
import {
	emptyTabFields,
	emptyHistory,
	createTextTab,
	createImageTab,
	createPdfTab,
	projectActive,
	mapActiveTab,
	findTabIndexByPath
} from '../../util/tabs';
import {resolveOpenMode, getOpenPositioning} from '../../util/app-settings.js';
import {asPdfDisplayUrl, revokeDisplayUrl} from '../../util/object-url.js';
import {openTab, activateTabId} from '../tabs/index.js';
import {initial as layoutInitial} from '../layout/index.js';
import {initial as previewInitial} from '../preview/index.js';
import {
	initial as fileTreeInitial,
	slice as fileTreeSlice,
	patch as patchFileTree,
	safeSelectedPath
} from '../file-tree/index.js';
import find from '../find';
import fileSearch from '../file-search';

const openOptsFrom = opts => {
	const mode = (opts && opts.mode)
		|| resolveOpenMode((opts && opts.source) || 'tree');
	return {
		mode,
		openPositioning: (opts && opts.openPositioning) || getOpenPositioning()
	};
};

const emptyFind = find.initial || {open: false, query: '', caseSensitive: false};
const emptyFileSearch = fileSearch.initial || {
	open: false,
	query: '',
	activeIndex: 0,
	index: null,
	indexPath: null,
	indexing: false
};

/** Open-project pointer (`null` fields = no folder). Nested under `state.project`. */
export const initial = {
	id: null,
	name: null,
	path: null
};

const revokeFileUrl = file => {
	if (!file || !file.url) return;
	const fs = getFs();
	if (typeof fs.revokeObjectUrl === 'function') {
		fs.revokeObjectUrl(file.url);
	}
	revokeDisplayUrl(file.url);
};

const clearFileSearchUi = state => obj.patch(
	state,
	'fileSearch',
	Object.assign({}, state.fileSearch || emptyFileSearch, {
		open: false,
		query: '',
		activeIndex: 0
	})
);

/** Clear tabs / find UI when opening or switching project. */
const clearOpenFile = state => {
	((state && state.tabs) || []).forEach(tab => {
		revokeFileUrl(tab && tab.file);
	});
	return Object.assign({}, emptyTabFields(), {
		tabs: [],
		activeTabId: null,
		fileTree: Object.assign({}, fileTreeInitial),
		find: emptyFind,
		fileSearch: emptyFileSearch
	});
};

const loadFile = (file, opts) => state => {
	const openOpts = openOptsFrom(opts);
	const base = clearFileSearchUi(
		openTab(createTextTab(file, {pinned: openOpts.mode !== 'audition'}), openOpts)(state)
	);
	const tree = fileTreeSlice(base);
	return patchFileTree(base, {
		selectedPath: safeSelectedPath(base, file.path),
		pendingDeletePath: tree.pendingDeletePath === file.path
			? tree.pendingDeletePath
			: null
	});
};

const loadFileWithIndent = (file, sourcePatch, opts) => state => {
	const base = Object.assign({}, file, sourcePatch || {});
	const rootPath = state.project && state.project.path;
	resolveIndent(getFs(), base.path, rootPath)
		.catch(err => {
			console.warn('[editorconfig] resolve failed', err);
			return DEFAULT_INDENT;
		})
		.then(indent => {
			dispatch(loadFile(
				Object.assign({}, base, {indent: indent || DEFAULT_INDENT}),
				opts
			));
		});
	return state;
};

const loadImage = (file, opts) => state => {
	const openOpts = openOptsFrom(opts);
	const base = clearFileSearchUi(
		openTab(createImageTab(file, {pinned: openOpts.mode !== 'audition'}), openOpts)(state)
	);
	const tree = fileTreeSlice(base);
	return patchFileTree(base, {
		selectedPath: safeSelectedPath(base, file.path),
		pendingDeletePath: tree.pendingDeletePath === file.path
			? tree.pendingDeletePath
			: null
	});
};

const openImage = (file, opts) => {
	if (typeof file.url === 'string' && file.url) {
		return loadImage(file, opts);
	}
	const fs = getFs();
	if (typeof fs.getObjectUrl !== 'function') {
		console.error('getObjectUrl not available on FS backend', fs.id);
		return state => state;
	}
	return fs.getObjectUrl(file)
		.then(url => loadImage(Object.assign({}, file, {url, kind: 'image'}), opts))
		.catch(err => {
			console.error('openImage failed', file && file.path, err);
			return state => state;
		});
};

/** Ensure the file-preview column is visible (PDFs only render there). */
const ensureFilePreviewOpen = state => {
	let next = state;
	const toggles = (next.layout && next.layout.toggles) || {};
	if (!toggles.preview) {
		next = obj.patch(next, ['layout', 'toggles', 'preview'], true);
	}
	next = obj.patch(next, ['preview', 'mode'], 'file');
	return next;
};

const loadPdf = (file, opts) => state => {
	const openOpts = openOptsFrom(opts);
	const base = ensureFilePreviewOpen(clearFileSearchUi(
		openTab(createPdfTab(file, {pinned: openOpts.mode !== 'audition'}), openOpts)(state)
	));
	const tree = fileTreeSlice(base);
	return patchFileTree(base, {
		selectedPath: safeSelectedPath(base, file.path),
		pendingDeletePath: tree.pendingDeletePath === file.path
			? tree.pendingDeletePath
			: null
	});
};

const openPdf = (file, opts) => {
	const fs = getFs();
	const finish = url => asPdfDisplayUrl(url)
		.then(displayUrl => loadPdf(
			Object.assign({}, file, {url: displayUrl, kind: 'pdf'}),
			opts
		));

	if (typeof file.url === 'string' && file.url) {
		return finish(file.url).catch(err => {
			console.error('openPdf failed', file && file.path, err);
			return state => state;
		});
	}
	if (typeof fs.getObjectUrl !== 'function') {
		console.error('getObjectUrl not available on FS backend', fs.id);
		return state => state;
	}
	return fs.getObjectUrl(file)
		.then(finish)
		.catch(err => {
			console.error('openPdf failed', file && file.path, err);
			return state => state;
		});
};

const skipBinary = (filePath) => {
	console.warn('Skipping binary file', filePath);
	return state => state;
};

const loadTextIfNotBinary = (file, source, opts) => {
	if (typeof source !== 'string') {
		throw new Error('File read did not return text');
	}
	if (looksBinary(source)) return skipBinary(file && file.path);
	return loadFileWithIndent(file, {source, kind: 'text'}, opts);
};

/**
 * @param {object} file
 * @param {{mode?: 'audition'|'pinned', source?: 'tree'|'quickOpen'|'pin'|'session'}} [opts]
 */
export const openFile = (file, opts) => {
	if (!file || file.isDir) return state => state;

	const kind = file.kind || fileKind(file.name, file.ext);
	if (kind === 'image' || isImageFile(file.name, file.ext)) {
		return openImage(file, opts);
	}
	if (kind === 'pdf' || isPdfFile(file.name, file.ext)) {
		return openPdf(file, opts);
	}
	if (kind === 'binary' || file.readable === false) {
		return state => state;
	}
	if (typeof file.source === 'string') {
		if (looksBinary(file.source)) return skipBinary(file.path);
		return loadFileWithIndent(file, null, opts);
	}

	const fs = getFs();
	const isDirErr = err => {
		const code = err && err.code;
		const msg = String((err && err.message) || err || '');
		return code === 'EISDIR' || /EISDIR/i.test(msg);
	};
	const failOpen = err => {
		if (!isDirErr(err)) {
			console.error('openFile failed', file && file.path, err);
		}
		return state => state;
	};
	const readText = () => fs.readFile(file)
		.then(source => loadTextIfNotBinary(file, source, opts));

	// Cheap prefix sniff when the backend supports it (Electron / web).
	if (typeof fs.readFileSample === 'function') {
		return fs.readFileSample(file, BINARY_SAMPLE_BYTES)
			.then(sample => {
				if (looksBinary(sample)) return skipBinary(file.path);
				return readText();
			})
			.catch(failOpen);
	}

	return readText().catch(failOpen);
};

const layoutFromSession = (state, session) => {
	const sideBarSection = (state.layout && state.layout.sideBarSection)
		|| layoutInitial.sideBarSection
		|| 'fileTree';
	const editorCollapsed = (state.layout && state.layout.editorCollapsed) || [];
	if (session && session.layout) {
		return {
			toggles: Object.assign({}, layoutInitial.toggles, session.layout.toggles || {}),
			dim: Object.assign({}, layoutInitial.dim, (state.layout && state.layout.dim) || {}, session.layout.dim || {}),
			sideBarSection,
			editorArrangement: session.layout.editorArrangement === 'stack' ? 'stack' : 'tabs',
			editorCollapsed
		};
	}
	return {
		toggles: Object.assign({}, layoutInitial.toggles, state.layout && state.layout.toggles, {
			leftSideBar: true
		}),
		dim: Object.assign({}, layoutInitial.dim, state.layout && state.layout.dim),
		sideBarSection,
		editorArrangement: (state.layout && state.layout.editorArrangement) === 'stack'
			? 'stack'
			: 'tabs',
		editorCollapsed
	};
};

const previewFromSession = session => {
	if (session && session.preview) {
		return Object.assign({}, previewInitial, {
			mode: session.preview.mode,
			url: session.preview.url,
			input: session.preview.input,
			reloadToken: 0
		});
	}
	return Object.assign({}, previewInitial);
};

/** Re-expand saved folders after project switch (listDir depth order). */
const restoreSessionExpanded = async (session, filesTree, projectPath, token) => {
	const expandedPaths = (session && session.expandedPaths) || [];
	let tree = filesTree || [];
	if (!expandedPaths.length) return tree;
	const fs = getFs();
	tree = await reapplyExpandedPaths(fs, tree, expandedPaths, projectPath);
	if (!sessionStillCurrent(token)) return tree;
	const projectId = projectPath;
	dispatch(state => {
		const cur = state.project && (state.project.path || state.project.id);
		if (cur !== projectId) return state;
		return patchFileTree(state, {nodes: tree});
	});
	return tree;
};

/** Re-open saved tab paths after project switch (disk read; skips missing files). */
const restoreSessionTabs = async (session, filesTree, token) => {
	const paths = (session && session.tabPaths) || [];
	if (!paths.length) return;
	const activePath = session.activePath;
	const ordered = activePath
		? paths.filter(p => p !== activePath).concat([activePath])
		: paths.slice();

	for (let i = 0; i < ordered.length; i++) {
		if (!sessionStillCurrent(token)) return;
		const path = ordered[i];
		const node = resolveFileInTree(filesTree, path) || fileStubFromPath(path);
		if (!node || node.isDir || node.readable === false) continue;
		try {
			const result = openFile(node, {source: 'session'});
			const reducer = (result && typeof result.then === 'function')
				? await result
				: result;
			if (!sessionStillCurrent(token)) return;
			if (typeof reducer === 'function') dispatch(reducer);
		} catch (err) {
			console.warn('[session] tab restore skipped', path, err);
		}
	}
	if (activePath && sessionStillCurrent(token)) {
		dispatch(state => {
			const tabs = state.tabs || [];
			const tab = tabs.find(t => t && t.file && t.file.path === activePath);
			if (!tab) return state;
			return activateTabId(state, tab.id);
		});
	}
};

/** Expand folders, then tabs; always clear the restore gate. */
const restoreSessionWorkspace = async (session, filesTree, projectPath, token) => {
	try {
		const tree = await restoreSessionExpanded(session, filesTree, projectPath, token);
		if (!sessionStillCurrent(token)) return;
		await restoreSessionTabs(session, tree, token);
	} finally {
		endSessionRestore(token);
	}
};

const applyProjectResult = (fs, result) => {
	const recentRoots = pushRecent({
		id: result.id,
		name: result.name,
		path: result.path
	});
	const key = sessionKey(result);
	const session = loadSession(key);
	const token = beginSessionRestore();
	clearEditorconfigCache();
	queueMicrotask(() => {
		restoreSessionWorkspace(session, result.filesTree || [], result.path, token);
	});

	return state => Object.assign({}, state, clearOpenFile(state), {
		view: 'workspace',
		fsBackend: fs.id,
		canOpenFolder: true,
		canWrite: result.writable === true,
		projectAccess: result.access || (result.writable ? 'fsa-rw' : 'input'),
		project: {
			id: result.id,
			name: result.name,
			path: result.path
		},
		fileTree: Object.assign({}, fileTreeInitial, {
			nodes: result.filesTree || []
		}),
		recentRoots,
		recentVisible: RECENT_PAGE,
		layout: layoutFromSession(state, session),
		preview: previewFromSession(session)
	});
};

export const openFolder = () => {
	const fs = getFs();
	if (!fs.canOpenFolder) {
		return Promise.resolve(state => Object.assign({}, state, probeCapabilities()));
	}
	return fs.openFolder()
		.then(result => {
			if (!result) return state => Object.assign({}, state, probeCapabilities());
			return applyProjectResult(fs, result);
		})
		.catch(err => {
			console.error(err);
			return state => Object.assign({}, state, probeCapabilities());
		});
};

export const openRecent = root => {
	const fs = getFs();
	if (!root || !root.path) {
		return openFolder();
	}
	if (typeof fs.openFolderByPath === 'function') {
		return fs.openFolderByPath(root.path, root)
			.then(result => {
				if (!result) return openFolder();
				return applyProjectResult(fs, result);
			})
			.catch(err => {
				console.error('openRecent failed', root.path, err);
				return openFolder();
			});
	}
	return openFolder();
};

export const openPath = ({folder, file, line, col}) => {
	const fs = getFs();
	const folderPath = folder && folder.path;
	if (!folderPath) return openFolder();
	const doOpen = fs.openFolderByPath
		? () => fs.openFolderByPath(folderPath, folder)
		: () => fs.openFolder();
	return doOpen()
		.then(result => {
			if (!result) return openFolder();
			const withProject = applyProjectResult(fs, result);
			if (file) {
				const fileNode = {path: file, name: file.split('/').pop() || file, isDir: false};
				queueMicrotask(() => {
					const tryDispatch = typeof dispatch === 'function' ? dispatch : null;
					if (tryDispatch) {
						openFile(fileNode, {mode: 'pinned'}).then(r => { if (typeof r === 'function') tryDispatch(r); }).catch(() => {});
						if (line) queueMicrotask(() => tryDispatch(state => {
							const idx = (state.tabs || []).findIndex(t => t && t.file && t.file.path === file);
							if (idx < 0) return state;
							const tabs = state.tabs.slice();
						tabs[idx] = Object.assign({}, tabs[idx], {gotoLine: line, gotoCol: col || 1});
							return Object.assign({}, state, {tabs});
						}));
					}
				});
			}
			return withProject;
		})
		.catch(err => {
			console.error('openPath failed', folderPath, err);
			return openFolder();
		});
};

/** Switch to next/prev recent project (MRU list). */
const cycleRecent = delta => state => {
	const target = pickNextRecent(state.recentRoots, state.project, delta);
	if (!target) return state;
	openRecent(target).then(reducer => {
		if (typeof reducer === 'function') dispatch(reducer);
	});
	return state;
};

export const nextRecent = () => cycleRecent(1);
export const prevRecent = () => cycleRecent(-1);

/** Drop a project from the MRU recent-roots list (localStorage). */
export const removeRecent = root => state => {
	const recentRoots = dropRecent(root, state.recentRoots || []);
	const visible = typeof state.recentVisible === 'number' ? state.recentVisible : RECENT_PAGE;
	return Object.assign({}, state, {
		recentRoots,
		recentVisible: Math.max(RECENT_PAGE, Math.min(visible, recentRoots.length || RECENT_PAGE))
	});
};

/** Reveal the next page of Explorer recent roots. */
export const loadMoreRecent = () => state => {
	const total = (state.recentRoots || []).length;
	const visible = typeof state.recentVisible === 'number' ? state.recentVisible : RECENT_PAGE;
	return Object.assign({}, state, {
		recentVisible: Math.min(total, visible + RECENT_PAGE)
	});
};

export const refreshFilesTree = (project, prevTree) => {
	const fs = getFs();
	if (!project || !project.path || typeof fs.listDir !== 'function') {
		return state => state;
	}
	const expandedPaths = collectExpandedPaths(prevTree || []);
	const rootNode = {
		id: project.id,
		name: project.name,
		path: project.path,
		isDir: true
	};
	return fs.listDir(rootNode)
		.then(files => {
			const baseTree = [{
				id: project.id,
				name: project.name,
				path: project.path,
				isDir: true,
				ext: false,
				expanded: true,
				childrenLoaded: true,
				files: files || []
			}];
			return reapplyExpandedPaths(fs, baseTree, expandedPaths, project.path)
				.then(nodes => state => {
					const tree = fileTreeSlice(state);
					return Object.assign({}, state, {
						fileTree: Object.assign({}, tree, {
							nodes,
							selectedPath: safeSelectedPath(state, tree.selectedPath),
							treeEdit: null
						}),
						fileSearch: Object.assign({}, state.fileSearch || emptyFileSearch, {
							index: null,
							indexPath: null,
							indexing: false
						})
					});
				});
		})
		.catch(err => {
			console.error('refreshFilesTree failed', project.path, err);
			return state => state;
		});
};

export const markExternalChange = filePath => state => {
	if (!filePath) return state;
	const tabs = state.tabs || [];
	const idx = findTabIndexByPath(tabs, filePath);
	if (idx < 0) return state;
	const tab = tabs[idx];
	if (!tab.dirty) return state;
	const nextTabs = tabs.slice();
	nextTabs[idx] = Object.assign({}, tab, {externalChange: filePath});
	return projectActive(Object.assign({}, state, {tabs: nextTabs}));
};

/**
 * Re-read an open file from disk into its tab.
 * No-ops if the tab is missing or dirty (dirty → markExternalChange).
 * Unlike openFile/openTab, this updates source in place instead of only activating.
 */
export const reloadFile = file => {
	if (!file || !file.path || file.isDir) {
		return Promise.resolve(state => state);
	}

	const path = file.path;
	const kind = file.kind || fileKind(file.name, file.ext);
	const fs = getFs();

	const applyTextReload = source => state => {
		const tabs = state.tabs || [];
		const idx = findTabIndexByPath(tabs, path);
		if (idx < 0) return state;
		const tab = tabs[idx];
		if (tab.dirty) return markExternalChange(path)(state);
		const nextFile = Object.assign({}, tab.file, file, {source, kind: kind || tab.file.kind});
		const nextTabs = tabs.slice();
		nextTabs[idx] = Object.assign({}, tab, {
			file: nextFile,
			source,
			dirty: false,
			externalChange: null,
			saveError: null,
			history: emptyHistory(tab.type, source)
		});
		return projectActive(Object.assign({}, state, {tabs: nextTabs}));
	};

	const applyObjectUrlReload = (url, mediaKind) => state => {
		const tabs = state.tabs || [];
		const idx = findTabIndexByPath(tabs, path);
		if (idx < 0) return state;
		const tab = tabs[idx];
		if (tab.dirty) return markExternalChange(path)(state);
		revokeFileUrl(tab.file);
		const nextFile = Object.assign({}, tab.file, file, {url, kind: mediaKind});
		const nextTabs = tabs.slice();
		nextTabs[idx] = Object.assign({}, tab, {
			file: nextFile,
			source: '',
			type: mediaKind,
			dirty: false,
			externalChange: null,
			saveError: null
		});
		return projectActive(Object.assign({}, state, {tabs: nextTabs}));
	};

	if (kind === 'image' || isImageFile(file.name, file.ext)) {
		if (typeof fs.getObjectUrl !== 'function') {
			return Promise.resolve(state => state);
		}
		return fs.getObjectUrl(file)
			.then(url => applyObjectUrlReload(url, 'image'))
			.catch(err => {
				console.error('reloadFile image failed', path, err);
				return state => state;
			});
	}

	if (kind === 'pdf' || isPdfFile(file.name, file.ext)) {
		if (typeof fs.getObjectUrl !== 'function') {
			return Promise.resolve(state => state);
		}
		return fs.getObjectUrl(file)
			.then(url => asPdfDisplayUrl(url))
			.then(url => applyObjectUrlReload(url, 'pdf'))
			.catch(err => {
				console.error('reloadFile pdf failed', path, err);
				return state => state;
			});
	}

	if (kind === 'binary' || file.readable === false) {
		return Promise.resolve(state => state);
	}

	if (typeof fs.readFile !== 'function') {
		return Promise.resolve(state => state);
	}

	const reloadText = () => fs.readFile(file)
		.then(source => {
			if (typeof source !== 'string') {
				throw new Error('File read did not return text');
			}
			if (looksBinary(source)) {
				console.warn('Skipping binary reload', path);
				return state => state;
			}
			return applyTextReload(source);
		});

	if (typeof fs.readFileSample === 'function') {
		return fs.readFileSample(file, BINARY_SAMPLE_BYTES)
			.then(sample => {
				if (looksBinary(sample)) {
					console.warn('Skipping binary reload', path);
					return state => state;
				}
				return reloadText();
			})
			.catch(err => {
				console.error('reloadFile failed', path, err);
				return state => state;
			});
	}

	return reloadText()
		.catch(err => {
			console.error('reloadFile failed', path, err);
			return state => state;
		});
};

export const refreshFsCapabilities = () => state => {
	resetFs();
	return Object.assign({}, state, probeCapabilities());
};

export const saveFile = (file, source, pickedHandle) => {
	const fs = getFs();
	if (!file || fs.id === 'memory') {
		return Promise.resolve(state => state);
	}
	return fs.writeFile(file, source, pickedHandle)
		.then(result => state => {
			const path = file.path;
			const tabs = state.tabs || [];
			const idx = findTabIndexByPath(tabs, path);
			if (idx < 0) {
				return Object.assign({}, state, {
					dirty: false,
					externalChange: null,
					saveError: null,
					canWrite: state.canWrite || (result && result.method === 'handle'),
					file: Object.assign({}, file, {source})
				});
			}
			const tab = tabs[idx];
			const nextFile = Object.assign({}, tab.file, file, {source});
			const nextTabs = tabs.slice();
			nextTabs[idx] = Object.assign({}, tab, {
				file: nextFile,
				source,
				dirty: false,
				externalChange: null,
				saveError: null
			});
			return projectActive(Object.assign({}, state, {
				tabs: nextTabs,
				canWrite: state.canWrite || (result && result.method === 'handle')
			}));
		})
		.catch(err => {
			console.error('saveFile failed', file && file.path, err);
			const message = (err && err.message) || 'Save failed';
			return state => mapActiveTab(state, tab => Object.assign({}, tab, {saveError: message}));
		});
};

const pathIsUnder = (filePath, rootPath) => {
	if (!filePath || !rootPath) return false;
	if (filePath === rootPath) return true;
	const sep = rootPath.indexOf('\\') >= 0 ? '\\' : '/';
	const prefix = rootPath.endsWith('/') || rootPath.endsWith('\\')
		? rootPath
		: rootPath + sep;
	return String(filePath).indexOf(prefix) === 0;
};

const scheduleTreeRefresh = state => {
	const result = refreshFilesTree(state.project, fileTreeSlice(state).nodes);
	if (result && typeof result.then === 'function') {
		result
			.then(reducer => {
				if (typeof reducer === 'function') dispatch(reducer);
			})
			.catch(err => console.error('refresh after mutation failed', err));
	}
};

const closeTabsUnderPath = (state, rootPath) => {
	const tabs = state.tabs || [];
	const kept = [];
	let closedActive = false;
	tabs.forEach(tab => {
		const p = tab && tab.file && tab.file.path;
		if (pathIsUnder(p, rootPath)) {
			if (tab.id === state.activeTabId) closedActive = true;
			revokeFileUrl(tab.file);
		} else {
			kept.push(tab);
		}
	});
	if (kept.length === tabs.length) return state;
	const activeTabId = closedActive
		? (kept[0] && kept[0].id) || null
		: state.activeTabId;
	return projectActive(Object.assign({}, state, {tabs: kept, activeTabId}));
};

const rewriteTabsAfterRename = (state, oldPath, newPath, newName) => {
	if (!oldPath || !newPath || oldPath === newPath) return state;
	const tabs = state.tabs || [];
	let changed = false;
	const nextTabs = tabs.map(tab => {
		const file = tab && tab.file;
		if (!file || !file.path) return tab;
		let nextPath = null;
		if (file.path === oldPath) nextPath = newPath;
		else if (pathIsUnder(file.path, oldPath)) {
			nextPath = newPath + file.path.slice(oldPath.length);
		}
		if (!nextPath) return tab;
		changed = true;
		const name = file.path === oldPath
			? (newName || file.name)
			: file.name;
		return Object.assign({}, tab, {
			file: Object.assign({}, file, {
				path: nextPath,
				name,
				id: hashPath(nextPath)
			})
		});
	});
	if (!changed) return state;
	const tree = fileTreeSlice(state);
	const prevSel = tree.selectedPath;
	const selectedPath = prevSel === oldPath
		? newPath
		: (pathIsUnder(prevSel, oldPath)
			? newPath + prevSel.slice(oldPath.length)
			: prevSel);
	return projectActive(patchFileTree(
		Object.assign({}, state, {tabs: nextTabs}),
		{
			selectedPath: safeSelectedPath(state, selectedPath),
			pendingDeletePath: null,
			treeEdit: null
		}
	));
};

const guardMutation = (methodName, run) => {
	const fs = getFs();
	if (typeof fs[methodName] !== 'function') {
		return Promise.resolve(state => state);
	}
	return run(fs)
		.catch(err => {
			console.error(`${methodName} failed`, err);
			return state => state;
		});
};

export const createFile = (parent, name) => guardMutation('createFile', fs =>
	fs.createFile(parent, name).then(created => state => {
		if (!state.canWrite) return state;
		scheduleTreeRefresh(state);
		const tree = fileTreeSlice(state);
		return patchFileTree(state, {
			selectedPath: safeSelectedPath(
				state,
				(created && created.path) || tree.selectedPath
			),
			pendingDeletePath: null,
			treeEdit: null
		});
	})
);

export const createFolder = (parent, name) => guardMutation('mkdir', fs =>
	fs.mkdir(parent, name).then(created => state => {
		if (!state.canWrite) return state;
		scheduleTreeRefresh(state);
		const tree = fileTreeSlice(state);
		return patchFileTree(state, {
			selectedPath: safeSelectedPath(
				state,
				(created && created.path) || tree.selectedPath
			),
			pendingDeletePath: null,
			treeEdit: null
		});
	})
);

export const renameItem = (item, newName) => {
	if (!item || !item.path) {
		return Promise.resolve(state => state);
	}
	return guardMutation('rename', fs => {
		// Web FSA: folder rename needs recursive copy; skip for now.
		if (fs.id === 'web' && item.isDir) {
			console.warn('[fs] folder rename is not supported in the browser yet');
			return Promise.resolve(state => state);
		}
		return fs.rename(item, newName).then(result => state => {
			if (!state.canWrite) return state;
			const rootPath = state.project && state.project.path;
			if (rootPath && item.path === rootPath) return state;
			const next = rewriteTabsAfterRename(
				state,
				item.path,
				result && result.path,
				result && result.name
			);
			scheduleTreeRefresh(next);
			return next;
		});
	});
};

export const deleteItem = item => {
	if (!item || !item.path) {
		return Promise.resolve(state => state);
	}
	return guardMutation('remove', fs =>
		fs.remove(item).then(() => state => {
			if (!state.canWrite) return state;
			const rootPath = state.project && state.project.path;
			if (rootPath && item.path === rootPath) return state;
			const tree = fileTreeSlice(state);
			const next = closeTabsUnderPath(patchFileTree(state, {
				selectedPath: tree.selectedPath === item.path
					? null
					: tree.selectedPath,
				pendingDeletePath: null,
				treeEdit: null
			}), item.path);
			scheduleTreeRefresh(next);
			return next;
		})
	);
};

export default {
	initial,
	openFile,
	openFolder,
	openRecent,
	openPath,
	nextRecent,
	prevRecent,
	removeRecent,
	loadMoreRecent,
	refreshFilesTree,
	markExternalChange,
	reloadFile,
	refreshFsCapabilities,
	saveFile,
	createFile,
	createFolder,
	renameItem,
	deleteItem
};
