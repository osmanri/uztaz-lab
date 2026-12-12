import json, re, html, sys
D = 'C:/Users/Admin/AppData/Local/Temp/claude/s/100947364138/scratchpad/'
it = json.load(open(D + 'extract.json', encoding='utf-8'))
js = json.load(open(D + 'js_strings.json', encoding='utf-8'))
CYR = re.compile('[А-Яа-яЁё]')
norm = lambda s: re.sub(r'\s+', ' ', s).strip()
seen = {}
order = []
def add(s, page):
    s = norm(s)
    if not s or not CYR.search(s) or s in seen: return
    seen[s] = page; order.append((page, s))
for p, k, key in it:
    if k == 'u':
        for piece in re.split(r'<[^>]+>', key):
            add(html.unescape(piece), p)
        # attributes inside the unit (alt, title, data-words...)
        for a in re.findall(r'(?:alt|title|aria-label|placeholder)="([^"]*)"', key):
            add(html.unescape(a), p)
    else:
        add(key, p)
for f, v in js:
    if '<' in v:
        for piece in re.split(r'<[^>]+>|\$\{[^}]*\}', v): add(html.unescape(piece), 'js:' + f)
    else:
        add(v.replace('\\n', ' '), 'js:' + f)
with open(D + 'frags.txt', 'w', encoding='utf-8') as f:
    for i, (p, s) in enumerate(order):
        f.write(f'{i}\t{s}\n')
json.dump(order, open(D + 'frags.json', 'w', encoding='utf-8'), ensure_ascii=False)
print(len(order), sum(len(s) for p, s in order))
import collections
c = collections.Counter(p for p, s in order); print(c)
