import {button, header, h1, span, i} from 'iblokz-snabbdom-helpers';
import svgHamburger from './comp/svg/hamburger';
import {isStartView} from '../util/project';
import {isElectron, showWindowControls} from '../util/platform';
import {formatHotkey, chordForAction} from '../util/hotkey';
import hotkeyMap from '../../../config/hotkeys.yml';
import dropdown from './comp/dropdown';
import tabs from './comp/tabs';
import fileSearch from './comp/file-search';

const ideTitle = 'iBlokz IDE';
const loadModeHotkey = formatHotkey('Mod+Shift+H');

const layoutIcon = name => span(`.layout-icon.${name}`);

const layoutMenuItems = [
	{id: 'left-side-bar', label: 'Left Side Bar', toggleKey: 'leftSideBar'},
	{id: 'right-side-bar', label: 'Right Side Bar', toggleKey: 'rightSideBar'},
	{id: 'bottom-panel', label: 'Bottom Panel', toggleKey: 'bottomPanel'},
	{id: 'preview', label: 'Preview', toggleKey: 'preview'},
	{
		id: 'stack-editors',
		label: 'Stack Editors',
		action: 'toggleEditorArrangement',
		hotkey: formatHotkey(chordForAction(hotkeyMap, 'layout.toggleEditorArrangement'))
	}
].map(item => item.hotkey
	? item
	: Object.assign({}, item, {
		hotkey: formatHotkey(chordForAction(hotkeyMap, `layout.toggle ${item.toggleKey}`))
	}));

const renderLayoutItem = item => span('.layout-option', [
	layoutIcon(item.id),
	span('.layout-label', item.label),
	span('.layout-hotkey', item.hotkey)
]);

const resolveLoadMode = () => {
	if (!isElectron() || typeof window === 'undefined' || !window.app) return null;
	if (typeof window.app.getLoadModeSync === 'function') {
		const mode = window.app.getLoadModeSync();
		if (mode === 'dev' || mode === 'static') return mode;
	}
	if (window.app.loadMode === 'dev' || window.app.loadMode === 'static') {
		return window.app.loadMode;
	}
	try {
		const u = new URL(window.location.href);
		// Any loopback Parcel origin counts as HMR (port may be non-default).
		if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') {
			return 'dev';
		}
	} catch (err) { /* ignore */ }
	return 'static';
};

const isHmrLoadMode = () => resolveLoadMode() === 'dev';

const LONG_PRESS_MS = 500;
let themeLongPressTimer = null;
let themeLongPressFired = false;

const clearThemeLongPress = () => {
	if (themeLongPressTimer) {
		clearTimeout(themeLongPressTimer);
		themeLongPressTimer = null;
	}
};

const canToggleHmr = () => isElectron()
	&& typeof window !== 'undefined'
	&& window.app
	&& typeof window.app.toggleLoadMode === 'function';

const themeToggleOn = actions => {
	const on = {
		click: ev => {
			clearThemeLongPress();
			if (themeLongPressFired) {
				themeLongPressFired = false;
				ev.preventDefault();
				ev.stopPropagation();
				return;
			}
			actions.theme.toggle();
		}
	};
	if (!canToggleHmr()) return on;
	return Object.assign(on, {
		pointerdown: ev => {
			if (ev.pointerType === 'mouse' && ev.button !== 0) return;
			clearThemeLongPress();
			themeLongPressFired = false;
			themeLongPressTimer = setTimeout(() => {
				themeLongPressTimer = null;
				themeLongPressFired = true;
				window.app.toggleLoadMode();
			}, LONG_PRESS_MS);
		},
		pointerup: clearThemeLongPress,
		pointerleave: clearThemeLongPress,
		pointercancel: clearThemeLongPress,
		contextmenu: ev => {
			if (themeLongPressFired || themeLongPressTimer) {
				ev.preventDefault();
				ev.stopPropagation();
			}
		}
	});
};

export default ({state, actions}) => {
	const start = isStartView(state);
	const stackEditors = !start
		&& (state.layout && state.layout.editorArrangement) === 'stack';
	const tabStrip = start || stackEditors ? null : tabs({state, actions});

	const hmr = isHmrLoadMode();

	return header({
		class: { 'is-hmr': hmr },
		on: showWindowControls() ? {
			dblclick: ev => {
				const t = ev.target;
				if (!t || !t.closest) return;
				if (t.closest('button, a, input, .tab, .tab-strip, .file-search, .dropdown, .editor-pane-header')) return;
				if (typeof window.app.toggleMaximize === 'function') {
					window.app.toggleMaximize();
				}
			}
		} : {}
	}, [].concat(
		span('.header-start', [].concat(
			start
				? []
				: button('.menu-toggle', {
					attrs: {'aria-label': 'Toggle sidebar'},
					on: {click: () => actions.layout.toggle('leftSideBar')}
				}, [
					svgHamburger(({state: state.layout.toggles.leftSideBar ? 1 : 0, strokeWidth: '3px', size: 22}))
				]),
			span('.app-icon', {
				attrs: {
					role: 'img',
					'aria-label': 'iBloKz IDE'
				}
			}),
			start ? h1([ideTitle]) : (tabStrip || []),
			start ? [] : fileSearch({state, actions})
		)),
		span('.header-actions', [].concat(
			start ? [] : dropdown('.layout-menu', {
				handle: layoutIcon('menu'),
				itemSelect: (ev, item) => {
					if (item.action === 'toggleEditorArrangement') {
						actions.layout.toggleEditorArrangement();
						return;
					}
					actions.layout.toggle(item.toggleKey);
				},
				items: layoutMenuItems.map(item => ({
					...item,
					active: item.action === 'toggleEditorArrangement'
						? stackEditors
						: !!state.layout.toggles[item.toggleKey]
				})),
				renderItem: renderLayoutItem,
				toLeft: true
			}),
			button('.theme-toggle', {
				attrs: {
					'aria-label': (state.theme && state.theme.mode) === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
					title: (state.theme && state.theme.mode) === 'dark' ? 'Light theme' : 'Dark theme'
				},
				on: themeToggleOn(actions)
			}, [
				i(`.fa.${(state.theme && state.theme.mode) === 'dark' ? 'fa-sun-o' : 'fa-moon-o'}`)
			]),
			showWindowControls() ? [
				button('.window-minimize[aria-label="Minimize"][title="Minimize"]', {
					on: {click: () => window.app.minimize()}
				}, [i('.fa.fa-minus')]),
				button('.window-close[aria-label="Close"][title="Close"]', {
					on: {click: () => window.app.close()}
				}, [i('.fa.fa-close')])
			] : [],
			hmr
				? button('.load-mode-flag.is-hmr', {
					attrs: {
						'aria-label': 'Development HMR — switch to static',
						title: `Development (HMR) — ${loadModeHotkey}`
					},
					on: {
						click: ev => {
							ev.preventDefault();
							if (typeof window.app.toggleLoadMode === 'function') {
								window.app.toggleLoadMode();
							}
						}
					}
				})
				: []
		))
	));
};
