import re,sys,math,io,json,urllib.request,numpy as np,os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
K=re.search(r"['\"]([A-Za-z0-9]{12,})['\"]",open('/home/user/nigdemap/docs/ayar.js').read())[1]
D='/tmp/claude-0/s/216389831217/scratchpad/mt/'
def al(u):
    for i in 0,1:
        try:return urllib.request.urlopen(urllib.request.Request(u+'?key='+K,headers={'User-Agent':'nigde-harita'}),timeout=25).read()
        except Exception as e:h=re.sub(K,'***',str(e))
    return h
def bilgi():return json.loads(al('https://api.maptiler.com/tiles/satellite-v2/tiles.json'))
def xy(lon,lat,z):n=2**z;return (lon+180)/360*n,(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
def ll(x,y,z):n=2**z;return x/n*360-180,math.degrees(math.atan(math.sinh(math.pi*(1-2*y/n))))
def mozaik(b,g,d,k,z,ad):
    x0,y0=map(int,xy(b,k,z));x1,y1=map(int,xy(d,g,z));L=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]
    def t(p):
        yol=D+f'{z}_{p[0]}_{p[1]}.jpg'
        if not os.path.exists(yol):
            v=al(f'https://api.maptiler.com/tiles/satellite-v2/{z}/{p[0]}/{p[1]}.jpg')
            if isinstance(v,str):return p,v
            open(yol,'wb').write(v)
        return p,Image.open(yol).convert('RGB')
    with ThreadPoolExecutor(8) as h:r=dict(h.map(t,L))
    bad=[v for v in r.values() if isinstance(v,str)];S=next(v for v in r.values() if not isinstance(v,str)).width if len(bad)<len(r) else 0
    print(ad,'karo',len(L),'hata',len(bad),bad[:1],'boy',S)
    o=Image.new('RGB',((x1-x0+1)*S,(y1-y0+1)*S))
    for (x,y),v in r.items():
        if not isinstance(v,str):o.paste(v,((x-x0)*S,(y-y0)*S))
    return o,(lambda lon,lat:tuple((q-w)*S for q,w in zip(xy(lon,lat,z),(x0,y0)))),(lambda px,py:ll(x0+px/S,y0+py/S,z))
if __name__=='__main__':
    t=bilgi();print({k:t.get(k) for k in('minzoom','maxzoom','tileSize','scale')})
    for z in(18,19,20):
        im,f,_=mozaik(34.6745,37.9690,34.6750,37.9693,z,f'z{z}')
        p=f(34.67475,37.96915);r=2**(z-18)*150;im.crop((p[0]-r,p[1]-r,p[0]+r,p[1]+r)).resize((500,500)).save(D+f'd{z}.png')
    o=Image.new('RGB',(1520,500));[o.paste(Image.open(D+f'd{z}.png'),(i*510,0)) for i,z in enumerate((18,19,20))];o.save(D+'deneme.png')
