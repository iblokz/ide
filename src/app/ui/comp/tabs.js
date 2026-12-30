import {div, span, button, i} from 'iblokz-snabbdom-helpers';

/**
 * Short relative parent dirs for tab chrome (last `maxSegs` segments).
 * e.g. `/proj/src/app/ui/comp/tabs.js` + root `/proj` → `ui/comp`
 */
export const tabPathContext = (filePath, rootPath, maxSegs = 2) => {
	if (!filePath || typeof filePath !== 'string') return '';
	let rel = filePath.replace(/\\/g, '/');
	const root = rootPath && String(rootPath).replace(/\\/g, '/');
	if (root && (rel === root || rel.startsWith(root + '/'))) {
		rel = rel.slice(root.length).replace(/^\//, '');
	}
	const parts = rel.split('/').filter(Boolean);
	if (parts.length < 2) return '';
	parts.pop();
	const n = Math.max(1, maxSegs | 0);
	return parts.slice(-n).join('/');
};

/** Label children: name[+dirty] then muted relative path. */
export const tabLabelChildren = (tab, rootPath) => {
	const name = (tab && tab.file && tab.file.name) || 'untitled';
	const dirty = !!(tab && tab.dirty);
	const dir = tabPathContext(tab && tab.file && tab.file.path, rootPath);
	return [].concat(
		// Isolate LTR so leading-dot names (`.env`) keep the dot in front.
		span('.tab-name', {
			attrs: {dir: 'ltr'}
		}, [dirty ? `${name} •` : name]),
		// Inner LTR span: outer `.tab-path` is rtl so ellipsis eats the *start*
		// of the path and the trailing segments stay visible.
		dir
			? span('.tab-path', [span('.tab-path-text', [dir])])
			: []
	);
};

export default ({state, actions}) => {
	const tabs = state.tabs || [];
	if (!tabs.length) return null;
	const rootPath = state.project && state.project.path;

	return div('.tab-strip', {
		attrs: {role: 'tablist', 'aria-label': 'Open files'}
	}, tabs.map(tab => {
		const active = tab.id === state.activeTabId;
		const audition = tab.pinned === false;
		const title = (tab.file && (tab.file.path || tab.file.name)) || tab.id;
		return div(`.tab${active ? '.is-active' : ''}${tab.dirty ? '.is-dirty' : ''}${audition ? '.is-audition' : ''}`, {
			attrs: {
				role: 'tab',
				'aria-selected': active ? 'true' : 'false',
				title: audition ? `${title} (preview)` : title
			},
			on: {
				click: ev => {
					if (ev.target.closest && ev.target.closest('.tab-close')) return;
					actions.setActiveTab(tab.id);
				},
				dblclick: ev => {
					if (ev.target.closest && ev.target.closest('.tab-close')) return;
					ev.preventDefault();
					actions.pinTab(tab.id);
				},
				mousedown: ev => {
					// Middle-click close
					if (ev.button !== 1) return;
					ev.preventDefault();
					if (tab.dirty) {
						const ok = window.confirm(`Discard unsaved changes to ${tab.file && tab.file.name}?`);
						if (!ok) return;
					}
					actions.closeTab(tab.id);
				}
			}
		}, [
			span('.tab-label', tabLabelChildren(tab, rootPath)),
			button('.tab-close', {
				attrs: {
					type: 'button',
					'aria-label': `Close ${tab.file && tab.file.name || 'tab'}`,
					title: 'Close'
				},
				on: {
					click: ev => {
						ev.preventDefault();
						ev.stopPropagation();
						if (tab.dirty) {
							const ok = window.confirm(`Discard unsaved changes to ${tab.file && tab.file.name}?`);
							if (!ok) return;
						}
						actions.closeTab(tab.id);
					}
				}
			}, [i('.fa.fa-times')])
		]);
	}));
};
