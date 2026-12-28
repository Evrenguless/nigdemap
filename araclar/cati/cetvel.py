"""Eserleri metre cetvelli büyüt (O'ya göre doğu/kuzey metre)"""
from birles import *
from tara import resim
import math
O=(34.6775,37.9675);KX,KY=111320*math.cos(math.radians(O[1])),110950
def pk(e,n):return np.array(xy(O[0]+e/KX,O[1]+n/KY,Z))*S
def pafta(ad,lon,lat,r,G=640):
    e0,n0=(lon-O[0])*KX,(lat-O[1])*KY;a,b=pk(e0-r,n0+r),pk(e0+r,n0-r);x0,y0=a.astype(int);w=int(b[0]-a[0])+1;o=np.zeros((w,w,3),np.uint8)
    for i in range(x0//AD-1,(x0+w)//AD+1):
        for j in range(y0//AD-1,(y0+w)//AD+1):
            im,ix,iy=resim((i,j));X,Y=ix-x0,iy-y0;xa,ya,xb,yb=max(X,0),max(Y,0),min(X+1024,w),min(Y+1024,w)
            if xb>xa and yb>ya:
                t=im[ya-Y:yb-Y,xa-X:xb-X,::-1]
                if t.any():o[ya:yb,xa:xb]=t
    o=cv2.resize(o,(G,G),interpolation=cv2.INTER_CUBIC);k=G/(2*r)
    for m in range(math.ceil((e0-r)/10)*10,int(e0+r)+1,10):
        X=int((m-e0+r)*k);cv2.line(o,(X,0),(X,G),(255,255,255),1) if m%50==0 else cv2.line(o,(X,16),(X,G),(150,150,150),1);cv2.putText(o,str(m),(X-14,12),0,.4,(255,255,255),1)
    for m in range(math.ceil((n0-r)/10)*10,int(n0+r)+1,10):
        Y=int((n0+r-m)*k);cv2.line(o,(30,Y),(G,Y),(150,150,150),1);cv2.putText(o,str(m),(0,Y+4),0,.4,(255,255,255),1)
    cv2.putText(o,ad,(36,34),0,.7,(0,255,255),2);return o
def tablo(L,cik,n=3):
    A=[pafta(*l) for l in L];A+=[A[0]*0]*(-len(A)%n);cv2.imwrite(cik,np.vstack([np.hstack(A[i:i+n]) for i in range(0,len(A),n)]))
if __name__=='__main__':
    tablo([('kale',34.67965,37.96825,42),('alaaddin',34.67880,37.96638,28),('sungurbey',34.67745,37.96565,32),('bedesten',34.67775,37.96610,45),('akmedrese',34.67483,37.96654,24),('hudavent',34.67580,37.97243,20),('gundogdu',34.67578,37.97204,20),('pasa',34.67935,37.97158,28),('disari',34.67412,37.96764,26)],'../mt/c1.jpg')
    tablo([('kigili',34.67778,37.96815,22),('kible',34.67545,37.96469,22),('rahmaniye',34.67955,37.96772,20),('ermeni',34.67617,37.96483,24),('bor sokullu',34.5608,37.89340,28),('bor recep',34.56336,37.89255,22),('bor ermeni',34.55952,37.89393,28),('zikr',34.67741,37.96753,20),('muze',34.67237,37.96832,34)],'../mt/c2.jpg')
