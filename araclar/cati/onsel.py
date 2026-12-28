import sys,json,pickle,math,numpy as np
sys.path.insert(0,'/home/user/nigdemap/araclar')
import yukseklik as y
from shapely import transform
from shapely.geometry import shape,Polygon
import golgefit as g
mer=lambda a:np.column_stack(y.merkator(a[:,0],a[:,1]))
B=np.array([transform(shape(f['geometry']),mer).buffer(0) for f in g.F],dtype=object)
ol=json.load(open('../yuk/gba/lod1.json'));S,h=[],[]
for l in open('../yuk/gba/nigde.txt'):
    k=json.loads(l.strip().rstrip(','));p=k['properties'];o=ol.get(p['source']+p['id']+p['region'])
    if o and o['height'] is not None:S.append(shape(k['geometry']).buffer(0));h.append(o['height'])
del ol
a=y.esle(B,S,np.array(h))
def duz(x):
    if isinstance(x,list) and x and isinstance(x[0],dict):yield x
    elif isinstance(x,list):
        for q in x:yield from duz(q)
S2,h2=[],[]
for r in duz(json.load(open('../yuk/glo/nigde.json'))):
    try:q=np.array(r[1],float)
    except Exception:continue
    if q.ndim==2 and len(q)>3:S2.append(transform(Polygon(q),mer).buffer(0));h2.append(float(r[0]['Height']))
b=y.esle(B,S2,np.array(h2))
O=[]
for f,x,z in zip(g.F,a,b):
    p=f['properties'];A=p['a']
    if x>=y.ENAZ_OLCU:
        t=np.interp(x,*zip(*y.AYAR));t=(t+np.clip(z,t*.7,t*1.6))/2 if x>13 and z==z else t;s=.38
    elif z==z:t,s=z*1.1,.45
    else:t,s=(3.2 if A<70 else 7),.7
    O.append((max(1,t/3.2),s))
print(len(O),'gba',np.isfinite(a).sum(),'glo',np.isfinite(b).sum(),len(h2));pickle.dump(O,open('../oz/onsel.pkl','wb'));pickle.dump((a,b),open('../oz/ham.pkl','wb'))
k=[i for i,f in enumerate(g.F) if f['properties'].get('k')==1 and not f['properties'].get('m')]
print([(round(g.H[i]/3.2),round(O[i][0],1)) for i in k if g.H[i]>9])
