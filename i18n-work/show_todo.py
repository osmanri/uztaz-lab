import json,sys,re
units=json.load(open('apps_units.json',encoding='utf-8'))
js=open('../assets/js/kk-app.js',encoding='utf-8').read()
d=json.loads(js[len('window.UL_KK='):js.index(';'+chr(10)+'UL_I18N')])['u']
kz=re.compile('[әғқңөұүһӘҒҚҢӨҰҮҺІ]')
for a in sys.argv[1:]:
    print('##',a)
    for i,(t,s) in enumerate(units):
        if t==a and s not in d and not kz.search(s): print(f"{i}\t{s}")
