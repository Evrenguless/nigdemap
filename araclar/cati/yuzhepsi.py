"""1 m'lik şehir ızgarasına: tür, parlaklık, yol olasılığı, bina"""
import sys
from yuzey import *
import veri_indir as vi, sehir_detay as sd
from anit_modelle import metre
X0,Y0=-13000,-10000;GX,GY=23000,20000
def ac(ad,yeni=False):return np.lib.format.open_memmap(f'../asf/{ad}.npy',mode='w+' if yeni else 'r+',dtype=np.uint8,shape=(GY,GX)) if yeni else np.load(f'../asf/{ad}.npy',mmap_mode='r+')
if __name__=='__main__':
    n=int(sys.argv[1]);cv2.setNumThreads(1)
    if n<0:
        [ac(a,True).flush() for a in('tur','par','yol')];sys.exit()
    H=hazir();T,P,Y=ac('tur'),ac('par'),ac('yol');px0,py0=pk(X0,Y0);px1,py1=pk(X0+GX,Y0+GY)
    fx=np.array([pk(x+.5,0)[0] for x in range(X0,X0+GX,1000)]+[pk(X0+GX+.5,0)[0]]);fy=np.array([pk(0,y+.5)[1] for y in range(Y0,Y0+GY,1000)]+[pk(0,Y0+GY+.5)[1]])
    gx=np.interp(np.arange(GX),np.arange(len(fx))*1000,fx);gy=np.interp(np.arange(GY),np.arange(len(fy))*1000,fy)
    for f in sorted(glob.glob('../asf/*_*.png'))[n::4]:
        k=tuple(map(int,os.path.basename(f)[:-4].split('_')));im,x0,y0=resim(k);bina=np.zeros((256,256),np.uint8)
        for i in H[3].query(box(x0,y0,x0+1024,y0+1024)):cv2.fillPoly(bina,[np.round((H[2][i]-[x0,y0])/4).astype(int)],1)
        yl=cv2.imread(f,0);c,v=sinif(im,cv2.dilate(bina,np.ones((3,3))),yl);c[(c==0)&(bina==0)]=9
        pay=(1024-AD)//2;ix=np.where((gx>=x0+pay-2)&(gx<x0+1024-pay+2))[0];iy=np.where((gy>=y0+pay-2)&(gy<y0+1024-pay+2))[0]
        if not len(ix) or not len(iy):continue
        a=((gx[ix]-x0)/4).astype(int);b=((gy[iy]-y0)/4).astype(int);dolu=cv2.resize(im,(256,256),interpolation=0).sum(2)[np.ix_(b,a)]>0
        d=np.s_[iy[0]:iy[-1]+1,ix[0]:ix[-1]+1]
        for A,q in((T,c),(P,np.clip(v,0,255).astype(np.uint8)),(Y,yl)):A[d]=np.where(dolu,q[np.ix_(b,a)],A[d])
    for A in(T,P,Y):A.flush()
