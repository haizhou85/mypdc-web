#!/usr/bin/env python3
"""把 dungeons/guide-v4.txt（常驻高难行动轴）合并进 dungeons/*.json。

- 已有的关卡：只更新各层的 mech（行动轴），敌人和伤害资料不动；有变化时 data.rev + 1
- 没有的关卡：按层数建空关卡（每层还没有敌人，伤害资料之后再录入）
用法：python3 tools/guide2json.py
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DG = os.path.join(HERE, '..', 'dungeons')
KIND = {'觉': 'awoken', '禁': 'bind', '盾': 'shield', '白': 'void', '盘': 'board', 'HP': 'hp', '波': 'wave', '险': 'danger'}


def parse(path):
    out, cur = [], None
    for n, line in enumerate(open(path, encoding='utf-8'), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('@'):
            name, count, area, note = (line[1:].split('|') + [''])[:4]
            cur = {'name': name.strip(), 'count': int(count), 'area': area.strip(), 'note': note.strip(), 'mech': []}
            out.append(cur)
            continue
        m = re.match(r'^B(\d+|乱入)\s+(\S+)\s+(.+?)\s*\|\s*(.*)$', line)
        if not m or m.group(2) not in KIND or cur is None:
            sys.exit(f'第 {n} 行格式不对：{line}')
        b, k, t, w = m.groups()
        cur['mech'].append((b, {'k': KIND[k], 't': t.strip(), 'w': w.strip()}))
    return out


def floor_name(b, count):
    if b == '乱入':
        return '乱入'
    b = int(b)
    return 'BOSS' if b == count else f'{b}F'


def main():
    files = {}
    for f in os.listdir(DG):
        if f.endswith('.json'):
            d = json.load(open(os.path.join(DG, f), encoding='utf-8'))
            files[d['name']] = (f, d)
    for g in parse(os.path.join(DG, 'guide-v4.txt')):
        fname, d = files.get(g['name'], (g['name'].replace('・', '-') + '.json', None))
        new = d is None
        if new:
            floors = [{'name': floor_name(str(i), g['count']), 'enemies': []} for i in range(1, g['count'] + 1)]
            floors[-1]['stage'] = g['count']
            d = {'name': g['name'], 'server': 'ja', 'data': {'rev': 1, 'area': g['area'], 'note': g['note'], 'floors': floors}}
        data = d['data']
        before = json.dumps(data, ensure_ascii=False, sort_keys=True)
        data['area'] = g['area']
        if g['note'] and not new and g['note'] not in (data.get('note') or ''):
            data['note'] = ((data.get('note') or '') + ' ' + g['note']).strip()
        floors = data['floors']
        for fl in floors:
            fl['mech'] = []
        for b, mech in g['mech']:
            name = floor_name(b, g['count'])
            fl = next((x for x in floors if x.get('name') == name), None)
            if fl is None:  # 例如乱入层：放在最前面
                fl = {'name': name, 'enemies': [], 'mech': []}
                if name == '乱入':
                    fl['stage'] = 1
                    floors.insert(0, fl)
                else:
                    floors.append(fl)
            fl['mech'].append(mech)
        for fl in floors:
            if not fl['mech']:
                del fl['mech']
        if not new and json.dumps(data, ensure_ascii=False, sort_keys=True) != before:
            data['rev'] = int(data.get('rev') or 0) + 1
        with open(os.path.join(DG, fname), 'w', encoding='utf-8') as fp:
            json.dump(d, fp, ensure_ascii=False, indent=1)
            fp.write('\n')
        print(('新建' if new else '更新'), fname, f"rev {data['rev']}", f"{len(g['mech'])} 条")


main()
