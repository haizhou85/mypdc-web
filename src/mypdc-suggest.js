'use strict';
// 我的 PDC：组队建议 —— 玩家选定队长后，按“参考队伍里这个队长常带谁”和“关卡行动轴要准备的技能”推荐副队和辅助。
// 先用规则算：每个空位挑“常搭配分 + 能补上的缺口分”最高的宠物（贪心），每格再列几只替代人选，点一下换上去重算。
// 有导入玩家数据（箱子）时，可以只推荐箱子里有的宠物。
(function () {
	const { el, load, save, cardName, leaderIds } = MyPDC;
	const st = Object.assign({ open: false, leader: 'cur', keep: true, boxOnly: true, wide: false }, load('suggest-state', {}));
	const saveSt = () => save('suggest-state', st);
	const FULL = 9999;
	let locks = {}; // 'm1' / 'a3' → 玩家点选的替代人选（关卡或队长变了就清掉）
	let lockKey = '';

	const root = id => Cards?.[id]?.evoRootId || id;
	const sameMon = (a, b) => a > 0 && b > 0 && (a === b || root(a) === root(b));

	// ---------- 箱子 ----------
	function boxSet() {
		const pd = typeof currentPlayerData !== 'undefined' ? currentPlayerData : null;
		if (!pd?.parsedCards?.length) return null;
		return new Set(pd.parsedCards.map(c => c.id).filter(id => id > 0));
	}

	// ---------- 关卡需求（整关汇总） ----------
	function needsOfDungeon(data) {
		const C = MyPDC.check;
		const need = { awoken: -1, bind: -1, faces: 0, board: false, shield: false, floors: {} };
		const note = (k, fl) => { (need.floors[k] = need.floors[k] || []).includes(fl) || need.floors[k].push(fl); };
		(data?.floors || []).forEach(fl => (fl.mech || []).forEach(m => C.needsOf(m).forEach(n => {
			const t = n.turns > 0 ? n.turns : 1;
			if (n.type === 'awoken') { need.awoken = Math.max(need.awoken, t); note('awoken', fl.name); }
			if (n.type === 'bind') { need.bind = Math.max(need.bind, t); note('bind', fl.name); }
			if (n.type === 'void') { need.faces = Math.max(need.faces, n.faces); note('void', fl.name); }
			if (n.type === 'board') { need.board = true; note('board', fl.name); }
			if (n.type === 'shield' || n.type === 'rebuff') { need.shield = true; note('shield', fl.name); }
		})));
		return need;
	}

	// ---------- 技能能力（缓存） ----------
	const capCache = new Map();
	function caps(id) {
		if (!(id > 0)) return null;
		if (!capCache.has(id)) {
			const c = MyPDC.check.capsOfCard(Cards[id]);
			c.cd = MyPDC.check.cdOf(Cards[id]);
			capCache.set(id, c);
		}
		return capCache.get(id);
	}
	// 一个队伍（宠物编号）合起来能做到什么
	function coverage(ids) {
		const cv = { awoken: 0, bind: 0, faces: 0, board: false, shield: 0, srcAw: 0, srcBind: 0 };
		ids.forEach(id => {
			const c = caps(id);
			if (!c) return;
			cv.awoken = Math.max(cv.awoken, c.awoken);
			cv.bind = Math.max(cv.bind, c.bind);
			cv.faces += c.breaks;
			if (c.board >= 2) cv.board = true;
			if (c.shield) cv.shield = Math.max(cv.shield, c.shield.rate);
		});
		return cv;
	}
	// ---------- 参考队伍统计 ----------
	function popularity(all, leaderId) {
		const mine = all.filter(t => sameMon(t.members[0], leaderId));
		const subs = new Map(), asts = new Map(), friends = new Map(), any = new Map();
		const copiesM = new Map(), copiesA = new Map(); // 同一队里同一只最多放几只（例如同一只副队带两只）
		const maxCopies = (m, ids) => {
			const c = new Map();
			ids.filter(id => id > 0).forEach(id => c.set(root(id), (c.get(root(id)) || 0) + 1));
			c.forEach((n, k) => m.set(k, Math.max(m.get(k) || 1, n)));
		};
		const bump = (m, id) => { const k = root(id); const o = m.get(k) || { id, n: 0 }; o.n++; m.set(k, o); };
		mine.forEach(t => {
			const s1 = new Set(), s2 = new Set();
			t.members.slice(1, 5).forEach(id => { if (id > 0 && !sameMon(id, leaderId) && !s1.has(root(id))) { s1.add(root(id)); bump(subs, id); } });
			t.assists.forEach(id => { if (id > 0 && !s2.has(root(id))) { s2.add(root(id)); bump(asts, id); } });
			if (t.members[5] > 0) bump(friends, t.members[5]);
			maxCopies(copiesM, t.members.slice(1));
			maxCopies(copiesA, t.assists);
		});
		all.forEach(t => new Set([...t.members.slice(1, 5), ...t.assists].filter(id => id > 0).map(root)).forEach(k => {
			const o = any.get(k) || { id: k, n: 0 }; o.n++; any.set(k, o);
		}));
		// 参考队伍里用的是最终形态，换成实际编号（以出现过的编号为准）
		all.forEach(t => [...t.members, ...t.assists].forEach(id => { if (id > 0 && any.has(root(id))) any.get(root(id)).id = id; }));
		return { n: mine.length, subs, asts, friends, any, copiesM, copiesA };
	}

	// ---------- 组队 ----------
	// 整队打分 = 每只的“常搭配”分 + 整队能补上多少关卡缺口（缺口只算一次，避免前几格把分数都拿走）
	function coverScore(need, cv) {
		let s = 0;
		const part = (have, want, full) => have >= want ? full : have > 0 ? full * 0.4 * have / want : 0;
		if (need.awoken > 0) s += part(cv.awoken, need.awoken, 30);
		if (need.bind > 0) s += part(cv.bind, need.bind, 25);
		if (need.faces > 0) s += Math.min(cv.faces, need.faces) * 12;
		if (need.board && cv.board) s += 15;
		if (need.shield && cv.shield) s += 6 + cv.shield * 20;
		return s;
	}
	// 这只宠物和关卡有关的技能（显示用）
	function capTags(need, id) {
		const c = caps(id), t = [];
		if (!c) return t;
		const n = v => v >= FULL ? '全' : v;
		if (c.awoken > 0 && need.awoken > 0) t.push(`解觉醒${n(c.awoken)}` + (c.awoken < need.awoken ? '（不够）' : ''));
		if (c.bind > 0 && need.bind > 0) t.push(`解禁消${n(c.bind)}` + (c.bind < need.bind ? '（不够）' : ''));
		if (c.breaks > 0 && need.faces > 0) t.push(`破白盾${c.breaks}面`);
		if (c.board >= 2 && need.board) t.push('改版');
		if (c.shield && need.shield) t.push(`减伤${Math.round(c.shield.rate * 100)}%`);
		if ((c.awoken || c.bind || c.breaks || c.board >= 2 || c.shield) && c.cd) t.push(`CD${c.cd}`);
		return t;
	}

	function suggest(leaderId, need, pop, box, curTeam) {
		const leader = Cards[leaderId];
		const lAttrs = new Set((leader?.attrs || []).filter(a => a >= 0 && a < 5));
		const lTypes = new Set((leader?.types || []).filter(t => t >= 0));
		const boxRoots = box ? new Set([...box].map(root)) : null;
		const boxHas = id => boxRoots ? boxRoots.has(root(id)) : null; // 箱子里有同一进化树的任一形态就算有
		const allowed = id => {
			const c = Cards[id];
			if (!c || !c.enabled) return false;
			return !boxRoots || !st.boxOnly || boxHas(id);
		};
		// 候选池：这个关卡参考队伍里出现过的宠物 + 箱子；“扩大范围”时再加所有能补缺口的宠物
		const pool = new Set([...pop.any.values()].map(o => o.id));
		if (box && st.boxOnly) box.forEach(id => pool.add(id));
		if (st.wide) {
			Cards.forEach(c => {
				if (!c?.enabled || !c.activeSkillId || c.id >= 100000) return;
				const cp = caps(c.id);
				if (cp && ((need.awoken > 0 && cp.awoken >= need.awoken) || (need.bind > 0 && cp.bind >= need.bind) || (need.faces > 0 && cp.breaks > 0) || (need.shield && cp.shield?.rate >= 0.5))) pool.add(c.id);
			});
		}
		const leaderFit = id => {
			const c = Cards[id];
			if (!c) return 0;
			return (c.attrs?.some(a => lAttrs.has(a)) ? 3 : 0) + (c.types?.some(t => lTypes.has(t)) ? 2 : 0);
		};
		const popOf = (m, id) => { const o = m.get(root(id)); return o && pop.n ? 40 * o.n / pop.n : 0; };
		const anyScore = id => Math.min(6, (pop.any.get(root(id))?.n || 0) * 0.5);
		const subScore = id => id > 0 ? popOf(pop.subs, id) + anyScore(id) + leaderFit(id) : 0;
		const astScore = id => id > 0 ? popOf(pop.asts, id) + anyScore(id) : 0;
		const cands = { m: [], a: [] };
		pool.forEach(id => {
			if (!allowed(id)) return;
			const isWeapon = Cards[id].awakenings?.includes(49); // 武器只能当辅助
			if (!isWeapon) cands.m.push(id);
			if (Cards[id].canAssist) cands.a.push(id);
		});
		// 每种格子只取单只分数前 40 + 能补缺口的，控制计算量
		const single = (isA, id) => (isA ? astScore(id) : subScore(id)) + coverScore(need, coverage([id])) * 0.5;
		['m', 'a'].forEach(k => {
			const sc = new Map(cands[k].map(id => [id, single(k === 'a', id)]));
			// 这个队长常搭配的一定留着，其余按单只分数取前 60
			const popM = k === 'a' ? pop.asts : pop.subs;
			const must = cands[k].filter(id => popM.has(root(id)));
			cands[k] = [...must, ...cands[k].filter(id => !popM.has(root(id))).sort((x, y) => sc.get(y) - sc.get(x)).slice(0, 60)];
		});

		const members = [leaderId, 0, 0, 0, 0, 0];
		const assists = [0, 0, 0, 0, 0, 0];
		const fixed = { m: {}, a: {} };
		const keep = st.keep && curTeam && sameMon(curTeam[0][0]?.id, leaderId);
		if (keep) {
			curTeam[0].forEach((m, i) => { if (i > 0 && m?.id > 0) { members[i] = m.id; fixed.m[i] = true; } });
			curTeam[1].forEach((a, i) => { if (a?.id > 0) { assists[i] = a.id; fixed.a[i] = true; } });
		}
		let friendTag = '';
		if (!members[5]) { // 好友队长：参考队伍里最常见的，没有就用同一只
			const f = [...pop.friends.values()].sort((a, b) => b.n - a.n)[0];
			members[5] = f?.id || leaderId;
			friendTag = f ? `好友队长 ×${f.n}` : '同队长当好友';
		}
		fixed.m[5] = true;
		Object.entries(locks).forEach(([k, id]) => { const i = +k.slice(1); if (k[0] === 'm' ? !fixed.m[i] : !fixed.a[i]) (k[0] === 'm' ? members : assists)[i] = id; });
		const isLocked = (k, i) => !!locks[k + i];
		const room = (arr, i, id, isA) => { // 同一只最多放几只（按参考队伍里同一队出现的最多次数，默认 1）
			let n = 0;
			arr.forEach((x, j) => { if (j !== i && x > 0 && (isA || j > 0) && root(x) === root(id)) n++; });
			return n < ((isA ? pop.copiesA : pop.copiesM).get(root(id)) || 1);
		};
		const total = () => {
			let s = coverScore(need, coverage([...members, ...assists].filter(id => id > 0)));
			for (let i = 1; i <= 4; i++) s += subScore(members[i]);
			assists.forEach(id => { s += astScore(id); });
			return s;
		};
		const slots = [...[1, 2, 3, 4].map(i => ['m', i]), ...[0, 1, 2, 3, 4, 5].map(i => ['a', i])].filter(([k, i]) => !fixed[k][i] && !isLocked(k, i));
		const best = (k, i) => {
			const arr = k === 'm' ? members : assists;
			const keepId = arr[i];
			let top = keepId, topS = keepId ? total() : -1;
			const scored = [];
			cands[k].forEach(id => {
				if (!room(arr, i, id, k === 'a')) return;
				arr[i] = id;
				const s = total();
				scored.push({ id, s });
				if (s > topS) { topS = s; top = id; }
			});
			arr[i] = top;
			return scored;
		};
		// 先依次填满，再反复检查每一格有没有更好的替换（最多 4 轮）
		slots.forEach(([k, i]) => best(k, i));
		for (let round = 0; round < 4; round++) {
			const before = JSON.stringify([members, assists]);
			slots.forEach(([k, i]) => best(k, i));
			if (JSON.stringify([members, assists]) === before) break;
		}
		// 理由和替代人选
		const why = { m: {}, a: {} }, alts = { m: {}, a: {} };
		const base = total();
		const tagOf = (k, id) => {
			const t = [];
			const o = (k === 'm' ? pop.subs : pop.asts).get(root(id));
			if (o) t.push(`常搭配 ×${o.n}`);
			return t.concat(capTags(need, id));
		};
		['m', 'a'].forEach(k => (k === 'm' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5]).forEach(i => {
			const arr = k === 'm' ? members : assists;
			const id = arr[i];
			why[k][i] = { tags: k === 'm' && i === 5 && friendTag ? [friendTag] : fixed[k][i] && !(k === 'm' && i === 5) ? ['已有', ...capTags(need, id)] : tagOf(k, id),
				box: id > 0 ? boxHas(id) : null, fixed: !!fixed[k][i], locked: isLocked(k, i) };
			if (fixed[k][i]) return;
			const list = [];
			cands[k].forEach(c => {
				if (c === id || !room(arr, i, c, k === 'a')) return;
				arr[i] = c;
				list.push({ id: c, d: total() - base });
			});
			arr[i] = id;
			alts[k][i] = list.sort((x, y) => y.d - x.d).slice(0, 5).map(x => ({ id: x.id, tags: tagOf(k, x.id), box: boxHas(x.id) }));
		}));
		const cv = coverage([...members, ...assists].filter(id => id > 0));
		return { members, assists, why, alts, cv };
	}

	// ---------- 界面 ----------
	function icon(id, small) {
		const w = MyPDC.dungeon.headIcon(id > 0 ? id : 0);
		w.classList.add(small ? 'mypdc-rt-assist' : 'mypdc-rt-member');
		if (id > 0) w.title = cardName(id);
		return w;
	}
	function needLine(need, cv) {
		const items = [];
		const mark = ok => ok ? '✅' : '❌';
		if (need.awoken > 0) items.push(`${mark(cv.awoken >= need.awoken)} 解觉醒 ${need.awoken} 回合（${need.floors.awoken.join('、')}）`);
		if (need.bind > 0) items.push(`${mark(cv.bind >= need.bind)} 解禁消 ${need.bind} 回合（${need.floors.bind.join('、')}）`);
		if (need.faces > 0) items.push(`${cv.faces >= need.faces ? '✅' : '⚠️'} 破白盾 ${need.faces} 面（技能共 ${cv.faces} 面）`);
		if (need.board) items.push(`${mark(cv.board)} 改版`);
		if (need.shield) items.push(`${cv.shield ? '✅' : '⚠️'} 减伤盾${cv.shield ? ' ' + Math.round(cv.shield * 100) + '%' : ''}`);
		return items;
	}

	function box() {
		const D = MyPDC.dungeon;
		const R = MyPDC.refteams;
		const b = el('details', { class: 'mypdc-box mypdc-sg' });
		b.open = !!st.open;
		b.addEventListener('toggle', () => { if (st.open === b.open) return; st.open = b.open; saveSt(); D.render(); });
		b.append(el('summary', null, '🤖 组队建议', el('span', { class: 'mypdc-dmg-hint' }, ' 选队长，按参考队伍和关卡要求补齐副队、辅助')));
		if (!b.open) return b;
		if (teamsCount === 2) { b.append(el('p', null, '协力（2 人）模式暂不支持组队建议。')); return b; }
		if (typeof Skills === 'undefined' || !(Skills.length > 1000)) { b.append(el('p', null, '技能资料读取中，请稍等。')); return b; }
		const all = R?.teamsOf(D.name) || [];
		const ti = D.teamIndex();
		const myLeader = leaderIds(ti)[0];
		// 队长选单：当前队长 + 参考队伍里的队长
		const counts = new Map();
		all.forEach(t => { const k = root(t.members[0]); counts.set(k, { id: t.members[0], n: (counts.get(k)?.n || 0) + 1 }); });
		const leaders = [...counts.values()].sort((a, b) => b.n - a.n);
		let sel = st.leader;
		if (sel !== 'cur' && !counts.has(root(+sel))) sel = 'cur';
		const leaderId = sel === 'cur' ? myLeader : +sel;
		const key = D.name + ':' + root(leaderId);
		if (key !== lockKey) { locks = {}; lockKey = key; }
		const set = (k, v) => { st[k] = v; saveSt(); D.render(); };
		const bx = boxSet();
		b.append(el('div', { class: 'mypdc-row mypdc-rt-opts' },
			el('label', null, '队长 ', el('select', { onchange: e => set('leader', e.target.value) },
				el('option', { value: 'cur', selected: sel === 'cur' }, '当前队长' + (myLeader > 0 ? `（${cardName(myLeader)}）` : '（还没有）')),
				leaders.map(l => el('option', { value: l.id, selected: sel === String(l.id) }, `${cardName(l.id)}（参考 ${l.n} 队）`)))),
			el('label', { title: '当前队伍的队长就是这只时，已经放好的队员和辅助保留不动，只补空位' },
				el('input', { type: 'checkbox', checked: st.keep, onchange: e => set('keep', e.target.checked) }), ' 保留已放的'),
			bx ? el('label', null, el('input', { type: 'checkbox', checked: st.boxOnly, onchange: e => set('boxOnly', e.target.checked) }), ` 只用箱子里有的（${bx.size}）`) : null,
			el('label', { title: '除了参考队伍里出现过的宠物，也从全部宠物里找能补缺口（解觉醒、解禁消、破白盾、减伤）的' },
				el('input', { type: 'checkbox', checked: st.wide, onchange: e => set('wide', e.target.checked) }), ' 扩大范围')));
		if (!(leaderId > 0)) { b.append(el('p', null, '先在队伍里放好队长，或从上面的选单挑一个参考队伍里的队长。')); return b; }

		const need = needsOfDungeon(D.data);
		const pop = popularity(all, leaderId);
		const team = formation?.teams?.[ti];
		const t0 = performance.now();
		const res = suggest(leaderId, need, pop, bx, sel === 'cur' ? team : null);
		const ms = performance.now() - t0;
		if (ms > 300) console.debug('组队建议耗时', Math.round(ms), 'ms');

		b.append(el('div', { class: 'mypdc-sg-src' }, pop.n ? `参考队伍里有 ${pop.n} 队用这个队长。` : '参考队伍里没有这个队长，只按关卡要求和其他队伍常用的宠物推荐。'));
		const nl = needLine(need, res.cv);
		if (nl.length) b.append(el('div', { class: 'mypdc-sg-needs' }, el('b', null, '关卡要准备：'), nl.map(x => el('span', null, x))));

		// 建议的队伍
		const grid = el('div', { class: 'mypdc-rt-team mypdc-sg-team' });
		res.members.forEach((id, i) => grid.append(el('div', { class: 'mypdc-rt-slot' + (i === 0 || i === 5 ? ' mypdc-rt-lead' : '') },
			res.assists[i] > 0 ? icon(res.assists[i], true) : el('span', { class: 'mypdc-rt-noassist' }), icon(id))));
		b.append(grid);
		b.append(el('div', { class: 'mypdc-row' },
			el('button', { class: 'mypdc-btn', onclick: () => R.loadTeam({ members: res.members, assists: res.assists, title: '组队建议' }) }, '载入到队伍'),
			Object.keys(locks).length ? el('button', { class: 'mypdc-btn', onclick: () => { locks = {}; D.render(); } }, '清除手动选择') : null));

		// 每格的理由和替代人选
		const det = el('div', { class: 'mypdc-sg-slots' });
		const slotRow = (isAssist, i) => {
			const id = isAssist ? res.assists[i] : res.members[i];
			const w = (isAssist ? res.why.a : res.why.m)[i];
			if (i === 0 && !isAssist) return null;
			const alts = (isAssist ? res.alts.a : res.alts.m)[i] || [];
			const lkKey = (isAssist ? 'a' : 'm') + i;
			const tag = (tags, boxHas) => el('span', { class: 'mypdc-sg-tags' }, (tags || []).join(' · ') || '—',
				boxHas === false ? el('span', { class: 'mypdc-sg-nobox' }, ' 箱子里没有') : null);
			return el('div', { class: 'mypdc-sg-slot' },
				el('span', { class: 'mypdc-sg-pos' }, isAssist ? `辅助${i + 1}` : i === 5 ? '好友' : `${i + 1}号`),
				id > 0 ? icon(id, true) : el('span', { class: 'mypdc-rt-noassist' }),
				el('div', { class: 'mypdc-sg-body' },
					el('div', null, el('b', null, id > 0 ? cardName(id) : '（空）'), ' ', w ? tag(w.tags, w.box) : null),
					alts.length && !w?.fixed ? el('div', { class: 'mypdc-sg-alts' }, '换成：', alts.map(a => el('button', {
						class: 'mypdc-sg-alt', title: `${cardName(a.id)}：${a.tags.join(' · ')}`,
						onclick: () => { locks[lkKey] = a.id; D.render(); },
					}, icon(a.id, true), el('span', null, a.tags[0] || '')))) : null));
		};
		det.append(el('div', { class: 'mypdc-chk-sub' }, '队员'), ...[1, 2, 3, 4, 5].map(i => slotRow(false, i)));
		det.append(el('div', { class: 'mypdc-chk-sub' }, '辅助'), ...[0, 1, 2, 3, 4, 5].map(i => slotRow(true, i)));
		b.append(det);
		b.append(el('div', { class: 'mypdc-dmg-tip' },
			'排序：参考队伍里和这个队长一起出现的次数 + 能补上关卡缺口（解觉醒、解禁消、破白盾、改版、减伤）+ 和队长同属性/同类型。'
			+ '只按技能和出场次数推荐，不算伤害和队长技倍率；载入后请看上面的“关卡检查”和下面的伤害模拟确认。'
			+ (bx ? '' : ' 导入玩家数据（箱子）后可以只推荐你有的宠物。')));
		return b;
	}

	MyPDC.suggest = { box, suggest, needsOfDungeon, popularity, state: st };
})();
