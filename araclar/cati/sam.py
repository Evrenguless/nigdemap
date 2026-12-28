import torch,numpy as np,cv2,time,sys
D=0;torch.jit.script=lambda x,*a,**k:x
from sam2.build_sam import build_sam2
from sam2.sam2_image_predictor import SAM2ImagePredictor
M='/tmp/claude-0/s/216389831217/scratchpad/model/sam';D='/tmp/claude-0/s/216389831217/scratchpad/mt/'
torch.set_num_threads(4)
m=SAM2ImagePredictor(build_sam2('configs/sam2.1/sam2.1_hiera_s.yaml',M+'2/s.pt',device='cpu'))
ORT=torch.tensor([.485,.456,.406]).view(3,1,1);SAP=torch.tensor([.229,.224,.225]).view(3,1,1)
def kes(im,adim=32):
    """im: 1024x1024 RGB; nokta ızgarasından maske: (maskeler 256'lık logit, güven)"""
    with torch.inference_mode():
        m.set_image(im.copy());g=np.arange(adim/2,1024,adim);P=np.array([[x,y] for y in g for x in g],np.float32)
        L,S=[],[]
        for i in range(0,len(P),32):
            p=torch.from_numpy(P[i:i+32])[:,None]
            _,s,l=m._predict(p,torch.ones(p.shape[:2],dtype=torch.int),multimask_output=True,return_logits=True)
            L.append(l.reshape(-1,256,256));S.append(s.reshape(-1))
    return torch.cat(L),torch.cat(S)
def ele(L,S,g=.75,k=.85,ust=.6):
    a=(L>0).float();n=a.sum((1,2));kar=(L>1).float().sum((1,2))/((L>-1).float().sum((1,2))+1)
    i=torch.where((S>g)&(kar>k)&(n>12)&(n<9000))[0];i=i[torch.argsort(S[i],descending=True)]
    f=a[i].flatten(1);n=n[i];kes_=f@f.T;iou=kes_/(n[:,None]+n[None]-kes_);tut=[]
    for j in range(len(i)):
        if all(iou[j,q]<ust for q in tut):tut.append(j)
    return i[tut]
if __name__=='__main__':
    P=[]
    for ad in('mah','mey'):
        im=cv2.imread(D+ad+'-ham.png')[:,:,::-1][300:1324,560:1584];t=time.time();L,S=kes(im,56);t1=time.time();i=ele(L,S);o=im.copy()
        for j in i:
            k=cv2.resize(L[j].numpy(),(1024,1024),interpolation=cv2.INTER_LINEAR)>0
            c,_=cv2.findContours(k.astype('uint8'),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);cv2.drawContours(o,c,-1,tuple(int(v) for v in np.random.randint(90,255,3)),2)
        print(ad,len(i),round(t1-t,1),round(time.time()-t1,1));P.append(o)
    cv2.imwrite(D+'t.png',np.hstack(P)[:,:,::-1])
