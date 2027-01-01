'use strict';
// 我的 PDC：公共工具。依赖上游 PADDashFormation 的全局变量
// (formation, solo, teamsCount, Cards, refreshTeamTotalHP 等)。
const MyPDC = (function () {
	const PREFIX = 'mypdc-';
	const listeners = [];
	const teamStats = []; // 每个队伍最近一次计算出的 HP 统计

	function load(key, fallback) {
		try {
			const s = localStorage.getItem(PREFIX + key);
			return s === null ? fallback : JSON.parse(s);
		} catch (e) {
			return fallback;
		}
	}
	function save(key, value) {
		try {
			localStorage.setItem(PREFIX + key, JSON.stringify(value));
		} catch (e) { /* 存储不可用时忽略 */ }
	}

	// 队伍的两个队长 ID（与上游 refreshTeamTotalHP 的逻辑一致）
	function leaderIds(teamIdx) {
		const teams = formation.teams;
		const team = teams[teamIdx];
		if (!team) return [0, 0];
		const [members, , , swapId] = team;
		const l1 = members[swapId || 0]?.id ?? 0;
		let l2;
		if (teamsCount === 2) {
			const other = teams[teamIdx === 1 ? 0 : 1];
			l2 = other?.[0]?.[other?.[3] || 0]?.id ?? 0;
		} else {
			l2 = members[5]?.id ?? 0;
		}
		return [l1, l2];
	}

	function cardName(id) {
		const card = Cards?.[id];
		if (!card) return '';
		return card.otLangName?.chs || card.otLangName?.cht || card.name || '';
	}

	const ATTR_NAMES = ['火', '水', '木', '光', '暗'];

	// 每次上游刷新队伍 HP 时，记下结果并通知自定义模块
	function hookTeamRefresh() {
		if (typeof refreshTeamTotalHP !== 'function' || refreshTeamTotalHP.__mypdc) return;
		const original = refreshTeamTotalHP;
		const wrapped = function (totalDom, team, teamIdx) {
			const out = original.apply(this, arguments);
			if (out && typeof teamIdx === 'number') {
				teamStats[teamIdx] = Object.assign({}, out, { team });
				listeners.forEach(fn => {
					try { fn(teamIdx); } catch (e) { console.error(e); }
				});
			}
			return out;
		};
		wrapped.__mypdc = true;
		refreshTeamTotalHP = wrapped; // eslint-disable-line no-global-assign
	}
	hookTeamRefresh();

	// 2 人协力：两队共用血量，由 refreshFormationTotalHP 计算
	const formationStats = {};
	function hookFormationRefresh() {
		if (typeof refreshFormationTotalHP !== 'function' || refreshFormationTotalHP.__mypdc) return;
		const original = refreshFormationTotalHP;
		const wrapped = function (totalDom) {
			const out = original.apply(this, arguments);
			const bar = totalDom?.querySelector?.('.reduce-details');
			if (bar && bar.tHP) {
				formationStats.tHP = bar.tHP;
				formationStats.tHPNoAwoken = bar.tHPNoAwoken;
				listeners.forEach(fn => {
					try { fn(-1); } catch (e) { console.error(e); }
				});
			}
			return out;
		};
		wrapped.__mypdc = true;
		refreshFormationTotalHP = wrapped; // eslint-disable-line no-global-assign
	}
	hookFormationRefresh();

	function el(tag, attrs, ...children) {
		const node = document.createElement(tag);
		if (attrs) {
			for (const [k, v] of Object.entries(attrs)) {
				if (v === undefined || v === null || v === false) continue;
				if (k === 'class') node.className = v;
				else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
				else if (k === 'value') node.value = v;
				else if (v === true) node.setAttribute(k, '');
				else node.setAttribute(k, v);
			}
		}
		for (const c of children.flat()) {
			if (c === null || c === undefined || c === false) continue;
			node.append(c instanceof Node ? c : document.createTextNode(String(c)));
		}
		return node;
	}

	function fmt(n) {
		if (!Number.isFinite(n)) return '-';
		return Math.round(n).toLocaleString('en-US');
	}

	// 顶部：去掉“帮助和提示”“反馈”，改为来源声明
	window.addEventListener('load', () => {
		const help = document.getElementById('help-link');
		if (!help || document.querySelector('.mypdc-credit')) return;
		const credit = el('span', { class: 'mypdc-credit' },
			'来源：基于 ',
			el('a', { href: 'https://github.com/Mapaler/PADDashFormation', target: '_blank', rel: 'noopener' }, 'PADDashFormation'),
			'（Mapaler，GPL-3.0）修改，功能参考 PDC ダメージ計算（corombo13）。游戏图片与资料版权属于 GungHo Online Entertainment。',
			el('a', { href: 'https://github.com/haizhou85/mypdc-web', target: '_blank', rel: 'noopener' }, '本站源码'));
		help.before(credit);
	});

	// 编辑窗口：把绿色的宠物信息挪到能力值/技能正上方，合成一张卡片；
	// ID 输入、进化链、潜觉留在卡片上方
	window.addEventListener('load', () => {
		const info = document.querySelector('.edit-box .monsterinfo-box');
		const ability = document.querySelector('.edit-box .setting-box .ability-box');
		if (!info || !ability || info.nextElementSibling === ability) return;
		ability.before(info);
		document.body.classList.add('mypdc-merged-card');
	});

	// 截图：宽屏时上游会把队伍信息排成左右两栏，截图成横版；截图时改用竖向排列
	if (typeof captureScreenshot === 'function') {
		captureScreenshot = function (target, filename = 'capture', transparent = true) { // eslint-disable-line no-global-assign
			statusLine?.writeText(localTranslating.status_message.prepare_capture);
			formationBox.classList.remove('edit-code');
			const downLink = controlBox.querySelector('.down-capture');
			// 用窄于 1310px 的虚拟窗口渲染，宽屏两栏布局的媒体查询不生效，直接得到上游的竖向布局
			const options = {
				windowWidth: 1000,
				onclone: doc => { doc.body.classList.remove('side-mode'); doc.querySelectorAll('.mypdc-open-inline').forEach(b => b.remove()); doc.querySelectorAll('.mypdc-has-mon').forEach(x => x.classList.remove('mypdc-has-mon')); },
			};
			if (transparent) options.backgroundColor = null;
			html2canvas(target, options).then(canvas => {
				canvas.toBlob(blob => {
					window.URL.revokeObjectURL(downLink.href);
					downLink.href = URL.createObjectURL(blob);
					downLink.download = `${filename}.png`;
					downLink.click();
					statusLine?.writeText();
				});
			});
		};
	}

	return {
		load, save, leaderIds, cardName, el, fmt, teamStats, formationStats, ATTR_NAMES,
		onTeamUpdate: fn => listeners.push(fn),
	};
})();

