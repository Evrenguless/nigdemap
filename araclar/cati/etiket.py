from cikar import *
"""adayları yalnız kesim kalitesine göre seç, numarala, özniteliklerini sakla"""
def adaylar(k):
    v=yukle(k);im,x0,y0=resim(k);X=piksel(v,im);p=olasilik(X);p2=cv2.GaussianBlur(p,(0,0),1);kal=p2>.35;so=[];A=[]
    for tur in range(3):
        N=tepeler(kal,so,200 if tur==0 else 32)
        if not N:break
        so+=N;L,S_=sor(N);L=L.reshape(-1,256,256);S_=S_.reshape(-1);ic=L>0;n=ic.sum((1,2)).float();sag=(L>1).sum((1,2))/((L>-1).sum((1,2))+1);ort=(ic*torch.from_numpy(p)).sum((1,2))/(n+1)
        for i in torch.where((n>14)&(n<12000)&(ort>.35)&(sag>.7)&(S_>.6))[0].tolist():A.append((float(S_[i])*float(sag[i])*float(ort[i])**.3,ic[i].numpy()))
        A.sort(key=lambda a:-a[0]);d=np.zeros((256,256),bool);sec=[]
        for s,b in A:
            if (b&d).sum()/b.sum()<.25:sec.append(b);d|=b
        kal=(p2>.35)&~cv2.dilate(d.astype(np.uint8),np.ones((3,3))).astype(bool)
    return X,im,sec
if __name__=='__main__':
    P=[tuple(map(int,a.split('_'))) for a in sys.argv[2:]]
    H={}
    for j,k in enumerate(P):
        X,im,sec=adaylar(k);o=im.copy();F=[parca(X,b.astype(np.uint8)) for b in sec]
        with torch.inference_mode():q=torch.sigmoid(AP(torch.from_numpy(np.array(F)))).numpy()
        H[k]=(np.array(F),q)
        for n,b in enumerate(sec):
            c,_=cv2.findContours((cv2.resize(b.astype(np.uint8)*255,(1024,1024))>127).astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);r=(255,255,0) if q[n]>.5 else (0,255,255);cv2.drawContours(o,c,-1,r,2)
            ys,xs=np.nonzero(b);t=(int(xs.mean()*4)-10,int(ys.mean()*4)+6);cv2.putText(o,str(n),t,0,.6,(0,0,0),4);cv2.putText(o,str(n),t,0,.6,(255,255,255),1)
        cv2.imwrite(f'{D}e{sys.argv[1]}_{j}.jpg',o[:,:,::-1]);print(k,len(sec),(q>.5).sum())
    pickle.dump((P,H),open(f'{OZ}et{sys.argv[1]}.pkl','wb'))
