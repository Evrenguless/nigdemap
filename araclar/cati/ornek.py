"""Rastgele pencerelerde nokta ızgarasıyla parça kes; kayması düzeltilmiş eski binalarla karşılaştırıp kesin bina / kesin değil etiketi ver."""
import sys,json,os,random,pickle,time,numpy as np,cv2
from tara import *
from sam import m,torch,ele
torch.set_num_threads(int(os.environ.get("IP","2")))
from shapely.geometry import Polygon
from shapely.strtree import STRtree
def yukle(k):
    v=[t.float() for t in torch.load(f'{OZ}{k[0]}_{k[1]}.pt',weights_only=True)]
    m.reset_predictor();m._orig_hw=[(1024,1024)];m._features={'image_embed':v[0],'high_res_feats':v[1:]};m._is_image_set=True;return v
def sor_tam(P):
    L,S=[],[]
    with torch.inference_mode(),torch.autocast('cpu',torch.bfloat16):
        for i in range(0,len(P),16):
            p=torch.as_tensor(np.array(P[i:i+16]),dtype=torch.float32)[:,None]
            _,s,l=m._predict(p,torch.ones(p.shape[:2],dtype=torch.int),multimask_output=True,return_logits=True);L.append(l.float());S.append(s.float())
    return torch.cat(L),torch.cat(S)
def sor(P):
    """hızlı: her nokta için yalnız çevresindeki 512 piksellik (120 m) parça; çatı parçanın kenarına dayanırsa tam pencere"""
    e=m._features['image_embed'];h0,h1=m._features['high_res_feats'];pe=m.model.sam_prompt_encoder.get_dense_pe()[:,:,16:48,16:48];L,S=[],[]
    with torch.inference_mode(),torch.autocast('cpu',torch.bfloat16):
        for i in range(0,len(P),16):
            Q=np.array(P[i:i+16],float);K=np.clip(np.round(Q/16).astype(int)-16,0,32);q=torch.as_tensor(Q-K*16+256,dtype=torch.float32)[:,None]
            sp,d=m.model.sam_prompt_encoder(points=(q,torch.ones(len(Q),1,dtype=torch.int)),boxes=None,masks=None)
            kes=lambda F,o:torch.cat([F[:,:,y*o:(y+32)*o,x*o:(x+32)*o] for x,y in K])
            l,s,_,_=m.model.sam_mask_decoder(image_embeddings=kes(e,1),image_pe=pe,sparse_prompt_embeddings=sp,dense_prompt_embeddings=d[:,:,:32,:32],multimask_output=True,repeat_image=False,high_res_features=[kes(h0,4),kes(h1,2)])
            o=torch.full((len(Q),3,256,256),-10.)
            for j,(x,y) in enumerate(K):o[j,:,y*4:y*4+128,x*4:x*4+128]=l[j].float().clamp(-32,32)
            ic=l>0;ken=torch.zeros(len(Q),dtype=torch.bool)
            for j,(x,y) in enumerate(K):
                r=ic[j];ken[j]=bool(((x>0 and r[:,:,:2].any(2).sum(1).max()>6) or (x<32 and r[:,:,-2:].any(2).sum(1).max()>6) or (y>0 and r[:,:2].any(1).sum(1).max()>6) or (y<32 and r[:,-2:].any(1).sum(1).max()>6)) and bool((s[j]>.8)[(r.sum((1,2))>2500)].any()))
            s=s.float()
            if ken.any():a,b=sor_tam([P[i+int(j)] for j in torch.where(ken)[0]]);o[ken]=a;s[ken]=b;sor.tam+=int(ken.sum())
            L.append(o);S.append(s)
    return torch.cat(L),torch.cat(S)
sor.tam=0
def piksel(v,im):
    """256x256 öznitelik yığını"""
    F=torch.nn.functional.interpolate;r=torch.from_numpy(cv2.resize(im,(256,256),interpolation=cv2.INTER_AREA).astype('float32')/255).permute(2,0,1)[None]
    return torch.cat([F(v[0],size=256,mode='bilinear'),v[1],F(v[2],size=256,mode='bilinear'),r],1)[0]
_b=None
def binalar():
    global _b
    if _b is None:
        G=[]
        for i,s in enumerate(json.load(open(KOK+'docs/veri/binalar.geojson'))['features']):
            c=s['geometry']['coordinates'];c=c[0] if s['geometry']['type']=='Polygon' else c[0][0]
            G.append(Polygon([tuple(q*S for q in xy(*t[:2],Z)) for t in c]).buffer(0))
        _b=G,STRtree(G)
    return _b
def eski(x0,y0,pay=0):
    G,T=binalar();from shapely.geometry import box
    return [int(i) for i in T.query(box(x0-pay,y0-pay,x0+B+pay,y0+B+pay))]
if __name__=='__main__':
    n,kac=int(sys.argv[1]),int(sys.argv[2]);H=[f[:-3] for f in os.listdir(OZ) if f.endswith('.pt') and '_' in f];random.seed(int(os.environ.get('TOHUM','5')));random.shuffle(H);t=time.time();C=[]
    for h in [h for h in H if os.environ.get("DIS")!="1" or 1][n::4][:kac]:
        k=tuple(map(int,h.split('_')));v=yukle(k);im,x0,y0=resim(k);g=np.arange(32,1024,64);L,S_=sor([[x,y] for y in g for x in g]);L=L.reshape(-1,256,256);S_=S_.reshape(-1);i=ele(L,S_)
        C.append((k,(L[i]>0).numpy(),S_[i].numpy()));print(h,len(i),round(time.time()-t),flush=True)
        pickle.dump(C,open(f'{OZ}ornek{n}_{os.environ.get("TOHUM","5")}.pkl','wb'))