// 手机：固定宽度的区块（编队 6/7 列、属性选择、宠物信息等）比屏幕宽时按屏宽等比缩放
(function () {
	const SELECTORS = [
		'.formation-box',
		'.edit-box .search-box #search-attr',
		'.edit-box .search-box .type-list',
		'.edit-box .search-box .selected-awokens-div',
		'.edit-box .search-box .special-filter-list > li',
		'.edit-box .monsterinfo-box',
		'.edit-box .id-string-search',
		'.edit-box .setting-box .row-mon-id',
		'.edit-box .setting-box .row-mon-latent',
		'.edit-box .setting-box .row-ability',
		'.edit-box .button-box',
	];
	// 用 clientWidth：内容比屏幕宽时（三人编队 756 宽），手机和平板的 innerWidth 会被内容撑大，误判成不是手机宽度
	const isPhone = () => document.documentElement.clientWidth <= 700;
	function fitOne(node) {
		node.style.zoom = '';
		if (MyPDC.capturing || !isPhone() || node.offsetParent === null) return; // 生成图片时不缩放（html2canvas 不支持 zoom）
		const W = document.documentElement.clientWidth;
		const r = node.getBoundingClientRect();
		const natural = Math.max(node.scrollWidth, r.width);
		const left = Math.max(0, r.left);
		const avail = W - left - Math.min(left, 8);
		if (natural > avail + 1) node.style.zoom = (avail / natural).toFixed(4);
	}
	let pending = false;
	function fitAll() {
		if (pending) return;
		pending = true;
		requestAnimationFrame(() => {
			pending = false;
			SELECTORS.forEach(sel => document.querySelectorAll(sel).forEach(fitOne));
		});
	}
	window.addEventListener('load', () => {
		fitAll();
		const box = document.querySelector('.edit-box');
		if (box) new MutationObserver(fitAll).observe(box, { attributes: true, attributeFilter: ['class'] });
		document.addEventListener('toggle', fitAll, true);
		document.getElementById('form-id-search')?.addEventListener('change', () => setTimeout(fitAll, 50));
		MyPDC.onTeamUpdate(fitAll);
	});
	window.addEventListener('resize', fitAll);
	window.addEventListener('orientationchange', () => setTimeout(fitAll, 300));
	MyPDC.fit = fitAll;
})();

