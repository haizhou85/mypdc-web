'use strict';
// 我的 PDC：搜索结果列表显示 + PDC 式主动技能快速筛选
(function () {
	const { el, load, save, fmt, cardName } = MyPDC;
	const S = MyPDC.sort;

	// ---------------- 主动技能快速筛选 ----------------
	// 路径是上游“特殊搜索”里的中文名称；上游改名时对应按钮会自动隐藏
	const SKILL_CHIPS = [
		['破吸/解封', [
			['破属吸', ['主动技', '破吸类', '破属吸 buff']],
			['破伤吸', ['主动技', '破吸类', '破伤吸 buff']],
			['破C吸', ['主动技', '破吸类', '破C吸 buff']],
			['贯穿', ['主动技', '破吸类', '贯穿无效盾 buff']],
			['解封', ['主动技', '解封类', '解封角色']],
			['解觉醒', ['主动技', '解封类', '解觉醒']],
			['解禁消', ['主动技', '解封类', '解禁消珠']],
		]],
		['强化', [
			['攻击buff', ['主动技', 'buff 类', '全队攻击力 buff']],
			['回复buff', ['主动技', 'buff 类', '回复力 buff']],
			['加秒', ['主动技', 'buff 类', '操作时间 buff']],
			['加C', ['主动技', 'buff 类', '加C buff']],
			['减伤', ['主动技', 'buff 类', '全属减伤 buff']],
			['全体攻击', ['主动技', 'buff 类', '变为全体攻击']],
			['伤害上限', ['主动技', '对自身队伍生效类', '增加伤害上限', '增加伤害上限 - 任意']],
			['HP上限↑', 'custom:maxhp-up'],
		]],
		['队伍/回复', [
			['溜(减CD)', ['主动技', '对自身队伍生效类', '【溜】减少CD']],
			['换队长', ['主动技', '对自身队伍生效类', '更换队长']],
			['回合回血', ['主动技', '玩家HP操纵类', '回合结束回血 buff']],
			['立刻回血', ['主动技', '玩家HP操纵类', '玩家立刻回血']],
		]],
		['对敌', [
			['威吓', ['主动技', '对敌 buff 类', '威吓']],
			['重力(剩余HP%)', ['主动技', '对敌直接伤害类-重力', '敌人当前血量']],
			['重力(最大HP%)', ['主动技', '对敌直接伤害类-重力', '敌人最大血量']],
			['固伤', ['主动技', '对敌直接伤害类-固伤', '任意']],
			['全体大炮', ['主动技', '对敌直接伤害类-大炮', '对象', '对象-敌方全体']],
		]],
		['破白盾', [
			['任意', 'custom:shield-any'],
		]],
		['变敌属性', [
			['任意', 'custom:enemy-attr-any'],
			['敌→火', 'custom:enemy-attr-0', 0],
			['敌→水', 'custom:enemy-attr-1', 1],
			['敌→木', 'custom:enemy-attr-2', 2],
			['敌→光', 'custom:enemy-attr-3', 3],
			['敌→暗', 'custom:enemy-attr-4', 4],
		]],
		['先制条件', [
			['任意', 'custom:proviso-any'],
			['敌火', 'custom:proviso-enemy-0', 0], ['敌水', 'custom:proviso-enemy-1', 1], ['敌木', 'custom:proviso-enemy-2', 2],
			['敌光', 'custom:proviso-enemy-3', 3], ['敌暗', 'custom:proviso-enemy-4', 4],
			['降火', 'custom:proviso-drop-0', 0], ['降水', 'custom:proviso-drop-1', 1], ['降木', 'custom:proviso-drop-2', 2],
			['降光', 'custom:proviso-drop-3', 3], ['降暗', 'custom:proviso-drop-4', 4], ['降心', 'custom:proviso-drop-5', 5],
		]],
		['转己方属性', [
			['任意', 'custom:self-attr-any'],
			['→火', 'custom:self-attr-0', 0],
			['→水', 'custom:self-attr-1', 1],
			['→木', 'custom:self-attr-2', 2],
			['→光', 'custom:self-attr-3', 3],
			['→暗', 'custom:self-attr-4', 4],
			['随机', 'custom:self-attr-random'],
		]],
		['板面', [
			['解锁', ['主动技', '改变宝珠状态类', '解锁']],
			['强化珠', ['主动技', '改变宝珠状态类', '强化宝珠']],
			['刷版', ['主动技', '改变板面状态类', '刷版']],
			['洗版', ['主动技', '洗板类', '洗版-任意']],
			['无天降', ['主动技', '改变板面状态类', '无天降 buff']],
			['轮盘珠', ['主动技', '改变板面状态类', '生成轮盘位 buff']],
			['掉落提升', ['主动技', '珠子掉落 类', '掉落率提升', '掉落率提升 buff']],
			['掉强化', ['主动技', '珠子掉落 类', '掉落强化宝珠 buff']],
		]],
		['生成珠子', [
			['火', 'custom:orb-0', 0], ['水', 'custom:orb-1', 1], ['木', 'custom:orb-2', 2],
			['光', 'custom:orb-3', 3], ['暗', 'custom:orb-4', 4], ['心', 'custom:orb-5', 5],
			['废珠', 'custom:orb-6'], ['毒', 'custom:orb-7'], ['猛毒', 'custom:orb-8'], ['炸弹', 'custom:orb-9'],
		]],
		['产珠', [
			['产竖', ['主动技', '固定位置产珠类', '产竖']],
			['产竖心', ['主动技', '固定位置产珠类', '产竖心']],
			['产横', ['主动技', '固定位置产珠类', '产横']],
			['十字', ['主动技', '固定位置产珠类', '生成十字']],
			['L字', ['主动技', '固定位置产珠类', '生成L字']],
			['3×3', ['主动技', '固定位置产珠类', '生成3×3方块']],
			['一圈', ['主动技', '固定位置产珠类', '生成四周一圈']],
		]],
	];

	// 上游没有直接对应的条件，在这里自己写
	function activeSkillOf(card, types) {
		if (!card.activeSkillId) return null;
		return getActuallySkills(Skills[card.activeSkillId], types, true)?.[0] || null;
	}
	function enemyAttrOf(card) { // 变敌属性：返回变成的属性，没有则 null
		const sk = activeSkillOf(card, [153, 224]);
		if (!sk) return null;
		return sk.type == 153 ? sk.params[0] : (sk.params[1] || 0);
	}
	// 技能最终会在板面上生成的珠子颜色（转珠、洗版、随机产珠、固定位置生成都算）
	const orbCache = new Map();
	function orbColorsOf(card) {
		if (!skillsReady()) return new Set();
		if (orbCache.has(card.id)) return orbCache.get(card.id);
		const set = new Set();
		const add = arr => (Array.isArray(arr) ? arr : [arr]).forEach(a => { if (Number.isInteger(a) && a >= 0) set.add(a); });
		const walk = n => {
			if (Array.isArray(n)) { n.forEach(walk); return; }
			if (!n || typeof n !== 'object') return;
			switch (n.kind) {
				case SkillKinds.ChangeOrbs: (n.changes || []).forEach(c => add(c.to)); break;
				case SkillKinds.BoardChange: add(n.attrs); break;
				case SkillKinds.GenerateOrbs: add(n.orbs); break;
				case SkillKinds.FixedOrbs: (n.generates || []).forEach(g => add(g.orbs)); break;
			}
			for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
		};
		try { if (card.activeSkillId) walk(skillParser(card.activeSkillId)); } catch (e) { /* 解析失败当作没有 */ }
		orbCache.set(card.id, set);
		return set;
	}

	// 破白盾：技能能破坏的白盾数（0.5 / 1 / 2 / 3），没有则 0
	const shieldCache = new Map();
	function shieldOf(card) {
		if (!skillsReady() || !card.activeSkillId) return 0;
		if (shieldCache.has(card.id)) return shieldCache.get(card.id);
		let best = 0;
		const walk = n => {
			if (Array.isArray(n)) { n.forEach(walk); return; }
			if (!n || typeof n !== 'object') return;
			if (n.kind === SkillKinds.BreakingShield) best = Math.max(best, Number(n.value?.value) || 0);
			for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
		};
		try { walk(skillParser(card.activeSkillId)); } catch (e) { /* 忽略 */ }
		shieldCache.set(card.id, best);
		return best;
	}

	// 转己方属性（自己、队长、相邻队员等，不含敌人）：{ attrs: 固定转成的属性, random: 随机转成某属性 }
	const selfAttrCache = new Map();
	function selfAttrOf(card) {
		const none = { attrs: new Set(), random: false };
		if (!skillsReady() || !card.activeSkillId) return none;
		if (selfAttrCache.has(card.id)) return selfAttrCache.get(card.id);
		const res = { attrs: new Set(), random: false };
		const walk = (n, rnd) => {
			if (Array.isArray(n)) { n.forEach(x => walk(x, rnd)); return; }
			if (!n || typeof n !== 'object') return;
			if (n.kind === SkillKinds.ChangeAttribute && !(n.targets || []).some(t => String(t).startsWith('enemy'))) {
				if (rnd) res.random = true; else res.attrs.add(n.attr ?? 0);
			}
			const r2 = rnd || n.kind === SkillKinds.RandomSkills;
			for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v, r2);
		};
		try { walk(skillParser(card.activeSkillId), false); } catch (e) { /* 忽略 */ }
		selfAttrCache.set(card.id, res);
		return res;
	}

	// 先制条件：技能（或其中某一段）要在“敌人是某属性”或“某色珠掉落率提高”时才能用 / 才发动
	const provisoCache = new Map();
	function provisoOf(card) {
		const none = { enemy: new Set(), drop: new Set() };
		if (!skillsReady() || !card.activeSkillId) return none;
		if (provisoCache.has(card.id)) return provisoCache.get(card.id);
		const res = { enemy: new Set(), drop: new Set() };
		const take = cond => {
			if (!cond || typeof cond !== 'object') return;
			if (cond.enemyAttr) (cond.enemyAttr.attrs || []).forEach(a => res.enemy.add(a));
			const st = cond.stateIsActive;
			if (st && st.type === 'orb-drop-increase') (st.indexes || []).forEach(a => res.drop.add(a));
		};
		const walk = n => {
			if (Array.isArray(n)) { n.forEach(walk); return; }
			if (!n || typeof n !== 'object') return;
			if (n.kind === SkillKinds.SkillProviso) take(n.cond);
			if (n.condition) take(n.condition);
			for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
		};
		try { walk(skillParser(card.activeSkillId)); } catch (e) { /* 忽略 */ }
		provisoCache.set(card.id, res);
		return res;
	}

	// HP上限提升的最大倍数、伤害上限提升的最大值（技能里有多个时取最大）
	const capCache = new Map();
	function capsOf(card) {
		if (!skillsReady() || !card.activeSkillId) return { hp: 0, cap: 0 };
		if (capCache.has(card.id)) return capCache.get(card.id);
		const res = { hp: 0, cap: 0 };
		try {
			(getActuallySkills(Skills[card.activeSkillId], [237], true) || []).forEach(sk => { res.hp = Math.max(res.hp, (sk.params?.[1] || 0) / 100); });
		} catch (e) { /* 忽略 */ }
		const walk = n => {
			if (Array.isArray(n)) { n.forEach(walk); return; }
			if (!n || typeof n !== 'object') return;
			if (n.kind === SkillKinds.IncreaseDamageCapacity) res.cap = Math.max(res.cap, Number(n.cap) || 0);
			for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
		};
		try { walk(skillParser(card.activeSkillId)); } catch (e) { /* 忽略 */ }
		capCache.set(card.id, res);
		return res;
	}

	const CUSTOM_FILTERS = {
		'self-attr-any': cards => cards.filter(c => { const r = selfAttrOf(c); return r.random || r.attrs.size > 0; }),
		'self-attr-random': cards => cards.filter(c => selfAttrOf(c).random),
		'shield-any': cards => cards.filter(c => shieldOf(c) > 0),
		'maxhp-up': cards => cards.filter(c => { const sk = activeSkillOf(c, [237]); return sk && sk.params[1] > 100; }),
		'enemy-attr-any': cards => cards.filter(c => enemyAttrOf(c) !== null),
		'proviso-any': cards => cards.filter(c => { const r = provisoOf(c); return r.enemy.size > 0 || r.drop.size > 0; }),
	};
	for (let a = 0; a < 5; a++) CUSTOM_FILTERS['proviso-enemy-' + a] = cards => cards.filter(c => provisoOf(c).enemy.has(a));
	for (let a = 0; a < 6; a++) CUSTOM_FILTERS['proviso-drop-' + a] = cards => cards.filter(c => provisoOf(c).drop.has(a));
	for (let a = 0; a < 5; a++) CUSTOM_FILTERS['enemy-attr-' + a] = cards => cards.filter(c => enemyAttrOf(c) === a);
	for (let a = 0; a < 5; a++) CUSTOM_FILTERS['self-attr-' + a] = cards => cards.filter(c => selfAttrOf(c).attrs.has(a));
	for (let a = 0; a <= 9; a++) CUSTOM_FILTERS['orb-' + a] = cards => cards.filter(c => orbColorsOf(c).has(a));

	function findFilter(path) {
		if (typeof path === 'string') return CUSTOM_FILTERS[path.replace('custom:', '')] || null;
		let node = specialSearchFunctions;
		for (const name of path) {
			node = node?.functions?.find(f => (f.otLangName?.chs ?? f.name) === name);
			if (!node) return null;
		}
		return typeof node.function === 'function' ? node.function : null;
	}

	const fstate = Object.assign({ chips: [], mode: 'and', maxCd: 0, turnsKind: '', minTurns: 0, impartAw: [], impartMode: 'and', impartAny: false, shieldCount: 0, shieldCmp: 'ge', minHpMul: 0, minCap: 0 }, load('skill-filter', {}));

	// ---------- 技能持续回合 ----------
	const K = typeof SkillKinds === 'object' ? SkillKinds : {};
	const TURN_KINDS = [
		['', '任意效果', null],
		['reduce', '减伤', [K.ReduceDamage]],
		['power', '攻击/回复buff', [K.PowerUp, K.SlotPowerUp]],
		['combo', '加C', [K.AddCombo]],
		['time', '加秒', [K.TimeExtend]],
		['void', '破吸', [K.VoidEnemyBuff]],
		['cap', '伤害上限', [K.IncreaseDamageCapacity]],
		['heal', '回合回血', [K.AutoHealBuff, K.AutoHeal]],
		['drop', '掉落提升', [K.OrbDropIncrease]],
		['skyfall', '无天降', [K.NoSkyfall]],
		['counter', '反击', [K.CounterAttack]],
		['mass', '全体攻击', [K.MassAttack]],
		['board', '板面大小', [K.BoardSizeChange]],
	];
	const turnsCache = new Map();
	// 技能里所有限时效果：[{ turns, kinds:Set }]
	const skillsReady = () => typeof Skills !== 'undefined' && Skills.length > 1000;
	function timedEffects(card) {
		if (!skillsReady()) return [];
		if (turnsCache.has(card.id)) return turnsCache.get(card.id);
		const out = [];
		const collectKinds = (node, set) => {
			if (Array.isArray(node)) node.forEach(n => collectKinds(n, set));
			else if (node && typeof node === 'object') {
				if (node.kind) set.add(node.kind);
				for (const v of Object.values(node)) if (v && typeof v === 'object') collectKinds(v, set);
			}
			return set;
		};
		const walk = node => {
			if (Array.isArray(node)) { node.forEach(walk); return; }
			if (!node || typeof node !== 'object') return;
			if (node.kind === K.ActiveTurns) {
				const t = Array.isArray(node.turns) ? Math.max(...node.turns) : Number(node.turns);
				if (t > 0) out.push({ turns: t, kinds: collectKinds(node.skills, new Set()) });
			}
			for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
		};
		try { if (card.activeSkillId) walk(skillParser(card.activeSkillId)); } catch (e) { /* 解析失败当作没有 */ }
		turnsCache.set(card.id, out);
		return out;
	}
	// 指定效果类型的最长持续回合（没有则 0）
	function maxTurns(card, kindKey = fstate.turnsKind) {
		const kinds = TURN_KINDS.find(k => k[0] === kindKey)?.[2];
		let best = 0;
		for (const e of timedEffects(card)) {
			if (kinds && !kinds.some(k => e.kinds.has(k))) continue;
			if (e.turns > best) best = e.turns;
		}
		return best;
	}
	function saveF() { save('skill-filter', fstate); }

	function minCd(card) {
		const sk = Skills?.[card.activeSkillId];
		if (!card.activeSkillId || !sk) return Infinity;
		return sk.initialCooldown - sk.maxLevel + 1;
	}

	function applySkillFilter(cards) {
		let result = cards;
		if (fstate.maxCd > 0) result = result.filter(c => minCd(c) <= fstate.maxCd);
		if (fstate.minTurns > 0) result = result.filter(c => maxTurns(c) >= fstate.minTurns);
		if (fstate.minHpMul > 0) result = result.filter(c => capsOf(c).hp >= fstate.minHpMul);
		if (fstate.minCap > 0) result = result.filter(c => capsOf(c).cap >= fstate.minCap * 1e8);
		// 破白盾的破坏数
		if (fstate.shieldCount > 0) {
			const n = fstate.shieldCount, cmp = fstate.shieldCmp;
			result = result.filter(c => {
				const v = shieldOf(c);
				if (!v) return false;
				return cmp === 'le' ? v <= n : cmp === 'eq' ? v === n : v >= n;
			});
		}
		// 觉醒赋予（武器技能）
		if (fstate.impartAny || fstate.impartAw.length) {
			const impartOf = MyPDC.impart?.impartOf;
			result = result.filter(c => {
				const imp = impartOf?.(c);
				if (!imp) return false;
				if (!fstate.impartAw.length) return true;
				return fstate.impartMode === 'or'
					? fstate.impartAw.some(a => imp.includes(a))
					: fstate.impartAw.every(a => imp.includes(a));
			});
		}
		const fns = fstate.chips.map(key => chipIndex.get(key)?.fn).filter(Boolean);
		if (!fns.length) return result;
		if (fstate.mode === 'or') {
			const ok = new Set();
			fns.forEach(fn => { try { fn(result).forEach(c => ok.add(c)); } catch (e) { console.error(e); } });
			return result.filter(c => ok.has(c));
		}
		return fns.reduce((cur, fn) => { try { return fn(cur); } catch (e) { console.error(e); return cur; } }, result);
	}

	// ---------- 觉醒搜索的两个选项（参考 PDC） ----------
	// 溜：主动技能加速的回合数按 1 回合 = 1 个 SB 觉醒计算；觉醒赋予：武器技能赋予的觉醒也算作该卡的觉醒
	const awOpt = Object.assign({ haste: false, impart: false }, load('awoken-opts', {}));
	const SB = 21;
	const hasteCache = new Map();
	function hasteTurns(card) {
		if (!skillsReady() || !card.activeSkillId) return 0;
		if (hasteCache.has(card.id)) return hasteCache.get(card.id);
		let best = 0;
		const walk = n => {
			if (Array.isArray(n)) { n.forEach(walk); return; }
			if (!n || typeof n !== 'object') return;
			if (n.kind === SkillKinds.SkillBoost) {
				const v = Number(n.min?.value ?? n.min) || 0;
				if (v > best) best = v;
			}
			for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
		};
		try { walk(skillParser(card.activeSkillId)); } catch (e) { /* 忽略 */ }
		hasteCache.set(card.id, best);
		return best;
	}
	function virtualAwakenings(card) {
		let extra = null;
		if (awOpt.haste) {
			const t = hasteTurns(card);
			if (t > 0) extra = Array(t).fill(SB);
		}
		if (awOpt.impart) {
			const imp = MyPDC.impart?.impartOf(card);
			if (imp) extra = (extra || []).concat(imp);
		}
		return extra ? card.awakenings.concat(extra) : null;
	}

	// 接在上游 searchCards 之后，这样搜索的结果、数量、排序都包含技能筛选
	if (typeof searchCards === 'function') {
		const originalSearch = searchCards;
		searchCards = function (cards, options) { // eslint-disable-line no-global-assign
			if ((awOpt.haste || awOpt.impart) && options?.awokens?.length) {
				// 给上游一份“虚拟觉醒”的卡片副本，沿用上游的等效觉醒、超觉醒等判断，结果再换回原卡片
				const virtual = cards.map(c => {
					const aw = c && virtualAwakenings(c);
					return aw ? Object.assign(Object.create(c), { awakenings: aw }) : c;
				});
				const found = originalSearch.call(this, virtual, options).map(c => Cards[c.id] || c);
				return applySkillFilter(found);
			}
			return applySkillFilter(originalSearch.apply(this, arguments));
		};
	}

	function buildAwokenOptions() {
		const target = document.querySelector('.search-box .awoken-div .selected-awokens-div');
		if (!target || document.querySelector('.mypdc-awoken-opts')) return;
		const opt = (key, text, title) => el('label', { title },
			el('input', { type: 'checkbox', checked: awOpt[key], onchange: e => { awOpt[key] = e.target.checked; save('awoken-opts', awOpt); MyPDC.list.autoSearch(); } }),
			text);
		target.before(el('div', { class: 'mypdc-awoken-opts mypdc-row' },
			opt('haste', '溜技能回合数算作SB', '主动技能的加速回合数按 1 回合 = 1 个 SB 觉醒计算（搜 SB / SB+ 时有用）'),
			opt('impart', '觉醒赋予算作觉醒', '武器技能赋予的觉醒也当作这张卡的觉醒来搜索')));
	}

	// 精简上游搜索栏：类型 AND/OR 挪到“类型：”右边；去掉杀觉醒快捷按钮、官方觉醒排序开关、快速开关一栏
	// 类型 AND/OR 开关：两边都写上文字（OR ◯ AND），当前生效的一边加粗
	function typeAndOrLabels() {
		const ipt = document.getElementById('type-and-or');
		if (!ipt || document.querySelector('.mypdc-or-text')) return;
		ipt.before(el('span', { class: 'mypdc-or-text' }, 'OR'));
	}

	function tidySearchBox() {
		typeAndOrLabels();
		const fast = document.querySelector('.search-box .fast-switch');
		fast?.querySelectorAll('input[type=checkbox]').forEach(i => { i.checked = false; });
		const official = document.getElementById('show-official-awoken-sorting');
		if (official?.checked) { official.checked = false; official.dispatchEvent(new Event('change')); }
	}

	const chipIndex = new Map();
	let clearAll = () => {};

	function runSearch() { MyPDC.list.autoSearch(); }

	function buildSkillFilter() {
		const anchor = document.querySelector('.search-box .special-div');
		if (!anchor || document.querySelector('.mypdc-skill-filter')) return;
		const countLabel = el('span', { class: 'mypdc-chip-count' });
		const chipButtons = [];
		const refresh = () => {
			chipButtons.forEach(b => b.classList.toggle('on', fstate.chips.includes(b.dataset.key)));
			const n = fstate.chips.length + (fstate.maxCd > 0 ? 1 : 0) + (fstate.minTurns > 0 ? 1 : 0) + fstate.impartAw.length + (fstate.impartAny ? 1 : 0) + (fstate.shieldCount > 0 ? 1 : 0) + (fstate.minHpMul > 0 ? 1 : 0) + (fstate.minCap > 0 ? 1 : 0);
			shieldCountSel.value = String(fstate.shieldCount);
			shieldCmpSel.value = fstate.shieldCmp;
			fillImpart();
			impartIcons.forEach(i => i.classList.toggle('on', fstate.impartAw.includes(+i.dataset.awokenIcon)));
			impartAnyBox.checked = fstate.impartAny;
			impartModeSel.value = fstate.impartMode;
			countLabel.textContent = n ? `（已选 ${n} 项）` : '';
		};

		const groups = SKILL_CHIPS.map(([title, chips]) => {
			const items = chips.map(([label, path, attr]) => {
				const fn = findFilter(path);
				if (!fn) return null;
				const key = typeof path === 'string' ? path : path.join('/');
				chipIndex.set(key, { fn, label });
				const b = el('button', { type: 'button', class: 'mypdc-chip' + (attr !== undefined ? ` mypdc-chip-attr-${attr}` : ''), 'data-key': key, title: typeof path === 'string' ? label : path.slice(1).join(' › '),
					onclick: () => {
						const i = fstate.chips.indexOf(key);
						if (i >= 0) fstate.chips.splice(i, 1); else fstate.chips.push(key);
						saveF(); refresh(); runSearch();
					} }, label);
				chipButtons.push(b);
				return b;
			}).filter(Boolean);
			return items.length ? el('div', { class: 'mypdc-chip-group' }, el('span', { class: 'mypdc-chip-title' }, title), items) : null;
		});
		// 去掉已失效的选项
		fstate.chips = fstate.chips.filter(k => chipIndex.has(k));

		// 破白盾：破坏数 + 以上/以下/仅
		const shieldCountSel = el('select', { onchange: e => { fstate.shieldCount = Number(e.target.value) || 0; saveF(); refresh(); runSearch(); } },
			[[0, '破坏数不限'], [0.5, '0.5个'], [1, '1个'], [2, '2个'], [3, '3个']].map(([v, t]) => el('option', { value: v }, t)));
		const shieldCmpSel = el('select', { onchange: e => { fstate.shieldCmp = e.target.value; saveF(); if (fstate.shieldCount) runSearch(); } },
			el('option', { value: 'ge' }, '以上'), el('option', { value: 'le' }, '以下'), el('option', { value: 'eq' }, '仅'));
		const shieldRow = groups.find(g => g?.firstChild?.textContent === '破白盾');
		shieldRow?.append(shieldCountSel, shieldCmpSel);

		// 数值下限：HP上限（倍）、伤害上限（亿），填了就筛选
		const numIn = (key, attrs, parse) => el('input', Object.assign({ type: 'number', min: 0, value: fstate[key] || '', placeholder: '不限', style: 'width:4.5em',
			onchange: e => { fstate[key] = Math.max(0, parse(e.target.value) || 0); saveF(); refresh(); runSearch(); } }, attrs));
		const capRow = el('div', { class: 'mypdc-chip-group mypdc-cap-row' },
			el('span', { class: 'mypdc-chip-title' }, '数值下限'),
			el('label', null, 'HP上限 ≥ ', numIn('minHpMul', { step: 0.1 }, v => parseFloat(v)), ' 倍'),
			el('label', null, '伤害上限 ≥ ', numIn('minCap', { step: 10 }, v => parseFloat(v)), ' 亿'));
		const buffIdx = groups.findIndex(g => g?.firstChild?.textContent === '强化');
		groups.splice(buffIdx >= 0 ? buffIdx + 1 : groups.length, 0, capRow);

		const awName = a => {
			try { return localTranslating.skill_parse.awokens[a]({ icon: '' }).textContent.trim(); } catch (e) { return ''; }
		};
		// 觉醒赋予：只列出有武器能赋予的觉醒（怪物数据读完后再填充）
		const impartIcons = [];
		const impartIconBox = el('div', { class: 'mypdc-impart-icons' });
		let impartFilled = false;
		function fillImpart() {
			const impartOf = MyPDC.impart?.impartOf;
			if (impartFilled || !impartOf || !(Cards?.length > 100) || !skillsReady()) return;
			impartFilled = true;
			const impartable = new Set();
			Cards.forEach(c => { if (c?.enabled) impartOf(c)?.forEach(a => impartable.add(a)); });
			const orderOf = typeof official_awoken_sorting !== 'undefined' && Array.isArray(official_awoken_sorting) ? official_awoken_sorting : [];
			const list = [...impartable].sort((a, b) => {
				const ia = orderOf.indexOf(a), ib = orderOf.indexOf(b);
				return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a - b;
			});
			fstate.impartAw = fstate.impartAw.filter(a => impartable.has(a));
			list.forEach(a => {
				const b = el('button', { type: 'button', class: 'awoken-icon mypdc-impart-icon', 'data-awoken-icon': a,
					onmouseenter: e => { if (!e.currentTarget.title) e.currentTarget.title = awName(a); },
					onclick: () => {
						const i = fstate.impartAw.indexOf(a);
						if (i >= 0) fstate.impartAw.splice(i, 1); else fstate.impartAw.push(a);
						saveF(); refresh(); runSearch();
					} });
				impartIcons.push(b);
				impartIconBox.append(b);
			});
		}
		const impartAnyBox = el('input', { type: 'checkbox', onchange: e => { fstate.impartAny = e.target.checked; saveF(); refresh(); runSearch(); } });
		const impartModeSel = el('select', { onchange: e => { fstate.impartMode = e.target.value; saveF(); if (fstate.impartAw.length) runSearch(); } },
			el('option', { value: 'and' }, '全部(AND)'), el('option', { value: 'or' }, '任一(OR)'));
		const impartBox = el('div', { class: 'mypdc-impart-filter' },
			el('div', { class: 'mypdc-row' },
				el('span', { class: 'mypdc-chip-title' }, '觉醒赋予'),
				el('label', null, impartAnyBox, ' 有觉醒赋予技能'),
				el('label', null, '所选觉醒 ', impartModeSel),
				el('span', { class: 'mypdc-hint' }, '点觉醒图标：找能赋予这些觉醒的武器')),
			impartIconBox);

		const panel = el('details', { class: 'mypdc-skill-filter', open: load('skill-filter-open', true) },
			el('summary', null, '★主动技能筛选', countLabel),
			el('div', { class: 'mypdc-row' },
				el('label', null, '条件关系 ',
					el('select', { onchange: e => { fstate.mode = e.target.value; saveF(); runSearch(); } },
						el('option', { value: 'and', selected: fstate.mode === 'and' }, '全部满足(AND)'),
						el('option', { value: 'or', selected: fstate.mode === 'or' }, '任一满足(OR)'))),
				el('label', null, '最短CD ≤ ',
					el('input', { type: 'number', min: 0, max: 99, value: fstate.maxCd || '', placeholder: '不限', style: 'width:4em',
						onchange: e => { fstate.maxCd = Math.max(0, parseInt(e.target.value, 10) || 0); saveF(); refresh(); runSearch(); } })),
				el('label', { title: '技能里该效果持续的回合数' }, '持续回合 ',
					el('select', { class: 'mypdc-turns-kind', onchange: e => { fstate.turnsKind = e.target.value; saveF(); if (fstate.minTurns) runSearch(); MyPDC.list.render(); } },
						TURN_KINDS.map(([k, t]) => el('option', { value: k, selected: fstate.turnsKind === k }, t))),
					' ≥ ',
					el('input', { type: 'number', class: 'mypdc-min-turns', min: 0, max: 99, value: fstate.minTurns || '', placeholder: '不限', style: 'width:4em',
						onchange: e => { fstate.minTurns = Math.max(0, parseInt(e.target.value, 10) || 0); saveF(); refresh(); runSearch(); } }),
					' 回合'),
				el('button', { type: 'button', onclick: () => clearAll() }, '清除技能条件'),
			),
			groups,
			impartBox,
		);
		panel.addEventListener('toggle', () => { save('skill-filter-open', panel.open); refresh(); });
		document.querySelector('.search-box')?.addEventListener('toggle', refresh);
		anchor.before(panel);
		refresh();

		function resetState() {
			Object.assign(fstate, { chips: [], maxCd: 0, mode: 'and', turnsKind: '', minTurns: 0, impartAw: [], impartMode: 'and', impartAny: false, shieldCount: 0, shieldCmp: 'ge', minHpMul: 0, minCap: 0 }); saveF();
			panel.querySelectorAll('input[type=number]').forEach(i => { i.value = ''; });
			panel.querySelector('select').value = 'and';
			panel.querySelector('.mypdc-turns-kind').value = '';
			refresh();
		}
		clearAll = () => { resetState(); runSearch(); MyPDC.list.render(); };
		// 上游“清空搜索”也清除这里的技能条件（之后会自动重新搜索）
		document.querySelector('.search-box .search-clear')?.addEventListener('click', resetState);
	}

	// ---------------- 列表显示 ----------------
	const lstate = Object.assign({ key: null, desc: true }, load('list-sort', {}));
	const PAGE = 200;
	let shown = PAGE;
	let wrap, ul;

	const ATTR_CHARS = ['火', '水', '木', '光', '暗', '心'];
	const COLUMNS = [
		{ key: 'icon', title: '' },
		{ key: 'id', title: 'No.', value: c => c.id, asc: true },
		{ key: 'name', title: '名称', value: c => cardName(c.id), asc: true, text: true },
		{ key: 'attr', title: '属性', value: c => c.attrs[0] * 10 + (c.attrs[1] >= 0 ? c.attrs[1] : 9), asc: true },
		{ key: 'rarity', title: '★', value: c => c.rarity },
		{ key: 'hp', title: 'HP', value: c => S.stats(c)?.hp ?? 0 },
		{ key: 'atk', title: '攻击', value: c => S.stats(c)?.atk ?? 0 },
		{ key: 'rcv', title: '回复', value: c => S.stats(c)?.rcv ?? 0 },
		{ key: 'cd', title: '最短CD', short: 'CD', value: c => minCd(c), asc: true },
		{ key: 'turns', title: '持续', value: c => maxTurns(c) },
		{ key: 'awoken', title: '觉醒 / 超觉醒' },
	];
	// 手机上显示的列（名称、觉醒放到每只宠物的第二行）
	const COMPACT_KEYS = ['icon', 'id', 'hp', 'atk', 'rcv', 'cd'];
	// 手机，或电脑布局下结果栏比较窄时，用两行的紧凑列表
	const isCompact = () => document.documentElement.clientWidth <= 700 ||
		(!!document.body?.classList.contains('mypdc-desk') && (document.querySelector('.mypdc-desk-results')?.clientWidth || 0) < 900);
	let lastCompact = isCompact();
	window.addEventListener('resize', () => setTimeout(() => { if (isCompact() !== lastCompact) { lastCompact = isCompact(); render(); } }, 300));

	function selectCard(id) {
		const input = document.getElementById('card-id');
		const form = document.getElementById('form-id-search');
		if (!input || !form) return;
		input.value = id;
		form.onchange?.();
	}

	function awokenIcons(list, cls) {
		return el('span', { class: cls }, list.map(a => el('span', { class: 'awoken-icon', 'data-awoken-icon': a })));
	}

	let renderTimer = null;
	function render() {
		if (renderTimer) return;
		renderTimer = setTimeout(() => { renderTimer = null; doRender(); }, 30);
	}

	function sortedRows(cards) {
		const rows = cards.map(card => ({ card }));
		const col = COLUMNS.find(c => c.key === lstate.key && c.value);
		if (col) {
			const dir = lstate.desc ? -1 : 1;
			const vals = new Map(rows.map(r => [r, col.value(r.card)]));
			rows.sort((a, b) => {
				const va = vals.get(a), vb = vals.get(b);
				const d = col.text ? String(va).localeCompare(String(vb), 'zh') : va - vb;
				return d * dir || a.card.id - b.card.id;
			});
		}
		return { rows, col };
	}

	// ---------------- 搜索结果很多时不拖慢 ----------------
	// 上游会给每个结果都生成一个头像（几千个时要好几秒）。这里截住结果：列表模式只按需画当前显示的行，
	// 图标模式只把排序后的前 iconLimit 个交给上游画头像
	const ICON_PAGE = 300;
	let fullCards = null, iconLimit = ICON_PAGE, origShowSearch = null;
	function hookShowSearch() {
		if (typeof showSearch !== 'function' || showSearch.__mypdc) return;
		origShowSearch = showSearch;
		const wrapped = function (arr, addition) {
			if (typeof arr === 'number') arr = [arr];
			if (!Array.isArray(arr)) return origShowSearch.apply(this, arguments);
			fullCards = arr.map(x => (typeof x === 'object' ? x : Cards[x])).filter(c => c);
			iconLimit = ICON_PAGE; shown = PAGE;
			const r = origShowSearch.call(this, iconSlice(), addition);
			render();
			return r;
		};
		wrapped.__mypdc = true;
		showSearch = wrapped; // eslint-disable-line no-global-assign
	}
	function iconSlice() {
		if (!S.cfg.iconView) return [];
		return sortedRows(fullCards || []).rows.slice(0, iconLimit).map(r => r.card);
	}
	// 图标模式下排序或数量变了：重新交给上游画
	function redrawIcons() {
		if (!origShowSearch || !fullCards) return;
		origShowSearch.call(window, iconSlice());
	}
	function cardHead(card) {
		if (typeof createCardA !== 'function') return el('span');
		const dom = createCardA({ noBoxCount: true });
		dom.removeAttribute('href');
		try { changeid({ id: card.id }, dom); } catch (e) { /* 忽略 */ }
		return dom;
	}

	function setSort(key) {
		const c = COLUMNS.find(x => x.key === key);
		if (!c) { lstate.key = null; }
		else if (lstate.key === key) lstate.desc = !lstate.desc;
		else { lstate.key = key; lstate.desc = !c.asc; }
		save('list-sort', lstate); shown = PAGE;
		if (S.cfg.iconView && fullCards) { iconLimit = ICON_PAGE; redrawIcons(); }
		render();
	}

	// 排序栏（图标模式下用来选排序；列表模式下直接点表头）
	let sortBar;
	function renderSortBar() {
		if (!sortBar) return;
		sortBar.innerHTML = '';
		sortBar.append('排序 ',
			el('select', { onchange: e => setSort(e.target.value) },
				el('option', { value: '' }, '默认'),
				COLUMNS.filter(c => c.value).map(c => el('option', { value: c.key, selected: c.key === lstate.key }, c.title))),
			lstate.key ? el('button', { type: 'button', onclick: () => setSort(lstate.key) }, lstate.desc ? '▼ 从大到小' : '▲ 从小到大') : null,
		);
	}

	let reordering = false;
	function doRender() {
		const listView = !S.cfg.iconView;
		document.body.classList.toggle('mypdc-listview', listView);
		renderSortBar();
		if (!wrap) return;
		const cards = fullCards || [...ul.children].filter(li => li.card).map(li => li.card);
		updateCount(cards.length);

		if (!listView) { // 图标模式：上游画的是排序后的前 iconLimit 个，头像上显示排序数值
			const col = COLUMNS.find(c => c.key === lstate.key && c.value);
			[...ul.children].filter(li => li.card).forEach(li => {
				let badge = li.querySelector('.mypdc-sortval');
				if (col && !col.text && col.key !== 'id') {
					if (!badge) { badge = el('span', { class: 'mypdc-sortval' }); li.append(badge); }
					const v = col.value(li.card);
					badge.textContent = Number.isFinite(v) ? fmt(v) : '-';
				} else badge?.remove();
			});
			let more = ul.parentElement.querySelector('.mypdc-icon-more');
			if (cards.length > iconLimit) {
				if (!more) { more = el('button', { type: 'button', class: 'mypdc-more mypdc-icon-more', onclick: () => { iconLimit += ICON_PAGE; redrawIcons(); } }); ul.after(more); }
				more.textContent = `显示更多（${Math.min(iconLimit, cards.length)} / ${cards.length}）`;
			} else more?.remove();
			return;
		}
		ul.parentElement.querySelector('.mypdc-icon-more')?.remove();
		const { rows } = sortedRows(cards);
		const heads = cards;

		const scroll = wrap.scrollTop;
		wrap.innerHTML = '';
		// 没有结果时整块不显示（和上游图标列表为空时一样）
		wrap.classList.toggle('mypdc-empty', !heads.length);
		if (!heads.length) return;

		// 手机：去掉不必要的列，名称和觉醒放在第二行，整张表不需要左右滚动
		const compact = isCompact();
		const cols = compact ? COLUMNS.filter(c => COMPACT_KEYS.includes(c.key)) : COLUMNS;
		const head = el('tr', null, cols.map(c => {
			const active = c.key === lstate.key;
			return el('th', {
				class: (c.value ? 'mypdc-sortable' : '') + (active ? ' mypdc-sorted' : ''),
				onclick: c.value ? () => setSort(c.key) : null,
			}, compact && c.short ? c.short : c.title, active ? (lstate.desc ? ' ▼' : ' ▲') : '');
		}));
		const table = el('table', { class: 'mypdc-list-table' + (compact ? ' mypdc-compact' : '') }, el('thead', null, head));
		const currentId = parseInt(document.getElementById('card-id')?.value, 10);

		rows.slice(0, shown).forEach(({ card }) => {
			const st = S.stats(card);
			const icon = cardHead(card);
			const attrs = card.attrs.filter(a => a >= 0 && a <= 5);
			const supers = (card.superAwakenings || []);
			const cd = Number.isFinite(minCd(card)) ? minCd(card) : '-';
			const turnsTd = () => el('td', { title: (TURN_KINDS.find(k => k[0] === fstate.turnsKind)?.[1] || '') + '最长持续回合' }, maxTurns(card) || '-');
			const awoken = () => [
				awokenIcons(card.awakenings, 'mypdc-aw'),
				supers.length ? awokenIcons(supers, 'mypdc-aw mypdc-saw') : null,
				st?.sawoken ? el('span', { class: 'mypdc-saw-pick', title: 'HP计算采用的超觉醒' }, '超:', el('span', { class: 'awoken-icon', 'data-awoken-icon': st.sawoken })) : null,
			];
			const body = el('tbody', { class: card.id === currentId ? 'mypdc-current' : null, onclick: () => {
				selectCard(card.id);
				table.querySelectorAll('.mypdc-current').forEach(r => r.classList.remove('mypdc-current'));
				body.classList.add('mypdc-current');
			} });
			if (compact) {
				body.append(
					el('tr', { class: 'mypdc-r1' },
						el('td', { class: 'mypdc-list-icon', rowspan: 2 }, icon),
						el('td', null, card.id),
						el('td', { class: 'mypdc-num' }, st ? fmt(st.hp) : '-'),
						el('td', { class: 'mypdc-num' }, st ? fmt(st.atk) : '-'),
						el('td', { class: 'mypdc-num' }, st ? fmt(st.rcv) : '-'),
						el('td', null, cd)),
					el('tr', { class: 'mypdc-r2' },
						el('td', { class: 'mypdc-list-awoken', colspan: cols.length - 1 },
							el('div', { class: 'mypdc-list-name' }, cardName(card.id)),
							awoken())));
			} else {
				body.append(el('tr', null,
					el('td', { class: 'mypdc-list-icon' }, icon),
					el('td', null, card.id),
					el('td', { class: 'mypdc-list-name' }, el('span', null, cardName(card.id))),
					el('td', null, attrs.map(a => el('span', { class: `mypdc-attr mypdc-attr-${a}` }, ATTR_CHARS[a]))),
					el('td', null, card.rarity),
					el('td', { class: 'mypdc-num' }, st ? fmt(st.hp) : '-'),
					el('td', { class: 'mypdc-num' }, st ? fmt(st.atk) : '-'),
					el('td', { class: 'mypdc-num' }, st ? fmt(st.rcv) : '-'),
					el('td', null, cd),
					turnsTd(),
					el('td', { class: 'mypdc-list-awoken' }, awoken())));
			}
			table.append(body);
		});
		wrap.append(table);
		if (rows.length > shown) {
			wrap.append(el('button', { type: 'button', class: 'mypdc-more', onclick: () => { shown += PAGE; render(); } },
				`显示更多（${shown} / ${rows.length}）`));
		}
		wrap.scrollTop = scroll;
	}

	// ---------------- 条件一改就自动搜索 ----------------
	function searchOptionsEmpty() {
		const box = document.querySelector('.search-box');
		const o = box?.getSearchOptions?.();
		if (!o) return false;
		return o.attrs.every(a => !a) && !o.types.length && !o.rares.length && !o.awokens.length && !o.sawokens.length &&
			!o.canAssist && !o.canLv110 && !o.is8Latent && !o.notWeapon &&
			o.specialFilters.every(f => !f || f.every(n => !n)) &&
			!fstate.chips.length && !fstate.maxCd && !fstate.minTurns && !fstate.impartAw.length && !fstate.impartAny && !fstate.shieldCount && !fstate.minHpMul && !fstate.minCap;
	}
	let searchTimer = null;
	function autoSearch() {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => {
			if (searchOptionsEmpty()) {
				// 没有任何条件时不列出全部 1 万多只，改为显示最新的 100 只
				const form = document.getElementById('form-string-search');
				const input = form?.querySelector('[name="search-string"]');
				if (input) input.value = '';
				// 直接调用上游的提交处理（不依赖 requestSubmit，旧版 iOS Safari 没有）
				if (typeof form?.onsubmit === 'function') form.onsubmit(new Event('submit', { cancelable: true }));
				else form?.requestSubmit?.();
			} else {
				document.querySelector('.search-box .search-start')?.click();
			}
		}, 250);
	}
	function setupAutoSearch() {
		const box = document.querySelector('.search-box');
		if (!box) return;
		const ignore = '.mypdc-sort-cfg, .mypdc-skill-filter, .sort-div, .additional-div, .search-close, .search-share, .search-start, summary';
		const handler = e => { if (!e.target.closest(ignore)) autoSearch(); };
		box.addEventListener('change', handler);
		box.addEventListener('click', e => { if (e.target.closest('button, .awoken-icon, .type-icon') && !e.target.closest('select')) handler(e); });
		// 打开搜索栏时，如果还没有结果就先搜一次
		box.addEventListener('toggle', () => { if (box.open && !fullCards && !ul?.children.length) autoSearch(); });
	}

	// ---------------- 选中宠物时把加蛋设为 +297 / +891 ----------------
	function applyPlusToEditBox() {
		const editBox = document.querySelector('.edit-box');
		const btns = [...document.querySelectorAll('.edit-box .m-plus-fast-setting')];
		if (!editBox || !btns.length) return;
		const want = S.cfg.plus891 && !editBox.isAssist ? '3' : '1';
		btns.find(b => b.value === want)?.click();
	}
	function setupPlus() {
		const form = document.getElementById('form-id-search');
		if (!form || form.__mypdc) return;
		const original = form.onchange;
		form.onchange = function () {
			const r = original?.apply(this, arguments);
			applyPlusToEditBox();
			return r;
		};
		form.__mypdc = true;
		let last = S.cfg.plus891;
		S.onChange(() => { // 切换“满加蛋”时也更新正在编辑的宠物
			if (S.cfg.plus891 === last) return;
			last = S.cfg.plus891;
			const editBox = document.querySelector('.edit-box');
			if (editBox && !editBox.classList.contains('display-none') && editBox.mid > 0) applyPlusToEditBox();
		});
	}

	// ---------------- 随时显示结果数量，点一下跳到结果列表（取代上游固定位置的数量） ----------------
	let fab, resultCount = 0;
	function listTarget() { return !S.cfg.iconView ? wrap : ul; }
	function updateFab() {
		if (!fab) return;
		const box = document.querySelector('.edit-box');
		const search = document.querySelector('.edit-box .search-box');
		const target = listTarget();
		let show = box && !box.classList.contains('display-none') && search?.open && !searchOptionsEmpty();
		if (show && target && resultCount > 0) {
			const r = target.getBoundingClientRect();
			// 列表已经在屏幕里就不用显示
			if (r.height > 0 && r.top < window.innerHeight - 60 && r.bottom > 60) show = false;
		}
		fab.classList.toggle('mypdc-show', !!show);
	}
	function updateCount(n) {
		resultCount = n;
		if (!fab) {
			fab = el('button', { type: 'button', class: 'mypdc-result-fab', onclick: () => {
				const t = listTarget();
				if (resultCount > 0 && t) window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 8, behavior: 'smooth' });
			} });
			document.body.append(fab);
			window.addEventListener('scroll', updateFab, { passive: true });
			window.addEventListener('resize', updateFab);
			document.addEventListener('toggle', updateFab, true);
			const box = document.querySelector('.edit-box');
			if (box) new MutationObserver(updateFab).observe(box, { attributes: true, attributeFilter: ['class'] });
		}
		fab.textContent = n > 0 ? `🔍 ${n} 个结果 ↓` : '🔍 没有符合的结果';
		fab.classList.toggle('mypdc-none', !(n > 0));
		requestAnimationFrame(updateFab);
	}

	function buildList() {
		ul = document.querySelector('.search-mon-list');
		if (!ul || wrap) return;
		wrap = el('div', { class: 'mypdc-list-wrap' });
		sortBar = el('div', { class: 'mypdc-sort-bar' });
		ul.before(sortBar, wrap);
		new MutationObserver(() => { if (reordering) return; shown = PAGE; render(); }).observe(ul, { childList: true });
		let lastIcon = S.cfg.iconView;
		S.onChange(() => { if (S.cfg.iconView && (S.cfg.iconView !== lastIcon || lstate.key)) redrawIcons(); lastIcon = S.cfg.iconView; render(); });
		render();
	}

	// ---------------- 一键清空全部筛选条件（标题栏右侧，与“取消”对称） ----------------
	function clearAllFilters() {
		document.querySelector('.search-box .search-clear')?.click(); // 上游条件 + 本站技能筛选（已监听）
		const notWeapon = document.getElementById('not-weapon');
		if (notWeapon) notWeapon.checked = false;
		const str = document.querySelector('#form-string-search [name="search-string"]');
		if (str) str.value = '';
		autoSearch();
	}
	function buildClearAll() {
		const title = document.querySelector('.edit-box .edit-box-title');
		if (!title || title.querySelector('.mypdc-clear-all')) return;
		title.append(el('button', { type: 'button', class: 'mypdc-clear-all brown-button', title: '清空所有搜索和筛选条件', onclick: clearAllFilters }, '清空条件'));
	}

	window.addEventListener('load', () => {
		tidySearchBox();
		buildAwokenOptions();
		buildClearAll();
		buildSkillFilter();
		buildList();
		setTimeout(hookShowSearch);
		setupAutoSearch();
		setupPlus();
	});
	MyPDC.list = { render, applySkillFilter, fstate, autoSearch, get fullCards() { return fullCards; } };
})();
