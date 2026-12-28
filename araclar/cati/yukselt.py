"""Yükseklik: eski uydu ölçüsü + gölge boyu; gölgesiz avluları at; ölçüsüz yeni binaya komşularından tahmin."""
import sys,collections
from golgek import *
from birles import metre,shape,STRtree
KAT=3.2;PXM=2.15
RENK=json.load(open('../oz/g2.pkl.renk'))
def main(cik):
    G=[shape(s['geometry']) for s in F];M=np.array([[metre(p) for p in [g.centroid.coords[0]]][0] for g in G]);say=collections.Counter();at=set()
    def sifir(i):
        U=[u for k in(1,2,3) for u in R[i][k]] if i in R else [];return (sum(b<=3 and t==1 for b,t in U)/len(U) if len(U)>=9 else 0)
    H=np.zeros(len(F));T=np.zeros(len(F),int)  # tür: 1 kayıt, 2 iki ölçü, 3 uydu, 4 gölge, 0 tahmin
    for i,s in enumerate(F):
        p=s['properties'];px,c=olcu(i);a=p['a'];hs=px/PXM if px==px else None
        if 'r' not in p and not p.get('m') and str(i) in RENK:p['r']='%02x%02x%02x'%tuple(RENK[str(i)])
        if 'yeni' in p and 'kalan' not in p:
            r,g,b=(int(p['r'][j:j+2],16) for j in(0,2,4))
            if sifir(i)>.6 and r<b*1.45 and a>45:at.add(i);say['gölgesiz avlu']+=1;continue
        if p.get('k')==1 or p.get('m'):H[i],T[i]=p['h'],1;continue
        if p.get('u'):
            H[i],T[i]=p['h'],3
            if hs and c>=.25:
                w=.5 if c>=.7 else .38 if c>=.4 else .2;o=np.clip(hs/p['h'],.4,2.6);H[i],T[i]=p['h']*o**w,2
        elif hs and c>=.25:H[i],T[i]=hs,4
    # tahmin: 120 m içindeki benzer tabanlı ölçülmüş binaların ortancası
    A=np.array([s['properties']['a'] for s in F],float);olc=np.where(T>0)[0];from scipy.spatial import cKDTree
    ag=cKDTree(M[olc])
    for i in np.where(T==0)[0]:
        if i in at:continue
        L=[olc[j] for j in ag.query(M[i],25)[1]];L=[j for j in L if .5<A[j]/max(A[i],1)<2 and np.hypot(*(M[j]-M[i]))<250];H[i]=np.median(H[L]) if len(L)>=3 else (KAT if A[i]<70 else 2*KAT)
    Y=[]
    for i,s in enumerate(F):
        if i in at:continue
        p=s['properties'];a=p['a'];h=H[i]
        if T[i]!=1:
            h=h if h<14*KAT else 14*KAT+(h-14*KAT)*.35;h=min(h,KAT if a<35 else 2*KAT if a<70 else 5*KAT if a<120 else 60)
            h=max(1,round(h/KAT))*KAT if a<800 else max(h,4)
            p['k']=0;p.pop('u',None)
            if T[i]:p['u']=1
        p['h']=round(float(h),1);p.pop('g',None);p.pop('yeni',None);p.pop('kalan',None);say[['tahmin','kayıt','iki ölçü','uydu','gölge'][T[i]]]+=1;Y.append(s)
    json.dump({'type':'FeatureCollection','features':Y},open(cik,'w'),separators=(',',':'),ensure_ascii=False);print(len(Y),dict(say));K=np.array([round(s['properties']['h']/KAT) for s in Y]);print(np.bincount(K))
main(sys.argv[1])