// 统一用开关（toggle）样式：把 <label><input type=checkbox>文字</label> 改成上游的 input.switch-ipt + label 结构；
// 上游搜索栏里剩下的普通勾选框也加上开关样式
(function () {
	let seq = 0;
	function convertLabelWrapped(root) {
		root.querySelectorAll('label > input[type="checkbox"]:not(.switch-ipt)').forEach(input => {
			const label = input.parentElement;
			if (!input.id) input.id = 'mypdc-sw-' + (++seq);
			input.classList.add('switch-ipt');
			label.htmlFor = input.id;
			label.before(input);
			// 去掉文字前多余的空格
			const first = label.firstChild;
			if (first && first.nodeType === 3) first.textContent = first.textContent.replace(/^\s+/, '');
		});
	}
	const UPSTREAM = ['#fix-main-color', '#consider-equivalent-awoken', '#screenshot-transparent', '#change-swap-to-copy', '#use-side-mode'];
	function convertUpstream() {
		UPSTREAM.forEach(sel => {
			const input = document.querySelector(sel);
			if (input && input.type === 'checkbox' && input.nextElementSibling?.tagName === 'LABEL') input.classList.add('switch-ipt');
		});
	}
	let pending = false;
	function run() {
		if (pending) return;
		pending = true;
		requestAnimationFrame(() => { pending = false; convertLabelWrapped(document); });
	}
	window.addEventListener('load', () => {
		convertUpstream();
		convertLabelWrapped(document);
		new MutationObserver(muts => {
			if (muts.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches?.('label') || n.querySelector?.('label > input[type="checkbox"]'))))) run();
		}).observe(document.body, { childList: true, subtree: true });
	});
})();

