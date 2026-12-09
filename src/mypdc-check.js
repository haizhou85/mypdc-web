'use strict';
// 我的 PDC：关卡检查 —— 按关卡行动轴（每层要准备的技能）逐层检查当前队伍：
// 谁能解觉醒 / 解禁消 / 破白盾 / 改版 / 开盾，到那一层时技能溜好了没有，扛不扛得住写在行动轴里的伤害。
(function () {
	const { el, load, save, fmt, cardName } = MyPDC;
	const st = Object.assign({ open: true, tpf: 1, all: false }, load('check-state', {}));
	const saveSt = () => save('check-state', st);
	const FULL = 9999;

	// ---------- 行动轴文字 → 需求 ----------
	const num = s => Number(String(s).replace(/,/g, ''));
	// 关键词后面第一个“N 回合”；没有写回合数时看“封觉醒 N 回合 / 觉醒无效 N 回合”
	function turnsAfter(text, key, alt) {
		const i = text.indexOf(key);
		if (i < 0) return null;
		const m = text.slice(i + key.length).match(/^[^0-9|]*?(\d+)\s*回合/); // 不跨过“|”（做什么 | 什么时候）
		if (m) return +m[1];
		const a = alt && text.match(alt);
		return a ? +a[1] : 0; // 0 = 没写回合数，有就行
	}
	// 伤害：“当前 HP 的 400%”→ 重力；“2000 万 / 1.95 亿”→ 固定数值（取最大）
	function damageOf(text) {
		const g = text.match(/当前\s*HP\s*的\s*(\d+)%/);
		if (g) return { type: 'gravity', damage: +g[1] };
		let best = 0;
		for (const m of text.matchAll(/([\d.]+)\s*(万|亿)(?!\s*[×xX])/g)) {
			if (/面\s*[×xX]\s*$/.test(text.slice(0, m.index))) continue; // 白盾耐久不是伤害
			best = Math.max(best, num(m[1]) * (m[2] === '亿' ? 1e8 : 1e4));
		}
		return best > 0 ? { type: 'normal', damage: best } : null;
	}
	function needsOf(m) {
		const t = m.t || '', w = m.w || '', all = t + ' | ' + w;
		const out = [];
		const aw = turnsAfter(all, '解觉醒', /(?:封觉醒|觉醒无效)\s*(\d+)\s*回合/);
		if (m.k === 'awoken' || aw !== null) out.push({ type: 'awoken', turns: aw || 0 });
		const bd = turnsAfter(all, '解禁消', /禁\S*\s*(\d+)\s*回合/);
		if (m.k === 'bind' || bd !== null) out.push({ type: 'bind', turns: bd || 0 });
		if (m.k === 'void') {
			const v = all.match(/(\d+)\s*面\s*[×xX]\s*([\d.]+)\s*亿/);
			let faces = v ? +v[1] : 1;
			if (/先制、超根性各|两次/.test(all)) faces *= 2;
			out.push({ type: 'void', faces, hp: v ? num(v[2]) : 0, keep: /留破盾/.test(t) });
		}
		if (m.k === 'board' || /改版/.test(t)) out.push({ type: 'board' });
		const dmg = damageOf(w) || damageOf(t);
		if (m.k === 'shield') out.push({ type: 'shield', dmg, early: /须已生效/.test(all) }); // 须已生效：上一层击杀前就要开
		else if (dmg && ['wave', 'danger', 'hp'].includes(m.k) && !/击杀/.test(t)) out.push({ type: 'survive', dmg, wave: /虚无波动/.test(all) });
		if (m.k === 'hp') out.push({ type: 'hp' });
		if (m.k === 'wave' || /补\s*Buff/i.test(t)) out.push({ type: 'rebuff' });
		if (m.k === 'danger' && !dmg) out.push({ type: 'info' });
		return out;
	}

	// ---------- 队伍技能 ----------
	const ready = () => typeof Skills !== 'undefined' && Skills.length > 1000 && typeof skillParser === 'function';
	function cdOf(card) {
		const sk = Skills?.[card?.activeSkillId];
		if (!card?.activeSkillId || !sk) return 0;
		return Math.max(1, sk.initialCooldown - sk.maxLevel + 1);
	}
	function capsOfCard(card) {
		const c = { awoken: 0, bind: 0, normal: 0, breaks: 0, board: 0, shield: null, hpUp: 0, boost: 0 };
		if (!card?.activeSkillId) return c;
		const walk = (n, turns) => {
			if (Array.isArray(n)) { n.forEach(x => walk(x, turns)); return; }
			if (!n || typeof n !== 'object') return;
			switch (n.kind) {
				case 'active-turns': {
					const t = Array.isArray(n.turns) ? Math.max(...n.turns) : Number(n.turns) || 0;
					walk(n.skills, t);
					return;
				}
				case 'unbind':
					c.awoken = Math.max(c.awoken, Number(n.awakenings) || 0);
					c.bind = Math.max(c.bind, Number(n.matches) || 0);
					c.normal = Math.max(c.normal, Number(n.normal) || 0);
					break;
				case 'breaking-shield': c.breaks = Math.max(c.breaks, Number(n.value?.value) || 0); break;
				case 'board-change': case 'drop-refresh': c.board = 2; break;
				case 'change-orbs': case 'generate-orbs': case 'fixed-orbs': c.board = Math.max(c.board, 1); break;
				case 'skill-boost': c.boost = Math.max(c.boost, Number(n.min?.value ?? n.min) || 0); break;
				case 'reduce-damage': {
					const rate = Number(n.percent?.value) || 0;
					if (rate > 0 && turns > 0 && (!c.shield || rate > c.shield.rate)) {
						const mask = n.attrs === 'all' ? 31 : (Array.isArray(n.attrs) ? n.attrs.reduce((a, x) => a | (1 << x), 0) : 31);
						c.shield = { rate, mask, prob: Number(n.prob) || 1, turns };
					}
					break;
				}
			}
			for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v, turns);
		};
		try { walk(skillParser(card.activeSkillId), 0); } catch (e) { /* 解析失败当作没有 */ }
		return c;
	}
	// 每个队员一次开技 = 辅助技能 + 本体技能一起发动，CD 相加
	function activations(team) {
		const [members, assists] = team;
		const hpList = MyPDC.skillUse?.teamSkills?.(team)?.hp || [];
		return members.map((m, i) => {
			const base = m?.id > 0 ? Cards[m.id] : null;
			if (!base) return null;
			const as = assists?.[i]?.id > 0 ? Cards[assists[i].id] : null;
			const a = capsOfCard(base), b = as?.activeSkillId ? capsOfCard(as) : null;
			const c = Object.assign({}, a);
			if (b) {
				['awoken', 'bind', 'normal', 'breaks', 'board', 'boost'].forEach(k => { c[k] = k === 'breaks' ? a.breaks + b.breaks : Math.max(a[k], b[k]); });
				if (b.shield && (!a.shield || b.shield.rate > a.shield.rate)) c.shield = b.shield;
			}
			c.hpUp = hpList.filter(h => h.key.startsWith(i + '-')).reduce((x, h) => Math.max(x, h.rate), 0);
			c.cd = cdOf(base) + (b ? cdOf(as) : 0);
			c.idx = i;
			c.name = `${i + 1}号 ${cardName(base.id)}` + (b ? ` + ${cardName(as.id)}` : '');
			c.short = `${i + 1}号`;
			return c;
		}).filter(Boolean);
	}
	function teamSB(team) {
		if (typeof awokenCountInTeam !== 'function') return 0;
		try { return awokenCountInTeam(team, 21, solo, teamsCount) + awokenCountInTeam(team, 56, solo, teamsCount) * 2; } catch (e) { return 0; }
	}

	// ---------- 逐层检查 ----------
	function floorAttrs(fl) {
		const s = new Set();
		(fl.enemies || []).forEach(en => {
			if (en.attr >= 0) s.add(en.attr);
			(en.skills || []).forEach(sk => { if (sk.attr >= 0) s.add(sk.attr); });
		});
		return s.size ? [...s] : [0, 1, 2, 3, 4]; // 不知道属性时按最不利的属性算
	}
	function survive(D, stage, attrs, dmg, shield, hpScale) {
		const info0 = D.teamInfo(stage);
		if (!info0) return null;
		const hpMul = info0.use?.hpMul || 1;
		const info = Object.assign({}, info0, { maxHp: Math.round(info0.maxHp / hpMul * (hpScale || 1)), use: { shield: shield ? { mask: shield.mask, rate: shield.rate, prob: shield.prob } : null, hpMul: 1 } });
		let worst = null;
		attrs.forEach(attr => {
			const r = D.hit(info, { damage: dmg.damage, hits: 1, type: dmg.type }, attr, 0);
			if (!worst || r.remain < worst.remain) worst = Object.assign({ attr }, r);
		});
		return worst;
	}

	function run() {
		const D = MyPDC.dungeon, data = D.data;
		if (!data || teamsCount === 2) return null;
		const ti = D.teamIndex();
		const team = formation?.teams?.[ti];
		if (!team || !team[0].some(m => m && m.id > 0) || !ready()) return null;
		const acts = activations(team);
		const sb = teamSB(team);
		const lastUse = new Map(); // act → 回合
		const floors = data.floors || [];
		let fIdx = 0;
		const rows = [];
		const counts = { ok: 0, warn: 0, bad: 0, info: 0 };
		floors.forEach(fl => {
			const isRandom = /乱入/.test(fl.name || '');
			if (!isRandom) fIdx++;
			const T = Math.max(0, (fIdx - 1) * st.tpf);
			const stage = D.floorStage(fl);
			const attrs = floorAttrs(fl);
			const hpScale = (fl.mech || []).some(m => m.k === 'hp' && /减半/.test((m.t || '') + (m.w || ''))) ? 0.5 : 1;
			let at = T; // 开技的回合（“须已生效”的盾要在上一层就开）
			const charged = a => (lastUse.has(a) ? at - lastUse.get(a) : at + sb) >= a.cd;
			const left = a => a.cd - (lastUse.has(a) ? at - lastUse.get(a) : at + sb);
			const use = a => lastUse.set(a, at);
			const pick = cands => cands.sort((x, y) => x.cd - y.cd)[0];
			// 只用来回答“能不能做到”的需求放后面，先满足要真正开技的
			(fl.mech || []).forEach(m => needsOf(m).forEach(n => {
				const row = { floor: fl.name, mech: m, need: n, status: 'info', text: '', who: '' };
				at = n.early ? Math.max(0, T - st.tpf) : T;
				const capable = f => acts.filter(f);
				const choose = (f, label) => {
					const cs = capable(f);
					if (!cs.length) { row.status = 'bad'; row.text = `队伍里没有${label}`; return null; }
					const rd = cs.filter(charged);
					if (!rd.length) {
						const best = cs.slice().sort((x, y) => left(x) - left(y))[0];
						row.status = 'warn'; row.text = `${label}还没溜好（差 ${left(best)} 回合）`; row.who = best.name;
						return null;
					}
					const a = pick(rd); use(a);
					row.status = 'ok'; row.who = a.name + ` · CD${a.cd}`;
					return a;
				};
				switch (n.type) {
					case 'awoken': {
						const label = n.turns ? `解觉醒 ${n.turns} 回合以上` : '解觉醒';
						if (choose(a => a.awoken >= Math.max(1, n.turns), label)) row.text = label;
						else if (row.status === 'bad') {
							const mx = Math.max(0, ...acts.map(a => a.awoken));
							if (mx > 0) row.text = `${label}（队里最多 ${mx >= FULL ? '全解' : mx + ' 回合'}）`;
						}
						break;
					}
					case 'bind': {
						const label = n.turns ? `解禁消 ${n.turns} 回合以上` : '解禁消';
						if (choose(a => a.bind >= Math.max(1, n.turns), label)) row.text = label;
						else if (row.status === 'bad') {
							const mx = Math.max(0, ...acts.map(a => a.bind));
							if (mx > 0) row.text = `${label}（队里最多 ${mx >= FULL ? '全解' : mx + ' 回合'}）`;
						}
						break;
					}
					case 'void': {
						const rd = acts.filter(a => a.breaks > 0 && charged(a)).sort((x, y) => y.breaks - x.breaks);
						let got = 0;
						const used = [];
						for (const a of rd) { if (got >= n.faces) break; got += a.breaks; used.push(a); use(a); }
						const rest = Math.max(0, n.faces - got);
						row.who = used.map(a => `${a.name}（${a.breaks} 面）`).join('、');
						const hp = n.hp ? ` × ${n.hp} 亿` : '';
						if (!rest) { row.status = 'ok'; row.text = `破白盾 ${n.faces} 面`; }
						else {
							row.status = 'warn';
							const notReady = acts.filter(a => a.breaks > 0 && !used.includes(a)).length;
							row.text = `白盾 ${n.faces} 面：技能破 ${got} 面，其余 ${rest} 面${hp}要靠输出打穿` + (notReady ? `（另有 ${notReady} 个破盾技能没溜好）` : '');
						}
						break;
					}
					case 'board': {
						const full = acts.filter(a => a.board >= 2);
						if (choose(a => a.board >= 2, '改版（洗版 / 刷版）')) row.text = '改版';
						else if (!full.length && acts.some(a => a.board >= 1)) { row.status = 'warn'; row.text = '没有洗版/刷版，只有转珠/产珠'; row.who = acts.filter(a => a.board >= 1).map(a => a.short).join('、'); }
						break;
					}
					case 'shield': {
						if (!n.dmg) {
							const s = acts.filter(a => a.shield);
							row.status = s.length ? 'ok' : 'warn';
							row.text = s.length ? '有减伤盾' : '队伍里没有减伤盾';
							row.who = s.map(a => `${a.short} ${Math.round(a.shield.rate * 100)}%`).join('、');
							break;
						}
						const dText = n.dmg.type === 'gravity' ? `当前 HP 的 ${n.dmg.damage}%` : fmt(n.dmg.damage);
						const r0 = survive(D, stage, attrs, n.dmg, null, hpScale);
						if (!r0) { row.text = dText; break; }
						if (r0.survived) { row.status = 'ok'; row.text = `${dText}：不开盾也扛得住（剩 ${fmt(r0.remain)}）`; break; }
						const cs = acts.filter(a => a.shield).map(a => ({ a, r: survive(D, stage, attrs, n.dmg, a.shield, hpScale) })).filter(x => x.r?.survived);
						if (!cs.length) {
							const any = acts.some(a => a.shield);
							row.status = 'bad'; row.text = `${dText}：${any ? '开队里最强的盾也扛不住' : '不开盾扛不住，队伍里没有减伤盾'}`;
							break;
						}
						const rd = cs.filter(x => charged(x.a));
						if (!rd.length) {
							const best = cs.slice().sort((x, y) => left(x.a) - left(y.a))[0];
							row.status = 'warn'; row.text = `${dText}：要开盾，但盾还没溜好（差 ${left(best.a)} 回合）`; row.who = best.a.name;
							break;
						}
						const x = rd.sort((p, q) => p.a.cd - q.a.cd)[0];
						use(x.a);
						row.status = 'ok'; row.text = `${dText}：开 ${Math.round(x.a.shield.rate * 100)}% 盾后扛得住（剩 ${fmt(x.r.remain)}）`;
						row.who = x.a.name + ` · CD${x.a.cd}` + (x.a.shield.turns ? ` · ${x.a.shield.turns} 回合` : '');
						break;
					}
					case 'survive': {
						const dText = n.dmg.type === 'gravity' ? `当前 HP 的 ${n.dmg.damage}%` : fmt(n.dmg.damage);
						const r0 = survive(D, stage, attrs, n.dmg, null, hpScale);
						if (!r0) { row.text = dText; break; }
						row.status = r0.survived ? 'ok' : (n.wave ? 'bad' : 'warn');
						row.text = `${dText}（${n.wave ? '虚无波动后，盾已清除' : '不开盾'}）：` + (r0.survived ? `扛得住（剩 ${fmt(r0.remain)}）` : `扛不住（差 ${fmt(r0.taken - r0.start + 1)}）`);
						break;
					}
					case 'hp': {
						const h = acts.filter(a => a.hpUp > 1);
						row.text = hpScale < 1 ? '最大 HP 减半（这一层的生存检查已按半血计算）' : '最大 HP 降低';
						row.who = h.map(a => `${a.short} HP×${+a.hpUp.toFixed(2)}`).join('、');
						break;
					}
					case 'rebuff':
						row.text = '虚无波动会清掉盾和 buff，之后要能再开';
						row.who = acts.filter(a => a.shield).map(a => a.short).join('、');
						break;
					default:
						row.text = m.t;
				}
				counts[row.status]++;
				rows.push(row);
			}));
		});
		// 伤害资料：每层敌人的技能，不开盾扛不住的列出来（行动轴没写到的也能发现）
		const dmgRows = [];
		floors.forEach(fl => (fl.enemies || []).forEach(en => (en.skills || []).forEach(sk => {
			if (!(sk.damage > 0)) return;
			const info = D.teamInfo(D.floorStage(fl));
			if (!info) return;
			const attr = sk.attr >= 0 ? sk.attr : (en.attr ?? 0);
			const hpMul = info.use?.hpMul || 1;
			const base = Object.assign({}, info, { maxHp: Math.round(info.maxHp / hpMul), use: { shield: null, hpMul: 1 } });
			const r = D.hit(base, sk, attr, 0);
			if (r.survived) return;
			const fix = acts.filter(a => a.shield).map(a => D.hit(Object.assign({}, base, { use: { shield: a.shield, hpMul: 1 } }), sk, attr, 0)).find(x => x.survived);
			dmgRows.push({ floor: fl.name, enemy: en.name || cardName(en.cardId), skill: sk, attr, r, fixed: !!fix });
		})));
		return { rows, counts, sb, acts, dmgRows };
	}

	// ---------- 界面 ----------
	const ICON = { ok: '✅', warn: '⚠️', bad: '❌', info: 'ℹ️' };
	function box() {
		const b = el('details', { class: 'mypdc-box mypdc-chk' });
		b.open = !!st.open;
		b.addEventListener('toggle', () => { st.open = b.open; saveSt(); });
		const data = MyPDC.dungeon.data;
		const hasMech = (data?.floors || []).some(f => (f.mech || []).length);
		let res = null;
		try { res = hasMech ? run() : null; } catch (e) { console.error(e); }
		const sum = res ? ` ✅${res.counts.ok} ⚠️${res.counts.warn} ❌${res.counts.bad}` : '';
		b.append(el('summary', null, '🧩 关卡检查', el('span', { class: 'mypdc-dmg-hint' }, hasMech ? sum : '（这个关卡还没有行动轴）')));
		if (!hasMech) return b;
		if (!res) { b.append(el('p', null, teamsCount === 2 ? '协力（2 人）模式暂不支持关卡检查。' : '请先在页面上编好队伍（技能资料读取中时请稍等）。')); return b; }
		const set = (k, v) => { st[k] = v; saveSt(); MyPDC.dungeon.render(); };
		b.append(el('div', { class: 'mypdc-row mypdc-chk-opts' },
			el('label', { title: '估算技能溜好的速度：每过一层算几回合（打得快就是 1）' }, '每层 ',
				el('select', { onchange: e => set('tpf', +e.target.value) }, [1, 1.5, 2, 3].map(v => el('option', { value: v, selected: st.tpf === v }, String(v)))), ' 回合'),
			el('span', null, `开局溜 ${res.sb} 回合（SB 觉醒）`),
			el('label', null, el('input', { type: 'checkbox', checked: st.all, onchange: e => set('all', e.target.checked) }), ' 显示全部（含 ✅）')));
		// 队伍技能一览
		b.append(el('details', { class: 'mypdc-chk-acts' }, el('summary', null, '队伍技能（本体 + 辅助一起发动，CD 相加）'),
			el('div', null, res.acts.map(a => el('div', { class: 'mypdc-chk-act' }, el('b', null, a.name), ` CD${a.cd}：`,
				[a.awoken ? `解觉醒${a.awoken >= FULL ? '全' : a.awoken}` : '', a.bind ? `解禁消${a.bind >= FULL ? '全' : a.bind}` : '', a.breaks ? `破白盾${a.breaks}面` : '',
					a.board >= 2 ? '改版' : a.board ? '转珠/产珠' : '', a.shield ? `减伤${Math.round(a.shield.rate * 100)}%×${a.shield.turns}` : '', a.hpUp > 1 ? `HP×${+a.hpUp.toFixed(2)}` : '',
					a.boost ? `溜${a.boost}` : ''].filter(Boolean).join(' · ') || '—')))));
		const rows = st.all ? res.rows : res.rows.filter(r => r.status !== 'ok');
		const list = el('div', { class: 'mypdc-chk-list' });
		let lastFloor = null;
		rows.forEach(r => {
			const k = MyPDC.dungeon.MECH?.[r.mech.k];
			list.append(el('div', { class: `mypdc-chk-row mypdc-chk-${r.status}` },
				el('span', { class: 'mypdc-chk-floor' }, r.floor !== lastFloor ? r.floor : ''),
				el('span', { class: 'mypdc-chk-icon' }, ICON[r.status]),
				el('div', { class: 'mypdc-chk-body' },
					el('div', null, k ? el('span', { class: `mypdc-dg-mk mypdc-dg-mk-${k[3]}` }, k[1]) : null, ' ', r.text || r.mech.t),
					r.who ? el('div', { class: 'mypdc-chk-who' }, r.who) : null)));
			lastFloor = r.floor;
		});
		if (!rows.length) list.append(el('p', null, '行动轴要求的都满足了。'));
		b.append(list);
		if (res.dmgRows.length) {
			const bad = res.dmgRows.filter(d => !d.fixed).length;
			const det = el('details', { class: 'mypdc-chk-dmg' }, el('summary', { class: 'mypdc-chk-sub' },
				`伤害资料里不开盾扛不住的技能 ${res.dmgRows.length} 个` + (bad ? `（${bad} 个开盾也扛不住）` : '')));
			det.open = res.dmgRows.length <= 5;
			b.append(det);
			det.append(el('div', { class: 'mypdc-chk-list' }, res.dmgRows.sort((x, y) => x.fixed - y.fixed).map(d => el('div', { class: `mypdc-chk-row mypdc-chk-${d.fixed ? 'warn' : 'bad'}` },
				el('span', { class: 'mypdc-chk-floor' }, d.floor), el('span', { class: 'mypdc-chk-icon' }, d.fixed ? '⚠️' : '❌'),
				el('div', { class: 'mypdc-chk-body' }, `${d.enemy}「${d.skill.name || '技能'}」${d.skill.pre ? '（先制）' : ''} ${d.skill.type === 'gravity' ? d.skill.damage + '%' : fmt(d.skill.damage)}`,
					el('div', { class: 'mypdc-chk-who' }, d.fixed ? '开盾后扛得住，注意提前开好' : '开队里的盾也扛不住'))))));
		}
		b.append(el('div', { class: 'mypdc-dmg-tip' }, '按“每层回合数”粗估技能溜好的时机，没算溜技能和中途换队长；破白盾以外的输出要求（超重力、斩杀线）请用下面的伤害模拟确认。'));
		return b;
	}

	MyPDC.check = { box, run, needsOf, activations, capsOfCard, cdOf };
})();
