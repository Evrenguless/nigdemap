import re
from cetvel import *
B=json.load(open('/home/user/nigdemap/docs/veri/binalar.geojson'))['features'];A=json.load(open('/home/user/nigdemap/docs/veri/arama.json'))
def m(p):return ((p[0]-O[0])*KX,(p[1]-O[1])*KY)
L=[]
for i,s in enumerate(B):
    p=s['properties'];g=s['geometry']
    if p.get('m') or p.get('s')=='mosque' or re.search(r'cami|mescid',p.get('ad') or '',re.I):
        h=np.array([m(q) for q in (g['coordinates'][0] if g['type']=='Polygon' else g['coordinates'][0][0])[:-1]]);L.append([p.get('ad'),*((h.max(0)+h.min(0))/2).round(1).tolist(),h.round(1).tolist(),i])
n0=len(L)
for a in A:
    if (a[1]=='muslim_place_of_worship' or re.search(r'\bcami(i|si)?\b|mescid',a[0],re.I)) and a[1] not in('yol',):
        e,n=m(a[2:4])
        if all(math.hypot(e-l[1],n-l[2])>75 for l in L) and -13000<e<9000:L.append([a[0]+'?',round(e,1),round(n,1),None,None])
json.dump(L,open('../oz/camiler.json','w'),ensure_ascii=False);print(n0,len(L))
def kutu(i,l,G=420):
    e,n=l[1:3];h=np.array(l[3]) if l[3] else None;r=24 if h is None else max(18,(np.ptp(h,0).max())/2+9);r=min(r,38)
    if h is None:r=40
    lon,lat=O[0]+e/KX,O[1]+n/KY
    import cetvel
    a,b=pk(e-r,n+r),pk(e+r,n-r);x0,y0=a.astype(int);w=int(b[0]-a[0])+1;o=np.zeros((w,w,3),np.uint8)
    for p in range(x0//AD-1,(x0+w)//AD+1):
        for q in range(y0//AD-1,(y0+w)//AD+1):
            im,ix,iy=resim((p,q));X,Y=ix-x0,iy-y0;xa,ya,xb,yb=max(X,0),max(Y,0),min(X+1024,w),min(Y+1024,w)
            if xb>xa and yb>ya:
                t=im[ya-Y:yb-Y,xa-X:xb-X,::-1]
                if t.any():o[ya:yb,xa:xb]=t
    o=cv2.resize(o,(G,G),interpolation=cv2.INTER_CUBIC);k=G/(2*r)
    if h is not None:cv2.polylines(o,[np.round((h-[e-r,n+r])*[k,-k]).astype(int)],True,(255,0,255),1)
    for t in range(-30,31,10):
        X=int((t+r)*k)
        if 0<X<G:cv2.putText(o,str(t),(X-8,G-3),0,.35,(255,255,255),1);cv2.line(o,(X,G-16),(X,G-22),(255,255,255),1);cv2.line(o,(X,0),(X,6),(255,255,255),1);cv2.putText(o,str(-t),(G-26,X+4),0,.35,(255,255,255),1);cv2.line(o,(G-34,X),(G-28,X),(255,255,255),1);cv2.line(o,(0,X),(6,X),(255,255,255),1)
    cv2.putText(o,f'{i} {(l[0] or "")[:26]}'.encode('ascii','ignore').decode(),(8,18),0,.5,(0,255,255),1);return o
if __name__=='__main__':
    K=[kutu(i,l) for i,l in enumerate(L)]
    for s in range(0,len(K),20):
        k=K[s:s+20];k+=[K[0]*0]*(-len(k)%5);cv2.imwrite(f'../mt/cm{s//20}.jpg',np.vstack([np.hstack(k[i:i+5]) for i in range(0,len(k),5)]))