// 点队伍里的宠物：已有宠物时直接滚到宠物信息卡片（上游停在搜索栏顶部）；空位仍停在搜索栏，方便找宠物
(function () {
	if (typeof editMember !== 'function') return;
	const orig = editMember;
	let scrollTarget = 'card';
	editMember = function (teamNum, isAssist, indexInTeam) { // eslint-disable-line no-global-assign
		const out = orig.apply(this, arguments);
		const target = scrollTarget;
		try {
			const mon = formation.teams[teamNum]?.[isAssist]?.[indexInTeam];
			// 宽屏左右分栏（side-mode 且宽于 1310px）时编辑框在侧边，不用滚动
			const sideBySide = document.body.classList.contains('side-mode') && window.innerWidth > 1310 && !document.body.classList.contains('mypdc-desk');
			if (mon?.id > 0 && !sideBySide) {
				// 搜索结果列表随后才渲染，上面的高度会变：分几次对齐；用户自己动手滚动后就不再动
				let userMoved = false;
				const stop = () => { userMoved = true; };
				const evs = ['touchstart', 'wheel', 'keydown', 'mousedown'];
				evs.forEach(ev => window.addEventListener(ev, stop, { once: true, passive: true }));
				const align = () => {
					if (userMoved || MyPDC.noAutoScroll) return false;
					// 电脑布局：右栏是独立滚动的框，编辑时停在顶部（“清空条件”那张卡），不滚整页
					if (document.body.classList.contains('mypdc-desk')) { const r = MyPDC.desk?.right?.(); if (r) r.scrollTop = 0; return false; }
					// 点潜觉时滚到潜觉那一行，其他情况滚到宠物信息卡片
					const card = document.querySelector(target === 'latent' ? '.edit-box .setting-box .row-mon-latent' : '.edit-box .monsterinfo-box');
					if (!card?.offsetParent) return true;
					const head = document.body.classList.contains('mypdc-desk') ? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--mypdc-head')) || 0) + 8 : 4;
					window.scrollTo({ top: card.getBoundingClientRect().top + window.scrollY - head, behavior: 'instant' });
					return true;
				};
				let i = 0;
				const delays = [50, 250, 600, 1200];
				const step = () => {
					if (align() && ++i < delays.length) setTimeout(step, delays[i] - delays[i - 1]);
					else evs.forEach(ev => window.removeEventListener(ev, stop));
				};
				setTimeout(step, delays[0]);
			}
		} catch (e) { console.error(e); }
		return out;
	};
	const wrapped = editMember;
	window.addEventListener('load', () => setTimeout(() => {
		if (typeof editBox !== 'undefined' && editBox.editMon === orig) editBox.editMon = wrapped;
	}));
	// 点队员头像上方的潜觉：打开这个队员的编辑，并滚到潜觉那一行
	document.addEventListener('click', e => {
		const li = e.target.closest?.('.team-latents .latents');
		if (!li) return;
		const big = li.closest('.team-bigbox');
		const ti = typeof teamBigBoxs !== 'undefined' ? teamBigBoxs.indexOf(big) : -1;
		const idx = parseInt(li.dataset.index, 10);
		if (ti < 0 || !(idx >= 0) || !(formation.teams[ti]?.[0]?.[idx]?.id > 0)) return;
		e.preventDefault(); e.stopPropagation();
		scrollTarget = 'latent';
		try { wrapped(ti, 0, idx); } finally { scrollTarget = 'card'; }
		// 展开可选潜觉列表
		const det = document.querySelector('.edit-box .setting-box .row-mon-latent details');
		if (det) det.open = true;
	}, true);
})();

// 顶部控制栏精简：去掉二维码、我的箱子、数据更新时间按钮；来源声明移到页面最下面；“拖拽时复制”放进“展示信息开关列表”
(function () {
	window.addEventListener('load', () => {
		document.body.classList.add('mypdc-compact-top');
		const credit = document.querySelector('.mypdc-credit');
		if (credit) document.body.append(MyPDC.el('footer', { class: 'mypdc-footer' }, credit));
		const setting = document.querySelector('.config-display-list .setting');
		const swap = document.getElementById('change-swap-to-copy');
		const swapLabel = document.querySelector('label[for="change-swap-to-copy"]');
		if (setting && swap && swapLabel) setting.append(swap, swapLabel);
	});
})();

// “解除辅助”改成开关“辅助失效”：点一次让所有辅助失效（按没有辅助重新计算），再点一次把原来的辅助恢复
(function () {
	const state = { active: false, backup: null };
	function snapshot() { // [队伍][位置] → 辅助 Member
		return formation.teams.map(team => team[1].map(m => m));
	}
	function setActive(on) {
		const btn = document.getElementById('btn-remove-assist');
		if (on) {
			state.backup = snapshot();
			state.active = true;
			formation.removeAssist(); // 上游：清空辅助、更新网址并全部重算
		} else {
			const backup = state.backup;
			state.active = false;
			state.backup = null;
			if (backup) {
				formation.teams.forEach((team, t) => team[1].forEach((m, i) => {
					// 失效期间新放上去的辅助保留，原来空着的位置恢复
					if (!(m?.id > 0) && backup[t]?.[i]) team[1][i] = backup[t][i];
				}));
			}
			if (typeof createNewUrl === 'function') createNewUrl();
			if (typeof refreshAll === 'function') refreshAll(formation);
		}
		btn?.classList.toggle('mypdc-on', state.active);
		btn?.setAttribute('aria-pressed', state.active ? 'true' : 'false');
	}
	// 失效期间保存队伍时，把原来的辅助一起保存
	function fullOutObj() {
		const obj = formation.outObj();
		if (!state.active || !state.backup || !obj?.f) return obj;
		obj.f.forEach((teamArr, t) => {
			const cur = formation.teams[t][1];
			teamArr[1] = cur.map((m, i) => (m?.id > 0 ? m : state.backup[t]?.[i]) || m).map(m => m?.outObj?.() ?? null);
		});
		return obj;
	}
	window.addEventListener('load', () => {
		const btn = document.getElementById('btn-remove-assist');
		if (!btn) return;
		btn.onclick = () => setActive(!state.active);
		btn.title = '点一次：所有辅助失效，按没有辅助重新计算；再点一次：恢复原来的辅助';
	});
	MyPDC.assistOff = { get active() { return state.active; }, fullOutObj, setActive };
})();

