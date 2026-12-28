"""Çatı çizgisinin içinde kalan gölge şeridinin eni (piksel): çizgi gölgeyi de içine almışsa ölçüye eklenir."""
import sys,json,pickle,numpy as np
import golgefit as g
from multiprocessing import Pool
ACI=json.load(open('../oz/aci.json'))
def f(i):
    p=g.P[i];lo=np.floor(p.min(0)-40).astype(int);hi=np.ceil(p.max(0)+40).astype(int);w,h=hi-lo
    if w>1400 or h>1400:return 0.
    u=np.array(g.yonu(i,ACI['bor' if g.BOR[i] else 'merkez']));m=np.zeros((h,w),np.uint8);g.cv2.fillPoly(m,[np.round((p-lo)*8).astype(np.int32)],1,shift=3)
    L=g.koyuluk(g.kes(*lo,w,h),g.esik(*((lo+hi)/2)));t=np.zeros((h,w),np.int16);n=34;yy,xx=np.nonzero(m);kal=np.ones(len(yy),bool)
    for k in range(1,n+1):
        a=np.clip((yy+round(u[1]*k)).astype(int),0,h-1);b=np.clip((xx+round(u[0]*k)).astype(int),0,w-1);d=kal&(m[a,b]==0);t[yy[d],xx[d]]=k;kal&=~d
    s=t>0;c=np.bincount(t[s],minlength=n+1);k_=np.bincount(t[s],(L[s]>.25).astype(float),n+1);pay=k_/np.maximum(c,1);son=0
    while son<n and pay[son+1]>.4:son+=1
    return 0. if son>=n or son>.6*np.sqrt(m.sum()) else float(pay[1:son+1].sum())
if __name__=='__main__':
    s=np.lexsort((g.C[:,1],g.C[:,1]//800,g.C[:,0]//800));R=np.zeros(len(s))
    with Pool(4) as p:R[s]=p.map(f,s,chunksize=60)
    pickle.dump(R,open('../oz/icpay.pkl','wb'));print(len(R),'ortalama',R.mean().round(2),'yüzdelik',np.percentile(R,[50,75,90,97]).round(1))
