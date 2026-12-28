import sys,json,cv2
from birles import *
from tara import resim
def ciz(yol,lon,lat,bos=False):
    x,y=xy(lon,lat,Z);k=(int(x*S//AD),int(y*S//AD));im,x0,y0=resim(k);o=im[:,:,::-1].copy()
    if bos:return o
    for s in V[yol]:
        c=s['geometry']['coordinates'];c=c[0] if s['geometry']['type']=='Polygon' else c[0][0]
        if abs(c[0][0]-lon)<.004 and abs(c[0][1]-lat)<.003:
            P=np.round([np.array(xy(*t,Z))*S-[x0,y0] for t in c]).astype(int);cv2.polylines(o,[P],True,(0,255,255) if 'r' in s['properties'] and 'yeni' not in s['properties'] else (0,255,0) if 'r' in s['properties'] else (255,255,0),2)
    return o
YER=dict(mey=(34.6750,37.9698),mah=(34.6678,37.9608),carsi=(34.6790,37.9720),bor=(34.5595,37.8912),yeni=(34.6900,37.9600),uni=(34.6200,37.9400),kum=(34.6640,37.9780),kale=(34.6790,37.9665))
if __name__=='__main__':
    V={sys.argv[1]:json.load(open(sys.argv[1]))['features']};A=[ciz(sys.argv[1],*YER[a]) for a in sys.argv[3:]]
    cv2.imwrite(sys.argv[2],np.vstack([np.hstack(A[i:i+2]) for i in range(0,len(A),2)]))