// iPhone：点到输入框（地下城强化、徽章等选单）时 Safari 会自动放大页面。
// 只在 iOS 上加 maximum-scale=1：可以阻止自动放大，iOS 仍然允许双指手动缩放
(function () {
	const iOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	if (!iOS) return;
	const meta = document.querySelector('meta[name="viewport"]');
	if (meta && !/maximum-scale/.test(meta.content)) meta.content += ', maximum-scale=1';
})();

// 页面底部（来源声明上面）：推荐添加到主屏幕，当作 App 使用
(function () {
	let deferred = null; // 安卓 Chrome 等：可以直接弹出安装
	window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; render(); });
	window.addEventListener('appinstalled', () => { deferred = null; render(); });
	const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
	const iOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	let box;
	function render() {
		if (!box) return;
		box.innerHTML = '';
		if (standalone()) { box.hidden = true; return; }
		box.hidden = false;
		const { el } = MyPDC;
		const home = new URL('solo.html', location.href).href;
		// iPhone 上网页调出的分享菜单里没有“添加到主屏幕”（只有 Safari 自己的分享按钮有），所以只给复制网址
		const share = navigator.share && !iOS
			? el('button', { type: 'button', onclick: () => navigator.share({ title: document.title, url: home }).catch(() => {}) }, '🔗 分享 / 收藏')
			: el('button', { type: 'button', onclick: async e => {
				try { await navigator.clipboard.writeText(home); e.target.textContent = '已复制网址'; } catch (err) { window.prompt('复制网址：', home); } // eslint-disable-line no-alert
			} }, '🔗 复制网址');
		box.append(el('div', { class: 'mypdc-install-title' }, '📲 推荐添加到主屏幕，像 App 一样打开'));
		if (deferred) {
			box.append(el('p', null, '没有浏览器地址栏，打开更快，画面更大。'),
				el('div', { class: 'mypdc-install-actions' },
					el('button', { type: 'button', class: 'mypdc-install-primary', onclick: async () => {
						deferred.prompt();
						try { await deferred.userChoice; } catch (e) { /* 忽略 */ }
						deferred = null; render();
					} }, '＋ 添加到主屏幕'), share));
		} else if (iOS) {
			box.append(el('p', null, '请用 Safari 自己的分享按钮', el('span', { class: 'mypdc-install-icon' }, '⬆'),
				'（在屏幕底部或地址栏旁边），往下滑选“添加到主屏幕”，再点“添加”。以后从主屏幕的“LaLa PAD”图标打开，没有地址栏，画面更大。'));
		} else {
			box.append(el('p', null, '在浏览器菜单里选“添加到主屏幕”或“安装应用”。也可以收藏本页。'),
				el('div', { class: 'mypdc-install-actions' }, share));
		}
	}
	window.addEventListener('load', () => {
		const footer = document.querySelector('.mypdc-footer');
		box = MyPDC.el('div', { class: 'mypdc-install' });
		if (footer) footer.before(box); else document.body.append(box);
		render();
	});
})();

// 队员没有潜觉时也显示一个空格，点一下打开潜觉编辑
(function () {
	function mark(ti) {
		const big = typeof teamBigBoxs !== 'undefined' ? teamBigBoxs[ti] : null;
		const team = formation?.teams?.[ti];
		if (!big || !team) return;
		big.querySelectorAll('.team-latents .latents').forEach(li => {
			const i = parseInt(li.dataset.index, 10);
			li.classList.toggle('mypdc-has-mon', team[0]?.[i]?.id > 0);
		});
	}
	MyPDC.onTeamUpdate(ti => { if (ti >= 0) mark(ti); else (formation?.teams || []).forEach((_, i) => mark(i)); });
})();

