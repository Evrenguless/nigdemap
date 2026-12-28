import json,pickle,numpy as np
from scipy.stats import pearsonr
F=json.load(open('../oz/yenik.geojson'))['features'];R=pickle.load(open('../oz/g2.pkl','rb'))
def olcu(i,q=(1,2,3)):
    """(boy px, güven) : üç yakın yönün birleşik ışınları; komşuya/ağaca çarpanlar alt sınır"""
    if i not in R:return np.nan,0
    U=[u for k in q for u in R[i][k]];a=np.array(U) if U else np.zeros((0,2));
    if len(a)<9:return np.nan,0
    t=a[(a[:,1]==1)&(a[:,0]>1)][:,0];
    if len(t)<9 or len(t)<.35*len(a):return np.nan,0
    m=np.median(t);d=np.subtract(*np.percentile(t,[75,25]))/m;return m,len(t)/len(a)*(1 if d<.35 else .6 if d<.6 else .3)
if __name__=='__main__':
    M=np.array([olcu(i) for i in range(len(F))]);h=np.array([s['properties']['h'] for s in F]);a=np.array([s['properties']['a'] for s in F]);u=np.array([bool(s['properties'].get('u')) for s in F]);k=np.array([s['properties'].get('k')==1 for s in F])
    print('ölçülen',np.isfinite(M[:,0]).sum())
    for e in(.1,.4,.6,.8):
        for ad,s in(('uydu',u&(a<900)),('uydu>8m',u&(a<900)&(h>8)),('bilinen',k)):
            m=s&(M[:,1]>=e)&np.isfinite(M[:,0]);print(e,ad,m.sum(),'r',round(pearsonr(M[m,0],h[m])[0],2),'px/m',np.percentile(M[m,0]/h[m],[25,50,75]).round(2),end=' | ')
        print()
    for i in np.where(k&np.isfinite(M[:,0]))[0]:print(round(h[i]/3.2),int(M[i,0]),round(M[i,1],1),end='; ')
