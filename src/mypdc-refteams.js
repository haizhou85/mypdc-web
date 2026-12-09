'use strict';
// 我的 PDC：参考队伍 —— 从攻略网站整理的通关队伍（卡片编号 + 出处），显示在关卡伤害模拟里。
// 可以按队长筛选、看这个队长常搭配的副队和辅助，也可以载入到当前队伍再跑关卡检查。
(function () {
	const { el, load, save, cardName, leaderIds } = MyPDC;
	const st = Object.assign({ open: false, leader: 'cur', show: 8 }, load('refteams-state', {}));
	const saveSt = () => save('refteams-state', st);
	let db = null, loading = null;

	function fetchDb() {
		if (db || loading) return loading;
		const s = [...document.scripts].find(x => /mypdc-refteams\.js/.test(x.src));
		const v = s ? new URL(s.src).searchParams.get('v') : '';
		loading = fetch('mypdc-refteams.json' + (v ? '?v=' + v : ''))
			.then(r => r.ok ? r.json() : null).catch(() => null)
			.then(j => { db = j || { dungeons: {} }; MyPDC.dungeon.render(); });
		return loading;
	}
	const teamsOf = name => db?.dungeons?.[name] || [];
	// 同一只宠物的不同进化当成同一只（按进化树的根）
	const root = id => {
		const c = Cards?.[id];
		return c?.evoRootId || id;
	};
	const sameMon = (a, b) => a > 0 && b > 0 && (a === b || root(a) === root(b));

	function icon(id, small) {
		const w = MyPDC.dungeon.headIcon(id > 0 ? id : 0);
		w.classList.add(small ? 'mypdc-rt-assist' : 'mypdc-rt-member');
		if (id > 0) w.title = cardName(id);
		return w;
	}

	function loadTeam(t) {
		const ti = MyPDC.dungeon.teamIndex();
		const team = formation?.teams?.[ti];
		if (!team) return;
		if (team[0].some(m => m && m.id > 0) && !confirm(`用“${t.title || '@' + t.handle}”替换第 ${ti + 1} 队现在的队员？`)) return;
		const mem = id => {
			const c = Cards[id];
			if (!(id > 0) || !c) return null;
			return [id, c.limitBreakIncr ? 120 : c.maxLevel, c.awakenings?.length || 0, 297];
		};
		const ast = id => {
			const c = Cards[id];
			if (!(id > 0) || !c) return null;
			return [id, c.maxLevel, c.awakenings?.length || 0];
		};
		const cur = formation.outObj();
		cur.f[ti] = [t.members.map(mem), t.assists.map(ast)];
		formation.loadObj();
		formation.loadObj(cur);
		refreshAll(formation);
		MyPDC.dungeon.render();
	}

	// 这个队长的队伍里，常一起出现的副队和辅助
	function partners(list, leaderId) {
		const subs = new Map(), asts = new Map();
		const add = (m, id) => { if (id > 0 && !sameMon(id, leaderId)) m.set(root(id), { id, n: (m.get(root(id))?.n || 0) + 1 }); };
		list.forEach(t => {
			const seenS = new Set(), seenA = new Set();
			t.members.slice(1, 5).forEach(id => { if (id > 0 && !seenS.has(root(id))) { seenS.add(root(id)); add(subs, id); } });
			t.assists.forEach(id => { if (id > 0 && !seenA.has(root(id))) { seenA.add(root(id)); add(asts, id); } });
		});
		const top = m => [...m.values()].sort((a, b) => b.n - a.n).slice(0, 12);
		return { subs: top(subs), asts: top(asts) };
	}

	function box() {
		const D = MyPDC.dungeon;
		const name = D.name;
		const b = el('details', { class: 'mypdc-box mypdc-rt' });
		b.open = !!st.open;
		b.addEventListener('toggle', () => {
			if (st.open === b.open) return; // 重新渲染时设置 open 也会触发 toggle
			st.open = b.open; saveSt();
			if (!db) fetchDb(); else D.render(); // 展开时内容是按需生成的，要重新渲染一次
		});
		if (!db) {
			fetchDb();
			b.append(el('summary', null, '📚 参考队伍', el('span', { class: 'mypdc-dmg-hint' }, ' 读取中…')));
			return b;
		}
		const all = teamsOf(name);
		if (!all.length) return null;
		b.append(el('summary', null, '📚 参考队伍', el('span', { class: 'mypdc-dmg-hint' }, ` ${all.length} 队`)));
		if (!b.open) return b;

		// 队长选单：当前队长 / 全部 / 每个出现过的队长
		const counts = new Map();
		all.forEach(t => { const k = root(t.members[0]); counts.set(k, { id: t.members[0], n: (counts.get(k)?.n || 0) + 1 }); });
		const leaders = [...counts.values()].sort((a, b) => b.n - a.n);
		const myLeader = leaderIds(D.teamIndex())[0];
		let sel = st.leader;
		if (sel !== 'all' && sel !== 'cur' && !counts.has(root(+sel))) sel = 'cur';
		const leaderId = sel === 'cur' ? myLeader : sel === 'all' ? 0 : +sel;
		const list = leaderId ? all.filter(t => sameMon(t.members[0], leaderId)) : all;
		const set = (k, v) => { st[k] = v; saveSt(); D.render(); };
		b.append(el('div', { class: 'mypdc-row mypdc-rt-opts' },
			el('label', null, '队长 ', el('select', { onchange: e => { st.show = 8; set('leader', e.target.value); } },
				el('option', { value: 'cur', selected: sel === 'cur' }, '当前队长' + (myLeader > 0 ? `（${cardName(myLeader)}）` : '')),
				el('option', { value: 'all', selected: sel === 'all' }, `全部（${all.length}）`),
				leaders.map(l => el('option', { value: l.id, selected: sel === String(l.id) }, `${cardName(l.id)}（${l.n}）`)))),
			el('span', { class: 'mypdc-dmg-hint' }, leaderId ? `${list.length} 队` : '')));

		if (leaderId && !list.length) {
			b.append(el('p', null, myLeader > 0 ? '没有这个队长的参考队伍，可以在上面选别的队长看看。' : '当前队伍还没有队长。'));
		}
		if (leaderId && list.length) {
			const p = partners(list, leaderId);
			const row = (label, xs, small) => xs.length ? el('div', { class: 'mypdc-rt-partner' }, el('span', { class: 'mypdc-rt-label' }, label),
				el('div', { class: 'mypdc-rt-icons' }, xs.map(x => el('span', { class: 'mypdc-rt-count' }, icon(x.id, small), el('b', null, '×' + x.n))))) : null;
			b.append(el('div', { class: 'mypdc-rt-partners' },
				el('div', { class: 'mypdc-rt-sub' }, `这个队长常搭配（${list.length} 队里出现的次数）`),
				row('副队', p.subs), row('辅助', p.asts, true)));
		}

		const shown = list.slice(0, st.show);
		const wrap = el('div', { class: 'mypdc-rt-list' });
		shown.forEach(t => {
			const grid = el('div', { class: 'mypdc-rt-team' });
			t.members.forEach((id, i) => grid.append(el('div', { class: 'mypdc-rt-slot' + (i === 0 || i === 5 ? ' mypdc-rt-lead' : '') },
				t.assists[i] > 0 ? icon(t.assists[i], true) : el('span', { class: 'mypdc-rt-noassist' }), icon(id))));
			wrap.append(el('div', { class: 'mypdc-rt-item' }, grid,
				el('div', { class: 'mypdc-rt-meta' },
					el('span', { class: 'mypdc-rt-title' }, t.title || cardName(t.members[0]) + ' 队'),
					el('span', { class: 'mypdc-rt-by' }, `@${t.handle} · ${t.date}`),
					el('a', { href: t.url, target: '_blank', rel: 'noopener' }, '原文'),
					el('button', { class: 'mypdc-btn', onclick: () => loadTeam(t) }, '载入到队伍'))));
		});
		b.append(wrap);
		if (list.length > shown.length) b.append(el('button', { class: 'mypdc-btn', onclick: () => set('show', st.show + 12) }, `再显示 ${Math.min(12, list.length - shown.length)} 队`));
		b.append(el('div', { class: 'mypdc-dmg-tip' }, (db.note || '') + ' 载入时队员按满级、+297、觉醒全开，潜觉没有记录。'));
		return b;
	}

	MyPDC.refteams = { box, fetchDb, teamsOf, loadTeam };
})();
