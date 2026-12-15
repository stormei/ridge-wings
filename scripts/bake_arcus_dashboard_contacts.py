"""Refresh panel-only contact AO for the current runtime fittings.
Preserve the original atlas outside panel UV charts; use max occlusion rather
than multiplying the old bake. These local contact distances are visual estimates.
"""
import json,sys
from pathlib import Path
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[1]
data=json.loads(Path(sys.argv[1] if len(sys.argv)>1 else '/tmp/arcus-dashboard-contacts.json').read_text())
base=Image.open(root/'public/textures/aircraft/arcus-s/cockpit-contact-v1.png').convert('RGB')
a=np.asarray(base).copy();h,w=a.shape[:2];mask=np.zeros((h,w),bool)
segments={}
for coaming in data['coamings']:
 p=np.array(coaming['positions'],dtype=np.float32);seen=set();edges=[]
 for tri in np.array(coaming['indices']).reshape(-1,3):
  for i,j in zip(tri,np.roll(tri,-1)):
   key=tuple(sorted((tuple(np.round(p[i],6)),tuple(np.round(p[j],6)))))
   if key in seen:continue
   seen.add(key);edges.append([p[i],p[j]])
 segments[coaming['seat']]=np.array(edges,dtype=np.float32)
for panel in data['panels']:
 uv=np.array(panel['uv'],dtype=np.float32)*[w,h]-.5;p=np.array(panel['positions'],dtype=np.float32)
 for ids in np.array(panel['indices']).reshape(-1,3):
  t=uv[ids];xmin,ymin=np.maximum(np.floor(t.min(0)).astype(int),0);xmax,ymax=np.minimum(np.ceil(t.max(0)).astype(int),[w-1,h-1])
  den=(t[1,1]-t[2,1])*(t[0,0]-t[2,0])+(t[2,0]-t[1,0])*(t[0,1]-t[2,1])
  if abs(den)<1e-7:continue
  yy,xx=np.mgrid[ymin:ymax+1,xmin:xmax+1];b0=((t[1,1]-t[2,1])*(xx-t[2,0])+(t[2,0]-t[1,0])*(yy-t[2,1]))/den;b1=((t[2,1]-t[0,1])*(xx-t[2,0])+(t[0,0]-t[2,0])*(yy-t[2,1]))/den;b2=1-b0-b1
  inside=(b0>=-1e-5)&(b1>=-1e-5)&(b2>=-1e-5)
  if not inside.any():continue
  xs,ys=xx[inside],yy[inside];points=b0[inside,None]*p[ids[0]]+b1[inside,None]*p[ids[1]]+b2[inside,None]*p[ids[2]];shade=np.zeros(len(points))
  for g in data['gauges'][panel['seat']]:
   q=points[:,:2]-[g['x'],g['y']];d=np.linalg.norm(q,axis=1)-g['r']*1.045
   shade=np.maximum(shade,.38*np.exp(-np.maximum(d,0)/.0020))
   sd=np.linalg.norm(np.abs(q)-g['r']*.88,axis=1)-.0025
   shade=np.maximum(shade,.28*np.exp(-np.maximum(sd,0)/.0012))
  e=segments[panel['seat']];v=e[:,1]-e[:,0];denom=np.maximum((v*v).sum(1),1e-12)
  for k in range(0,len(points),128):
   q=points[k:k+128,None,:]-e[None,:,0,:];f=np.clip((q*v).sum(2)/denom,0,1);dist=np.sqrt(((q-f[:,:,None]*v)**2).sum(2)).min(1)
   shade[k:k+128]=np.maximum(shade[k:k+128],.36*np.exp(-dist/.0045))
  value=np.rint((1-np.minimum(shade,.42))*255).astype(np.uint8)
  a[ys,xs]=np.minimum(a[ys,xs],value[:,None]);mask[ys,xs]=True
out=root/'public/textures/aircraft/arcus-s/cockpit-contact-panel-v3.png';Image.fromarray(a).save(out,optimize=True)
old=np.asarray(base);changed=(a!=old).any(2)
assert not changed[~mask].any()
print(json.dumps({'output':str(out),'panel_texels':int(mask.sum()),'changed_texels':int(changed.sum()),'dimensions':[w,h],'outside_panels_unchanged':True}))
