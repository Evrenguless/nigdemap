import sys,pickle;sys.path.insert(0,'/home/user/nigdemap/araclar')
import veri_indir as v
r=v.sorgu(v.son_surum(),'buildings','building','id, sources[1].dataset as ds, sources[1].update_time as za')
pickle.dump([(x['ds'],x['za'],x['geo']) for x in r],open('kaynak.pkl','wb'));import collections;print(collections.Counter(x['ds'] for x in r))
