#!/usr/bin/env python3
"""把参考队伍原稿合并成网站用的 src/mypdc-refteams.json。

原稿（refteams/ 目录）：
  <关卡>-ids.txt  每张截图一行：截图编号 A 辅助×6 | M 队员×6（从 PDC 截图上读出的卡片编号，0 = 空）
  <关卡>-src.tsv  每张截图的出处：截图编号、文章编号、作者、@账号、日期、标题
只记录事实（宠物编号、出处），不复制原文的说明文字和截图。
完全相同的队伍只保留第一队。用法：python3 tools/refteams2json.py
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
REF = os.path.join(HERE, '..', 'refteams')
OUT = os.path.join(HERE, '..', 'src', 'mypdc-refteams.json')
SETS = [  # 原稿前缀、关卡名（要和关卡库里的名字一致）、出处网站
	('tenkyu', '天空の僭域・天穹の神王', 'https://pazudora-hensei.com/blog-entry-{}.html'),
]

out = {'note': '从攻略网站整理的通关队伍截图读出的卡片编号，个别号码可能读错。只供参考，详细打法请看原文。', 'dungeons': {}}
for prefix, dungeon, url in SETS:
	src = {}
	for line in open(os.path.join(REF, prefix + '-src.tsv'), encoding='utf-8'):
		if line.startswith('#') or not line.strip():
			continue
		img, post, name, handle, date, title = (line.rstrip('\n').split('\t') + [''])[:6]
		src[img] = {'url': url.format(post), 'by': name, 'handle': handle, 'date': date, 'title': title}
	teams, seen = [], set()
	for line in open(os.path.join(REF, prefix + '-ids.txt'), encoding='utf-8'):
		m = re.match(r'^(\S+) A ([\d ]+)\| M ([\d ]+)$', line.strip())
		if not m:
			raise SystemExit(f'格式不对：{line}')
		img = m.group(1)
		a = [int(x) for x in m.group(2).split()]
		mm = [int(x) for x in m.group(3).split()]
		if len(a) != 6 or len(mm) != 6:
			raise SystemExit(f'不是 6 只：{line}')
		key = tuple(a + mm)
		if key in seen:
			continue
		seen.add(key)
		s = src.get(img) or src.get(img.split('-')[0])
		if not s:
			raise SystemExit(f'没有出处：{img}')
		teams.append(dict({'id': f'{prefix}-{img}', 'members': mm, 'assists': a}, **s))
	out['dungeons'][dungeon] = teams
	print(dungeon, len(teams), '队')
with open(OUT, 'w', encoding='utf-8') as fp:
	json.dump(out, fp, ensure_ascii=False, separators=(',', ':'))
	fp.write('\n')
