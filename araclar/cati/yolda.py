import sys,json,gzip,collections,pickle
sys.path.insert(0,'/home/user/nigdemap/araclar')
import numpy as np,veri_indir as v,sehir_detay as m
from shapely.geometry import shape
from shapely import STRtree
W='/tmp/claude-0/s/216389831217/scratchpad/w/'
b=[m.yerel(shape(f['geometry'])) for f in json.load(open(W+'once-binalar.geojson'))['features']]
n=[]
for s in gzip.open(sys.argv[1],'rt'):
    g=json.loads(s)['geometry'];x,y=g['coordinates'][0][0]
    if v.BATI<x<v.DOGU and v.GUNEY<y<v.KUZEY:n.append(m.yerel(shape(g)))
kes=set(STRtree(b).query(n,predicate='intersects')[0]);ek=[g for i,g in enumerate(n) if i not in kes]
Y=[(s['tur'],s['ds'],m.yerel(shape(json.loads(s['geo'])))) for s in v.sorgu('2026-12-16.0','transportation','segment','class as tur, subtype, sources[1].dataset as ds') if s['subtype']=='road']
pickle.dump((b,n,ek,Y),open(W+'yolda.pkl','wb'))
T=STRtree([g for *_,g in Y]);sinif=collections.Counter();yer=[];kare=[]
for g in ek:
    r=T.query(g,predicate='intersects')
    if not len(r):sinif['yola değmiyor']+=1;continue
    j=max(r,key=lambda k:Y[k][2].intersection(g).length)
    L=sum(Y[k][2].intersection(g).length for k in r)
    q=g.minimum_rotated_rectangle;k=sorted(np.hypot(*np.diff(np.array(q.exterior.coords),axis=0).T))[::2]
    # yol çizgisinin binayı böldüğü küçük parçanın oranı
    p=g.difference(Y[j][2].buffer(.05));a=[x.area for x in getattr(p,'geoms',[p])];oran=1-max(a)/g.area
    yer.append(oran);kare.append(g.area/q.area);sinif[Y[j][0]]+=1
    sinif['kaynak '+Y[j][1]]+=1
yer=np.array(yer);print(sinif.most_common(16));print('küçük parça oranı yüzdelik',np.percentile(yer,[10,25,50,75,90]).round(2),'; dikdörtgenlik ort',np.mean(kare).round(2),'mevcut',np.mean([g.area/g.minimum_rotated_rectangle.area for g in b[::10]]).round(2))
# mevcutlarda yola değen var mı?
t=T.query(b,predicate='intersects')[0];print('bizdekilerden yola değen',len(set(t)),'/',len(b))