// 竖屏但比手机宽的设备（折叠屏展开竖屏、平板竖屏）：按 700 宽的手机版排版，再放大到整个屏幕。
// iPad 分屏 / 小窗口时窗口本身不到 700 宽，按窗口实际宽度排版，否则右边会被裁掉
(function () {
	const meta = document.querySelector('meta[name="viewport"]');
	if (!meta) return;
	const iOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	const tail = iOS ? ', maximum-scale=1' : '';
	// 窗口的实际宽度：可见宽度 × 缩放比例，不受 viewport 设置影响（innerWidth 会跟着变成 700）
	const windowWidth = () => {
		const vv = window.visualViewport;
		return vv ? Math.round(vv.width * vv.scale) : window.innerWidth;
	};
	function fit() {
		const touch = navigator.maxTouchPoints > 0;
		const portrait = window.matchMedia('(orientation: portrait)').matches;
		const shortSide = Math.min(screen.width, screen.height);
		const want = touch && portrait && shortSide > 700 && windowWidth() > 700 ? 'width=700' + tail : 'width=device-width, initial-scale=1' + tail;
		if (meta.content !== want) meta.content = want;
	}
	fit();
	window.addEventListener('orientationchange', () => setTimeout(fit, 100));
	window.matchMedia('(orientation: portrait)').addEventListener?.('change', fit);
	// 拖动分屏分隔线、改变窗口大小时方向可能不变，也要重新判断
	window.addEventListener('resize', fit);
	window.visualViewport?.addEventListener('resize', fit);
})();

// 展示信息开关精简：队员觉醒、队员能力；队伍能力统计、队伍觉醒统计（含稀有度/属性/类型计数、觉醒效果、觉醒总计）。
// 队员类型固定显示，计量条固定不显示。稀有度/属性/类型计数挪到觉醒总计下面。
(function () {
	const set = (id, on) => {
		const i = document.getElementById(id);
		if (!i || i.checked === on) return;
		i.checked = on;
		i.dispatchEvent(new Event('change'));
	};
	window.addEventListener('load', () => setTimeout(() => {
		set('show-member-types', true);
		set('show-meter', false);
		const sync = () => {
			const on = document.getElementById('show-team-awoken-count')?.checked ?? true;
			set('show-team-attrtype-count', on);
			set('show-team-awoken-effect', on);
		};
		sync();
		document.getElementById('show-team-awoken-count')?.addEventListener('change', sync);
		document.querySelectorAll('.formation-box .team-bigbox').forEach(big => {
			const cnt = big.querySelector('.team-total-info-count');
			const aw = big.querySelector('.team-awoken');
			if (cnt && aw) aw.after(cnt);
		});
	}, 300));
})();

// 随机技能（118，随机发动其中之一）：上游搜索默认不看里面的内容。
// 改为：每个分支都有的效果（类型和数值完全相同）算作必定发动，可以被搜到；只在部分分支里的效果仍然不算。
(function () {
	if (typeof getActuallySkills !== 'function' || typeof getCardActiveSkills !== 'function') return;
	const key = s => s.type + ':' + JSON.stringify(s.params);
	function sure(skill, types, depth) {
		if (!skill || depth > 8) return [];
		if (types.includes(skill.type)) return [skill];
		if (skill.type == 118) {
			const branches = skill.params.map(id => sure(Skills[id], types, depth + 1));
			if (!branches.length || branches.some(b => !b.length)) return [];
			const rest = branches.slice(1).map(b => new Set(b.map(key)));
			return branches[0].filter(s => rest.every(r => r.has(key(s))));
		}
		if ([116, 138, 232, 233, 248].includes(skill.type)) {
			const params = (skill.type == 248 ? skill.params.slice(1) : skill.params.concat()).reverse();
			return params.flatMap(id => sure(Skills[id], types, depth + 1));
		}
		return [];
	}
	window.getCardActiveSkills = function (card, skillTypes, searchRandom = false) {
		if (!card) return [];
		if (searchRandom) return getActuallySkills(Skills[card.activeSkillId], skillTypes, true);
		return sure(Skills[card.activeSkillId], skillTypes, 0);
	};
})();

