# Converte as fotos do zip (pastas por secção) para public/img e associa-as a cada prato em config/menu.json.
# Uso: python3 demo/importar_fotos.py (ajustar SRC para a pasta das fotos)
import json, os, unicodedata, re, sys
from PIL import Image
SRC='/tmp/fotos/Fotografias_menu'; DST='/home/user/primesushi/public/img'
os.makedirs(DST, exist_ok=True)
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+',' ',s).strip()
files={}
for d,_,fs in os.walk(SRC):
    for f in fs:
        if f.endswith('.jpg'):
            files[norm(os.path.relpath(os.path.join(d,f),SRC)[:-4])]=os.path.join(d,f)
def conv(src, name):
    im=Image.open(src).convert('RGB'); im.thumbnail((600,600))
    # recorte quadrado central
    w,h=im.size; m=min(w,h); im=im.crop(((w-m)//2,(h-m)//2,(w-m)//2+m,(h-m)//2+m))
    im.save(os.path.join(DST,name+'.jpg'),quality=78,optimize=True,progressive=True)
    return 'img/'+name+'.jpg'
menu=json.load(open('/home/user/primesushi/config/menu.json'))
# chave de procura (pasta + nome) por prato
def chave(cat, p):
    n=re.sub(r'\s*\(.*?\)','',p['nome']).strip()
    c=cat['id']
    if c in('entradas-quentes','entradas-frias'): return 'entradas '+n.replace('90 g','90gr')
    if c in('sashimi','niguiri','yakisoba','ramen','katsu-sando'):
        pre={'sashimi':'Sashimi','niguiri':'Niguiri','yakisoba':'Yakisoba','ramen':'Ramen','katsu-sando':'Katsu sando'}[c]
        return f"{c.replace('-',' ')} {pre} {n[len(pre):].strip()}"
    if c=='padthai': return 'pad thai pad thai '+n[len('Padthai'):].strip()
    if c=='bento-criancas':
        return {'Bentō karaage':'bento bento karaage','Bentō carne de vaca':'bento bento carne de vaca grelhada','Bentō tepam':'bento bento tepam salmao grelhado'}[n]
    if c=='combinados': return 'combinados '+n
    if c=='sobremesas':
        if n=='Petit gâteau chocolate': n='Petit gâteaux chocolate'
        return 'sobremesas '+n
    return c+' '+n
usados=set(); falta=[]
for cat in menu['categorias']:
    for p in cat['pratos']:
        p.pop('imagem',None); p.pop('imagensOpcoes',None)
        if p['id'] in('sob-bola-de-gelado','sob-mochi'):
            pasta='Bola de gelado' if 'gelado' in p['id'] else 'Mochi'
            io={}
            for v in p['opcoes']['valores']:
                k=norm(f'{pasta}/{pasta} - {v}')
                if k in files: io[v]=conv(files[k], p['id']+'-'+norm(v).replace(' ','-')); usados.add(k)
                else: falta.append(p['nome']+' '+v)
            p['imagensOpcoes']=io; p['imagem']=next(iter(io.values()))
            continue
        k=norm(chave(cat,p))
        if k in files: p['imagem']=conv(files[k],p['id']); usados.add(k)
        else: falta.append(p['nome']+' -> '+k)
json.dump(menu,open('/home/user/primesushi/config/menu.json','w'),ensure_ascii=False,indent=2)
print('em falta:',falta); print('não usados:',[k for k in files if k not in usados])
