from PIL import Image
import numpy as np,glob
for f in [0,470,645,941,1013,1499]:
 a=None
 for fn in sorted(glob.glob('work/repeat-'+str(f)+'-*.png')):
  b=np.asarray(Image.open(fn).convert('RGB'),dtype=np.int16)
  if a is not None:
   d=np.abs(a-b);n,m=np.nonzero(d.max(2))
   print(fn,d.max(),len(n),d.mean(),(m.min(),n.min(),m.max(),n.max()) if len(n) else '-')
   if len(n):Image.fromarray((d*8).clip(0,255).astype(np.uint8)).save(fn.replace('repeat','delta'))
  a=b