// 上游的队长减伤没有 285 型（[○縦消し攻撃]发动时减伤，例如陸孫、壬氏）：补上，和其他“觉醒发动”类一样默认算触发
(function () {
	if (typeof getReduceScales !== 'function' || typeof getCardLeaderSkills !== 'function') return;
	const orig = getReduceScales;
	window.getReduceScales = function (leaderid) {
		const list = orig.apply(this, arguments) || [];
		try {
			getCardLeaderSkills(Cards[leaderid], [285]).forEach(ls => {
				const pct = ls?.params?.[2] || 0;
				if (pct > 0) list.push(new ShieldReduce(pct / 100));
			});
		} catch (e) { /* 忽略 */ }
		return list;
	};
})();

// 二维码窗口：读到编队（本站或 PDC 格式）后直接载入，不用再点链接
window.addEventListener('load', () => setTimeout(() => {
	const a = document.querySelector('#qr-code-frame .formation-link-from-string a');
	if (!a) return;
	new MutationObserver(() => {
		const href = a.getAttribute('href');
		if (href && /[?&](d|data)=/.test(href)) location.href = href;
	}).observe(a, { attributes: true, attributeFilter: ['href'] });
}, 500));

// 读取二维码图片：先用 zxing-wasm（zxing-cpp，能认出 PDC 编队图里又小又密的二维码），失败再用原来的识别
(function () {
	const VER = '3.1.6';
	let loading = null;
	function loadZXing() {
		if (window.ZXingWASM) return Promise.resolve(window.ZXingWASM);
		return loading || (loading = new Promise((resolve, reject) => {
			const s = document.createElement('script');
			s.src = 'zxing-reader.js?v=' + VER;
			s.onload = () => {
				try {
					window.ZXingWASM.prepareZXingModule({
						overrides: { locateFile: (p, prefix) => (p.endsWith('.wasm') ? new URL('zxing_reader.wasm?v=' + VER, location.href).href : prefix + p) },
					});
					resolve(window.ZXingWASM);
				} catch (e) { reject(e); }
			};
			s.onerror = reject;
			document.head.append(s);
		}).catch(e => { loading = null; throw e; }));
	}
	document.addEventListener('change', async e => {
		const input = e.target;
		if (!input?.matches?.('#qr-code-frame .file-select')) return;
		const file = input.files?.[0];
		if (!file) return;
		e.stopImmediatePropagation();
		const frame = input.closest('#qr-code-frame');
		const msg = frame.querySelector('.info .result-message');
		if (msg) msg.textContent = '正在识别二维码…';
		try {
			const Z = await loadZXing();
			const res = await Z.readBarcodes(file, { formats: ['QRCode'], tryHarder: true, maxNumberOfSymbols: 4 });
			let text = (res || []).find(r => r.isValid && r.text)?.text;
			if (!text) throw new Error('没有找到二维码');
			if (text.startsWith('\u001a')) text = text.substring(1);
			frame.querySelector('.string-input').value = text;
			frame.querySelector('.read-string').click();
		} catch (err) {
			console.warn('zxing-wasm 识别失败，改用原来的识别', err);
			if (msg) msg.textContent = '';
			if (typeof input.onchange === 'function') input.onchange.call(input, e);
		}
	}, true);
})();

// 原网站载入编队时把空位“0”读成了无效编号（不是 0），连续载入多个编队时空位会残留上一队的画面：当作空位处理
(function () {
	if (typeof Member === 'undefined' || !Member.prototype.loadObj) return;
	const orig = Member.prototype.loadObj;
	Member.prototype.loadObj = function (m, dataVersion) {
		if (m === 0 || m === null || m === '0') m = undefined;
		const r = orig.call(this, m, dataVersion);
		if (this.id == null || Number.isNaN(this.id)) this.id = 0;
		return r;
	};
})();
