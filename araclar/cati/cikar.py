"""Bir pencerede çatıları çıkar: piksel olasılığı → aday noktalar → SAM maskeleri → parça puanı → çakışmasız seçim."""
from ogren import *
import __main__;__main__.Ag=Ag
AP,AX=torch.load(OZ+'ag.pt',weights_only=False)
def olasilik(X):
    with torch.inference_mode():return torch.sigmoid(AX(X.flatten(1).T)).reshape(256,256).numpy()
def tepeler(m,sor_,enc):
    """maskenin içinde kenardan en uzak, henüz sorulmamış noktalar"""
    d=cv2.distanceTransform(m.astype(np.uint8),cv2.DIST_L2,3);N=[]
    for x,y in sor_:cv2.circle(d,(x//4,y//4),4,0,-1)
    while len(N)<enc:
        i=int(d.argmax());y,x=divmod(i,256)
        if d[y,x]<1.8:break
        N.append((x*4+2,y*4+2));cv2.circle(d,(x,y),max(8,int(d[y,x]*1.7)),0,-1)
    return N
def kutular(K):
    L,S=[],[]
    with torch.inference_mode():
        for i in range(0,len(K),32):
            q=torch.as_tensor(np.array(K[i:i+32]),dtype=torch.float32).reshape(-1,2,2);e,d=m.model.sam_prompt_encoder(points=(q,torch.tensor([[2,3]]*len(q))),boxes=None,masks=None)
            l,s,_,_=m.model.sam_mask_decoder(image_embeddings=m._features['image_embed'],image_pe=m.model.sam_prompt_encoder.get_dense_pe(),sparse_prompt_embeddings=e,dense_prompt_embeddings=d,multimask_output=False,repeat_image=True,high_res_features=m._features['high_res_feats']);L.append(l.clamp(-32,32));S.append(s)
    return torch.cat(L),torch.cat(S)
def eski_kutu(p,x0,y0):
    """kaymasını olasılık haritasıyla bulduğumuz eski binaların kutuları"""
    I=eski(x0,y0,30);O=maske_eski(I,x0,y0).astype('float32')
    if O.sum()<20:return [],0,0
    a=cv2.matchTemplate(cv2.copyMakeBorder(p.astype('float32')-.3,16,16,16,16,cv2.BORDER_CONSTANT,value=0),O,cv2.TM_CCORR);y,x=divmod(int(a.argmax()),33);dx,dy=(x-16)*4,(y-16)*4;G,_=binalar();K=[]
    for i in I:
        b=np.array(G[i].bounds)-[x0-dx,y0-dy]*2 if 0 else np.array(G[i].bounds)-np.array([x0-dx,y0-dy,x0-dx,y0-dy])
        if G[i].area/16>900 and b[2]>40 and b[3]>40 and b[0]<984 and b[1]<984:K.append(np.clip(b,0,1023))
    return K,dx,dy
def cati(k,ayrinti=False):
    v=yukle(k);im,x0,y0=resim(k);X=piksel(v,im);p=olasilik(X);p2=cv2.GaussianBlur(p,(0,0),1);A=[];kalan=p2>.5;K,dx,dy=eski_kutu(p,x0,y0)
    soruldu=[];sec=[]
    for tur in range(3):
        N=tepeler(kalan,soruldu,200 if tur==0 else 24)
        if not N or tur and len(N)<2 and tur>2:break
        soruldu+=N;L,S_=sor(N)
        if tur==0 and K:a,b=kutular(K);L=torch.cat([L.reshape(-1,1,256,256),a]);S_=torch.cat([S_.reshape(-1,1),b])
        L=L.reshape(-1,256,256);S_=S_.reshape(-1);ic=(L>0);n=ic.sum((1,2)).float();sag=(L>1).sum((1,2))/((L>-1).sum((1,2))+1);ort=(ic*torch.from_numpy(p)).sum((1,2))/(n+1)
        T=torch.where((n>14)&(n<12000)&(ort>.45)&(sag>.62)&(S_>.5))[0]
        if len(T):
            F=[parca(X,ic[i].numpy().astype(np.uint8)) for i in T]
            with torch.inference_mode():q=torch.sigmoid(AP(torch.from_numpy(np.array(F)))).numpy()
            for i,s in zip(T.tolist(),q):A.append((float(s)*float(S_[i])*float(sag[i])**.5*float(ort[i])**.5,L[i].numpy(),float(s)))
        A.sort(key=lambda a:-a[0]);dolu=np.zeros((256,256),bool);sec=[]
        for a in A:
            if a[0]<.22:break
            b=a[1]>0;n=b.sum();c=(b&dolu).sum()/n
            if c<.25:sec.append((a[0],np.where(dolu,-5,a[1]),a[2]));dolu|=b
        kalan=(p2>.4)&~cv2.dilate(dolu.astype(np.uint8),np.ones((3,3))).astype(bool)
    cati.n=len(soruldu)+len(K);return sec,im,x0,y0,p
def ciz(k,ad):
    t=time.time();sec,im,x0,y0,p=cati(k);o=im.copy()
    for s,l,_ in sec:
        c,_=cv2.findContours((cv2.resize(l,(1024,1024))>0).astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);cv2.drawContours(o,c,-1,(255,255,0) if s>.5 else (0,255,255),2)
    cv2.imwrite(D+f'p-{ad}.jpg',(cv2.resize(p,(512,512))*255).astype('uint8'));print(ad,k,cati.n,len(sec),round(time.time()-t,1),flush=True);return np.vstack([o,cv2.applyColorMap((cv2.resize(p,(1024,1024))*255).astype('uint8'),2)[:512:,::][:,:,::-1]]) if 0 else o
if __name__=='__main__':
    P=[]
    for ad,lon,lat in(('mey',34.6750,37.9698),('mah',34.6678,37.9608),('kale',34.6800,37.9660),('eski',34.6700,37.9760)):
        x,y=xy(lon,lat,Z);P.append(ciz((int(x*S//AD),int(y*S//AD)),ad))
    cv2.imwrite(D+'c1.jpg',np.vstack([np.hstack(P[:2]),np.hstack(P[2:])])[:,:,::-1])
