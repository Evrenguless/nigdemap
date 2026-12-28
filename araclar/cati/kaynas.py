"""Fotoğraftan çıkan çatılar + eski kayıtlar -> yeni bina listesi (yeni.geojson)"""
from birles import *
def hucre(p,b=400):return (int(p.x//b),int(p.y//b))
def kaymalar(E,K,N,T):
    """eski çizimlerin yerel kayması (kaynağa göre ayrı): çiftlerin en kalabalık olduğu fark"""
    F=collections.defaultdict(list)
    for i,g in enumerate(E):
        c=g.centroid
        for j in T.query(c.buffer(16)):
            n=N[j]['g']
            if .5<n.area/g.area<2:
                d=n.centroid
                if math.hypot(d.x-c.x,d.y-c.y)<15:F[(K[i],*hucre(c))].append((d.x-c.x,d.y-c.y))
    def tepe(D):
        D=np.array(D);s=(np.hypot(*(D[:,None]-D[None]).transpose(2,0,1))<2.2).sum(1);i=s.argmax();y=np.hypot(*(D-D[i]).T)<2.5;return np.median(D[y],0),int(y.sum())
    G={k:tepe(sum((v for a,v in F.items() if a[0]==k),[])[:6000]) for k in set(K)};S={}
    for (k,x,y) in {(K[i],*hucre(g.centroid)) for i,g in enumerate(E)}:
        for r in 0,1,2,4:
            D=sum((F.get((k,x+a,y+b),[]) for a in range(-r,r+1) for b in range(-r,r+1)),[])
            if len(D)>=12:
                t,n=tepe(D[:3000])
                if n>=6:S[(k,x,y)]=t;break
        else:S[(k,x,y)]=G[k][0]
    return S,G
def olas(iz,g):
    """çatının altındaki ortalama bina olasılığı; pencere yoksa None"""
    c=g.representative_point();lo,la=derece((c.x,c.y));x,y=(v*S for v in xy(lo,la,Z));k=(int(x//AD),int(y//AD))
    if k not in iz:return None
    q=[xy(*derece(t),Z) for t in g.exterior.coords];P=(np.array(q)*S-[k[0]*AD-64,k[1]*AD-64])/8;m=np.zeros((128,128),np.uint8);cv2.fillPoly(m,[np.round(P).astype(int)],1);return float(iz[k][m>0].mean()/255) if m.any() else None
def main(giris,cikis):
    t=time.time();N,iz=pickle.load(open(OZ+'catilar.pkl','rb'));T=STRtree([n['g'] for n in N]);V=json.load(open(giris));f=V['features']
    osm={tuple(np.round(json.loads(g)['coordinates'][0][0] if json.loads(g)['type']=='Polygon' else json.loads(g)['coordinates'][0][0][0],5)) for d,_,g in pickle.load(open('kaynak.pkl','rb')) if d=='OpenStreetMap'}
    E,K=[],[]
    for s in f:
        g=s['geometry'];g=shape(g);g=max(g.geoms,key=lambda a:a.area) if g.geom_type!='Polygon' else g;c=g.exterior.coords;K.append('o' if tuple(np.round(c[0],5)) in osm else 'm');E.append(tek(Polygon([metre(p) for p in c])))
    print(collections.Counter(K));KY,G=kaymalar(E,K,N,T);print('genel kayma',{k:(np.round(v[0],1),v[1]) for k,v in G.items()})
    E=[g if s['properties'].get('m') else affinity.translate(g,*KY[(k,*hucre(g.centroid))]) for g,k,s in zip(E,K,f)]
    TE=STRtree(E);n_al=[True]*len(N);es=[None]*len(N);kap=np.zeros(len(E));cocuk=collections.defaultdict(list)
    for j,n in enumerate(N):
        g=n['g'];b=(.25,None)
        for i in TE.query(g,predicate='intersects'):
            a=E[i].intersection(g).area;kap[i]+=a
            if f[i]['properties'].get('m') and a>.2*g.area:n_al[j]=False
            if a/g.area>b[0]:b=(a/g.area,int(i))
        es[j]=b[1]
        if b[1] is not None:cocuk[b[1]].append(j)
    kal,say=[],collections.Counter()
    for i,(g,s) in enumerate(zip(E,f)):
        p=s['properties'];o=kap[i]/g.area;q=olas(iz,g);oz=K[i]=='o'
        if p.get('m'):kal.append(i);say['anıt']+=1
        elif o<.2:
            if q is None or q>(.35 if oz else .5) or oz and (p.get('ad') or g.area>300):kal.append(i);say['eskisi kaldı']+=1
            else:say['fotoğrafta yok']+=1
        elif oz and g.area>350 and cocuk[i]:
            u=unary_union([N[j]['g'] for j in cocuk[i]]);d=u.intersection(g).area/u.union(g).area
            if d<.72:
                kal.append(i);say['büyük OSM korundu']+=1
                for j in cocuk[i]:
                    if N[j]['g'].intersection(g).area>.5*N[j]['g'].area:n_al[j]=False
            else:say['yenilendi']+=1
        else:say['yenilendi']+=1
    out=[];sekil=[]
    for i in kal:out.append((E[i],dict(f[i]['properties'])));
    for j,n in enumerate(N):
        i=es[j];s=n['s']
        if not n_al[j] or s<(.3 if i is not None else .45):say['zayıf']+=n_al[j];continue
        o={}
        if i is not None:
            e=f[i]['properties'];o={k:e[k] for k in('h','k','u','f','s') if k in e}
            if 'ad' in e and j==max(cocuk[i],key=lambda c:N[c]['g'].area):o['ad']=e['ad']
            if len(cocuk[i])>1 and o.get('k') and j!=max(cocuk[i],key=lambda c:N[c]['g'].area) and N[j]['g'].area<60:o={'h':3.2,'k':0}
        else:o={'h':0,'k':0,'yeni':1};say['yeni bina']+=1
        o['r']='%02x%02x%02x'%tuple(n['r']);o['g']=n['golge'];out.append((n['g'],o))
    # çakışmaları kırp: büyük önce
    out.sort(key=lambda a:-a[0].area*(3 if a[1].get('m') else 1));TT=STRtree([a[0] for a in out]);son=[None]*len(out)
    for i,(g,o) in enumerate(out):
        for j in TT.query(g,predicate='intersects'):
            if j<i and son[j] is not None:
                a=g.intersection(son[j]).area
                if a>.6*g.area:g=None;break
                if a>.5:g=tek(g.difference(son[j].buffer(.05)))
        if g is not None and not g.is_empty and g.area>=12 and g.buffer(-.8).area>2:son[i]=g
        else:say['çakıştı']+=1
    Y=[]
    for g,(_,o) in zip(son,out):
        if g is None:continue
        o['a']=round(g.area);Y.append({'type':'Feature','properties':o,'geometry':{'type':'Polygon','coordinates':[[[round(v,7) for v in derece(p)] for p in g.exterior.coords]]}})
    json.dump({'type':'FeatureCollection','features':Y},open(cikis,'w'));print(dict(say),len(Y),'bina',round(time.time()-t))
if __name__=='__main__':main(*sys.argv[1:3])
