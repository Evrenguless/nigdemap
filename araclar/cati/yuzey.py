"""Fotoğraftan yer yüzeyi türü: 0 belirsiz, 1 toprak, 2 yeşil, 3 açık sert zemin (beton/taş), 4 kırmızı parke, 5 asfalt"""
from asf import *
from scipy import ndimage as nd
DG=lambda v:np.interp(v,[0,160,220],[10.5,9.5,7])
DB=lambda r:np.interp(r,[50,100,140,190,225],[1,5,12,21,28])
def sinif(im,bina,yol):
    """im RGB 1024; bina, yol 256 maskeleri"""
    k=cv2.resize(cv2.medianBlur(im,5),(256,256),interpolation=cv2.INTER_AREA).astype(np.float32);k=cv2.bilateralFilter(k,7,18,3)
    r,g,b=k[...,0],k[...,1],k[...,2];g=g-DG(( r+b)/2);b=b+DB(r);v=(r+g+b)/3;exg=2*g-r-b;sic=r-b
    c=np.zeros((256,256),np.uint8)
    golge=(v<52)
    yes=(exg>13)|((exg>6)&(v<78)&(g>r+2))|((v<60)&(exg>3))
    top=((sic>=19)|((sic>=11)&(v>172)))&~yes
    kir=(r-g>24)&(v<175)&~yes&(sic>26)
    sert=~yes&~top&~kir;yl=yol>115
    c[top]=1;c[kir]=4;c[yes]=2;c[sert&(v<158)]=5;c[sert&(v>=158)]=3
    c[golge&~yes]=0
    c[yl&((c==1)|(c==4))&(sic<40)]=np.where(v<165,5,3)[yl&((c==1)|(c==4))&(sic<40)]
    c[bina>0]=0;return c,v
RENK=np.array([[0,0,0],[190,150,90],[60,160,60],[225,220,205],[200,80,60],[110,110,125]],np.uint8)
if __name__=='__main__':
    L=[]
    a=Ag(torch.zeros(2,355));a.load_state_dict(torch.load('asf.pt'));a.eval();H=hazir();_,_,Bi,TB=H
    for e,n in ((-280,310),(300,-700),(-900,-900),(-10250,-8200)):
        q=pk(e,n);k=(int(q[0]//AD),int(q[1]//AD));im,x0,y0=resim(k)
        with torch.no_grad():p=torch.sigmoid(a(piksel(yukle(k),im).permute(1,2,0).reshape(-1,355))).reshape(256,256).numpy()
        bina=np.zeros((256,256),np.uint8)
        for i in TB.query(box(x0,y0,x0+1024,y0+1024)):cv2.fillPoly(bina,[np.round((Bi[i]-[x0,y0])/4).astype(int)],1)
        c,v=sinif(im,cv2.dilate(bina,np.ones((3,3))),(p*255).astype(np.uint8));o=RENK[c];o[bina>0]=(255,0,255);L.append(np.hstack([im[...,::-1][::2,::2],cv2.resize(o,(512,512),interpolation=0)[...,::-1]]))
    cv2.imwrite('../mt/yuz.jpg',np.vstack([np.hstack(L[:2]),np.hstack(L[2:])])[:, :])
