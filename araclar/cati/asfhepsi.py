import sys
from asf import *
n=int(sys.argv[1]);a=Ag(torch.zeros(2,355));a.load_state_dict(torch.load('asf.pt'));a.eval()
for h in sorted(f[:-3] for f in os.listdir(OZ) if f.endswith('.pt') and '_' in f)[n::4]:
    if os.path.exists(f'../asf/{h}.png'):continue
    k=tuple(map(int,h.split('_')));v=yukle(k);im,_,_=resim(k)
    with torch.no_grad():p=torch.sigmoid(a(piksel(v,im).permute(1,2,0).reshape(-1,355))).reshape(256,256).numpy()
    p[im[::4,::4].sum(2)==0]=0;cv2.imwrite(f'../asf/{h}.png',(p*255).astype(np.uint8))
