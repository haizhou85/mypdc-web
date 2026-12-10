'use strict';
// 我的 PDC：队伍图片。直接把页面上已经显示的贴图画到 canvas 上（不经过 html2canvas），
// 只画徽章、标题、辅助（武器）、潜觉、队员和编号，不画各种统计。
// 贴图位置用 getComputedStyle 读取（浏览器已经把上游 CSS 里的 calc()/var() 算成像素），
// 所以图标不会错位；图片都已在页面上载入过，生成通常在几十毫秒内完成。
const MyPDCTeamImg = (function () {
	const COL = 100, GAP = 4, PAD = 10;
	const LAT = 22, LAT_GAP = 3; // 潜觉格子：和网页一样 2 行 × 4 列（没开 8 格时 3 列），大潜觉占多格
	const LAT_H = LAT * 2 + LAT_GAP;
	const SPAN = { 1: [1, 1], 2: [1, 2], 4: [2, 2], 6: [3, 2] }; // 占几列 × 几行（同上游 CSS）
	const BG = '#ffffff';
	const SCALE = 1.5; // 输出 960 宽：手机上文字清晰，文件仍然很小

	// ---------- 图片缓存：已载入的图片可以同步绘制 ----------
	const cache = new Map(); // url -> { img, ok, promise }
	function want(url) {
		let e = cache.get(url);
		if (!e) {
			const img = new Image();
			e = { img, ok: false };
			e.promise = new Promise(res => {
				img.onload = () => { e.ok = true; res(); };
				img.onerror = () => res();
			});
			img.src = url;
			cache.set(url, e);
		}
		return e;
	}
	const urlOf = bg => (bg && bg.match(/url\("?([^")]+)"?\)/) || [])[1];

	// 读取一个元素（或伪元素）的背景贴图信息
	function sprite(node, pseudo) {
		if (!node) return null;
		const cs = getComputedStyle(node, pseudo);
		if (cs.display === 'none' || cs.visibility === 'hidden') return null;
		const url = urlOf(cs.backgroundImage);
		if (!url) return null;
		const px = v => (v && v.endsWith('px') ? parseFloat(v) : 0);
		const [bx, by] = cs.backgroundPosition.split(' ');
		const [sw, sh] = cs.backgroundSize.split(' ');
		return {
			url, x: -px(bx), y: -px(by),
			w: parseFloat(cs.width) || 0, h: parseFloat(cs.height) || 0,
			bgW: px(sw), bgH: px(sh || sw), // 0 = 原始尺寸
		};
	}
	// 把贴图画到 (dx,dy)，大小 dw×dh；未载入时返回 false
	function draw(g, sp, dx, dy, dw, dh) {
		if (!sp || !sp.w || !sp.h) return true;
		const e = want(sp.url);
		if (!e.ok) return false;
		const img = e.img;
		const kx = sp.bgW ? img.naturalWidth / sp.bgW : 1, ky = sp.bgH ? img.naturalHeight / sp.bgH : 1;
		g.drawImage(img, sp.x * kx, sp.y * ky, sp.w * kx, sp.h * ky, dx, dy, dw ?? sp.w, dh ?? sp.h);
		return true;
	}
	function firstColor(bg) {
		const m = bg && bg.match(/rgba?\([^)]+\)/);
		return m ? m[0] : '#888';
	}
	function roundRect(g, x, y, w, h, r) {
		g.beginPath();
		g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
		g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
	}
	function label(g, text, x, y, size, align = 'left', color = '#fff') {
		g.font = `bold ${size}px -apple-system, "PingFang SC", "Helvetica Neue", Arial, sans-serif`;
		g.textAlign = align; g.textBaseline = 'alphabetic';
		g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(0,0,0,0.9)';
		g.strokeText(text, x, y);
		g.fillStyle = color; g.fillText(text, x, y);
	}

	// ---------- 从页面读取一个队伍要画的内容 ----------
	function collect(bigbox, ti, title) {
		const team = formation.teams[ti];
		const memberEls = [...bigbox.querySelectorAll('.team-members > .member')];
		const assistEls = [...bigbox.querySelectorAll('.team-assist > .member')];
		const latentEls = [...bigbox.querySelectorAll('.team-latents > .latents')];
		const n = memberEls.length;
		const cardOf = (li, m) => {
			const a = li?.querySelector('.monster');
			if (!a || !m || !(m.id > 0)) return null;
			const sa = li.querySelector('.super-awoken:not(.display-none) .awoken-icon');
			const sum = (m.plus || []).reduce((s, v) => s + (Number(v) || 0), 0);
			return {
				id: m.id, plus: sum,
				art: sprite(a),
				frames: [...a.querySelectorAll('.attrs > .attr')].map(x => sprite(x)).filter(Boolean),
				sawoken: sa ? sprite(sa) : null,
			};
		};
		// 按页面上的顺序画（2 人协力第二队的队长在右边），数据按 data-index 取
		const idx = (li, i) => { const v = Number(li.dataset.index); return Number.isInteger(v) ? v : i; };
		const members = memberEls.map((li, i) => cardOf(li, team[0][idx(li, i)]));
		const assists = assistEls.map((li, i) => cardOf(li, team[1][idx(li, i)]));
		const latents = latentEls.map((li, i) => {
			i = idx(li, i);
			const ul = li.querySelector('.latent-ul');
			if (!(team[0][i]?.id > 0) || !ul || ul.classList.contains('display-none')) return []; // 没潜觉时上游只隐藏，不清掉上一队的图标
			const cols = ul.classList.contains('block-8') ? 4 : 3;
			// 按上游的 grid（grid-auto-flow: column dense）排位置
			const used = [];
			const free = (c, r, w, h) => { if (c + w > cols || r + h > 2) return false; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (used[(c + i) * 2 + r + j]) return false; return true; };
			const items = [];
			[...ul.querySelectorAll('.latent-icon[data-latent-icon]')].filter(x => getComputedStyle(x).display !== 'none').forEach(x => {
				const hole = Number(x.dataset.latentHole) || 1;
				const [w, h] = SPAN[hole] || SPAN[1];
				for (let c = 0; c < cols; c++) for (let r = 0; r < 2; r++) {
					if (!free(c, r, w, h)) continue;
					for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) used[(c + i) * 2 + r + j] = true;
					items.push({ c, r, w, h, cols, k: hole === 6 ? 1.5 : hole === 4 ? 1.2 : 1, icon: sprite(x, '::before'), color: firstColor(getComputedStyle(x).backgroundImage) });
					return;
				}
			});
			return items;
		});
		const badgeEl = bigbox.querySelector('.team-badge');
		const badge = badgeEl && Number(team[2]) > 1 ? [sprite(badgeEl), sprite(badgeEl, '::before')] : null;
		return { n, members, assists, latents, badge, title: (title || '').trim() };
	}

	function urlsOf(data) {
		const out = [];
		const add = sp => sp && out.push(sp.url);
		data.forEach(d => {
			[...d.members, ...d.assists].forEach(c => { if (c) { add(c.art); c.frames.forEach(add); add(c.sawoken); } });
			d.latents.flat().forEach(l => add(l.icon));
			d.badge?.forEach(add);
		});
		return [...new Set(out)];
	}

	// ---------- 排版 ----------
	const widthOf = d => PAD * 2 + d.n * COL + (d.n - 1) * GAP;
	function heightOf(d) {
		const hasAssist = d.assists.some(Boolean);
		const latRows = d.latents.some(l => l.length);
		let h = PAD;
		if (d.badge || d.title) h += 50;
		if (hasAssist) h += COL + 6;
		if (latRows) h += LAT_H + 5;
		h += COL + PAD;
		return h;
	}
	function drawCard(g, c, x, y, isMember) {
		if (!c) {
			g.fillStyle = '#eee';
			roundRect(g, x + 2, y + 2, COL - 4, COL - 4, 8); g.fill();
			return true;
		}
		let ok = draw(g, c.art, x, y, COL, COL);
		c.frames.forEach(f => { ok = draw(g, f, x, y, COL, COL) && ok; });
		if (c.sawoken) ok = draw(g, c.sawoken, x + COL - 30, y + 22, 26, 26) && ok;
		if (isMember && c.plus > 0) label(g, `+${c.plus}`, x + 4, y + 19, 17, 'left', '#ffeb3b');
		label(g, `#${c.id}`, x + COL / 2, y + COL - 6, 16, 'center');
		return ok;
	}
	// 画一个队伍；返回 false 表示有图片还没载入
	function paint(g, d, ox, oy, width) {
		let ok = true;
		let y = oy + PAD;
		const x0 = ox + Math.round((width - widthOf(d)) / 2) + PAD;
		const colX = i => x0 + i * (COL + GAP);
		if (d.badge || d.title) {
			let tx = x0;
			if (d.badge) {
				const bw = 61, bh = 46;
				d.badge.forEach(sp => { ok = draw(g, sp, tx, y, bw, bh) && ok; });
				tx += bw + 10;
			}
			if (d.title) {
				g.font = 'bold 24px -apple-system, "PingFang SC", "Helvetica Neue", Arial, sans-serif';
				g.fillStyle = '#333'; g.textAlign = 'left'; g.textBaseline = 'middle';
				let t = d.title;
				const maxW = ox + width - PAD - tx;
				while (t.length > 1 && g.measureText(t).width > maxW) t = t.slice(0, -1);
				if (t !== d.title) t = t.slice(0, -1) + '…';
				g.fillText(t, tx, y + 23);
			}
			y += 50;
		}
		if (d.assists.some(Boolean)) {
			d.assists.forEach((c, i) => { if (c) ok = drawCard(g, c, colX(i), y, false) && ok; });
			y += COL + 6;
		}
		if (d.latents.some(l => l.length)) {
			d.latents.forEach((list, i) => list.forEach(l => {
				const gridW = l.cols * LAT + (l.cols - 1) * LAT_GAP;
				const lx = colX(i) + Math.round((COL - gridW) / 2) + l.c * (LAT + LAT_GAP), ly = y + l.r * (LAT + LAT_GAP);
				const w = l.w * LAT + (l.w - 1) * LAT_GAP, h = l.h * LAT + (l.h - 1) * LAT_GAP;
				g.fillStyle = l.color; roundRect(g, lx, ly, w, h, 4); g.fill();
				const s = Math.round(LAT * l.k);
				ok = draw(g, l.icon, lx + (w - s) / 2, ly + (h - s) / 2, s, s) && ok;
			}));
			y += LAT_H + 5;
		}
		d.members.forEach((c, i) => { ok = drawCard(g, c, colX(i), y, true) && ok; });
		return ok;
	}

	// 把若干队伍竖着拼成一张图（同步；有图片没载入时返回 null）
	function compose(list) {
		const W = Math.max(...list.map(widthOf));
		const hs = list.map(heightOf);
		const c = document.createElement('canvas');
		c.width = W * SCALE; c.height = (hs.reduce((a, b) => a + b, 0) + (list.length - 1) * 2) * SCALE;
		const g = c.getContext('2d');
		g.fillStyle = BG; g.fillRect(0, 0, c.width, c.height);
		g.scale(SCALE, SCALE);
		g.imageSmoothingQuality = 'high';
		let y = 0, ok = true;
		list.forEach((d, i) => {
			if (i) { g.fillStyle = '#e6dccf'; g.fillRect(0, y, W, 2); y += 2; }
			ok = paint(g, d, 0, y, W) && ok;
			y += hs[i];
		});
		return ok ? c : null;
	}
	async function composeAsync(list) {
		await Promise.all(urlsOf(list).map(u => want(u).promise));
		return compose(list);
	}

	// 当前页面上的所有队伍
	function collectCurrent() {
		const boxes = [...document.querySelectorAll('.formation-box .team-bigbox')];
		return boxes.map((b, i) => collect(b, i, i === 0 ? formation.title : '')).filter(d => d.members.some(Boolean) || d.assists.some(Boolean));
	}
	function preload() {
		try { urlsOf(collectCurrent()).forEach(want); } catch (e) { /* 页面还没准备好 */ }
	}

	// ---------- 交付：手机直接弹出分享（可“存储图像”到相册），否则显示预览 ----------
	const MIME = 'image/jpeg', QUALITY = 0.9, EXT = 'jpg';
	function canvasToFile(c, name) { // 同步，保持点击的“用户操作”状态，分享菜单才能弹出
		const bin = atob(c.toDataURL(MIME, QUALITY).split(',')[1]);
		const u8 = new Uint8Array(bin.length);
		for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
		return new File([u8], `${name}.${EXT}`, { type: MIME });
	}
	const touch = () => matchMedia('(pointer: coarse)').matches;
	function canShare(file) {
		try { return touch() && !!navigator.canShare && navigator.canShare({ files: [file] }); } catch (e) { return false; }
	}
	function share(file) {
		return navigator.share({ files: [file] });
	}
	function showPreview(file) {
		document.querySelector('.mypdc-teamimg-overlay')?.remove();
		const url = URL.createObjectURL(file);
		const close = () => { box.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
		const kb = Math.max(1, Math.round(file.size / 1024));
		const bar = MyPDC.el('div', { class: 'mypdc-collage-bar' });
		if (canShare(file)) {
			bar.append(MyPDC.el('button', { type: 'button', class: 'mypdc-collage-save', onclick: () => share(file).catch(() => {}) }, '📥 存到相册 / 分享'));
		} else {
			bar.append(MyPDC.el('a', { href: url, download: file.name, class: 'mypdc-collage-save' }, '⬇ 下载'));
		}
		bar.append(
			MyPDC.el('a', { href: url, target: '_blank', rel: 'noopener', class: 'mypdc-teamimg-btn' }, '↗ 新标签页打开'),
			MyPDC.el('span', { class: 'mypdc-collage-tip' }, `${kb} KB · 也可以长按图片存到相册`),
			MyPDC.el('button', { type: 'button', onclick: close }, '关闭'));
		const box = MyPDC.el('div', { class: 'mypdc-collage-overlay mypdc-collage-result mypdc-teamimg-overlay' },
			bar, MyPDC.el('div', { class: 'mypdc-collage-scroll' }, MyPDC.el('img', { src: url, alt: file.name })));
		box.addEventListener('click', e => { if (e.target === box || e.target.classList.contains('mypdc-collage-scroll')) close(); });
		document.body.append(box);
	}
	// 在点击里调用：图片都已载入时同步完成并直接弹出分享菜单
	async function deliver(canvasOrPromise, name) {
		let c = canvasOrPromise, sync = true;
		if (!(c instanceof HTMLCanvasElement)) { sync = false; c = await c; }
		if (!c) throw new Error('图片载入失败');
		const file = canvasToFile(c, name);
		if (sync && canShare(file)) {
			try { await share(file); return; } catch (e) {
				if (e && e.name === 'AbortError') return; // 用户取消
			}
		}
		showPreview(file);
	}

	function safeName(s) {
		return (s || '').replace(/[\\/:*?"<>|\s]+/g, ' ').trim().slice(0, 40) || '队伍';
	}
	function exportCurrent() {
		const list = collectCurrent();
		if (!list.length) { window.alert('队伍是空的'); return; } // eslint-disable-line no-alert
		const name = safeName(formation.title || document.title);
		const c = compose(list);
		deliver(c || composeAsync(list), name).catch(e => window.alert('生成失败：' + e.message)); // eslint-disable-line no-alert
	}

	// 替换上游“绘制截图”按钮（编队区的截图）；其他地方的截图仍用原来的方式
	if (typeof captureScreenshot === 'function') {
		const original = captureScreenshot;
		captureScreenshot = function (target, filename, transparent) { // eslint-disable-line no-global-assign
			if (typeof formationBox !== 'undefined' && target === formationBox) { exportCurrent(); return; }
			return original.apply(this, arguments);
		};
	}
	let timer = 0;
	MyPDC.onTeamUpdate(() => { clearTimeout(timer); timer = setTimeout(preload, 300); });
	window.addEventListener('load', () => {
		setTimeout(preload, 1000);
		const btn = document.getElementById('draw-screenshot');
		if (btn) btn.title = '生成队伍图片（徽章、武器、潜觉、队员）';
	});

	return { collect, compose, composeAsync, deliver, showPreview, canvasToFile, safeName };
})();
