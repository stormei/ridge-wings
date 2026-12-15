import sys,importlib.util,json,math,os
from pathlib import Path
os.chdir(Path(__file__).resolve().parents[1])
from PIL import Image,ImageDraw
import numpy as np
sp=importlib.util.spec_from_file_location('w','scripts/wasserkuppe-imagery.py');w=importlib.util.module_from_spec(sp);sp.loader.exec_module(w)
r=json.load(open('reports/wasserkuppe-imagery-tile-audit.json'));tiles=[t for t in r['tiles'] if t['z']==11];xs=[t['x'] for t in tiles];ys=[t['y'] for t in tiles];m=Image.new('RGB',((max(xs)-min(xs)+1)*128,(max(ys)-min(ys)+1)*128),(25,30,35));holes=[];white=[];missing=[];totalInside=0
to=w.Transformer.from_crs(3857,w.local.target_crs,always_xy=True)
for t in tiles:
 im=Image.open(f"public/scenery/wasserkuppe/imagery/11/{t['x']}/{t['y']}.png").convert('RGBA');b=w.bounds(11,t['x'],t['y']);s=(b[2]-b[0])/256
 xx,yy=np.meshgrid(b[0]+(np.arange(256)+.5)*s,b[3]-(np.arange(256)+.5)*s);lx,ly=to.transform(xx,yy);inside=lx*lx+ly*ly<=120000**2;a=np.array(im)
 totalInside+=int(inside.sum());zero=int(((a[:,:,3]==0)&inside).sum())
 if zero:missing.append(dict(x=t['x'],y=t['y'],pixels=zero))
 count=int(((a[:,:,3]<250)&inside).sum());wc=int(((a[:,:,:3].min(2)>248)&inside).sum())
 if count:holes.append(dict(x=t['x'],y=t['y'],pixels=count))
 if wc>10:white.append(dict(x=t['x'],y=t['y'],pixels=wc))
 m.paste(im.resize((128,128)).convert('RGB'),((t['x']-min(xs))*128,(t['y']-min(ys))*128))
r['overviewFullyMissingPixelsInsideCircle']=sum(t['pixels'] for t in missing);r['overviewPixelsInsideCircle']=totalInside;r['overviewMissingTiles']=missing
r['overviewTransparentPixelsInsideCircle']=sum(t['pixels'] for t in holes);r['overviewTilesWithTransparencyInsideCircle']=holes;r['nearWhiteChecks']=white
open('reports/wasserkuppe-imagery-tile-audit.json','w').write(json.dumps(r,ensure_ascii=False,indent=2)+'\n');m.thumbnail((1600,1600));m.save('reports/wasserkuppe-regional-overview.jpg',quality=90)
print(json.dumps(dict(fullyMissing=r['overviewFullyMissingPixelsInsideCircle'],partiallyTransparent=r['overviewTransparentPixelsInsideCircle'],total=totalInside)))
