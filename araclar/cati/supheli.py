"""Ölçüsü olmayan büyük binaları fotoğraf üstünde yan yana gösterir: python3 supheli.py 0|48|96"""
from cetvel import *
import json,gzip
from shapely.geometry import shape
from shapely.strtree import STRtree
F=json.load(open(KOK+'docs/veri/binalar.geojson'))['features']
L=[]
B=sorted([f for f in F if f['properties']['a']>700 and not f['properties'].get('u') and not f['properties'].get('k') and not f['properties'].get('m')],key=lambda f:-f['properties']['a'])
print(len(B))
s=int(sys.argv[1]);R=[]
for i,f in enumerate(B[s:s+48],s):
    c=np.array(f['geometry']['coordinates'][0]);lo,la=(c.min(0)+c.max(0))[:2]/2;r=max(np.ptp(c[:,0])*KX,np.ptp(c[:,1])*KY)*.6;G=240
    e,n=(lo-O[0])*KX,(la-O[1])*KY;o=pafta('',lo,la,r,G) if 0 else None
    a,b=pk(e-r,n+r),pk(e+r,n-r);x0,y0=a.astype(int);w=int(b[0]-a[0])+1;o=np.zeros((w,w,3),np.uint8)
    for p in range(x0//AD-1,(x0+w)//AD+1):
        for q in range(y0//AD-1,(y0+w)//AD+1):
            im,ix,iy=resim((p,q));X,Y=ix-x0,iy-y0;xa,ya,xb,yb=max(X,0),max(Y,0),min(X+1024,w),min(Y+1024,w)
            if xb>xa and yb>ya:
                t=im[ya-Y:yb-Y,xa-X:xb-X,::-1]
                if t.any():o[ya:yb,xa:xb]=t
    o=cv2.resize(o,(G,G));k=G/2/r;p=np.array([[((x-O[0])*KX-e+r)*k,(n+r-(y-O[1])*KY)*k] for x,y in c[:,:2]]);cv2.polylines(o,[p.astype(int)],True,(0,0,255),1)
    q=f['properties'];cv2.putText(o,f"{i} {q['h']} {q['a']} {(q.get('s') or '')[:6]}",(2,G-5),0,.42,(0,255,255),1);R.append(o)
R+=[R[0]*0]*(-len(R)%8);cv2.imwrite(f'../mt/sup{s}.jpg',np.vstack([np.hstack(R[i:i+8]) for i in range(0,len(R),8)]))
