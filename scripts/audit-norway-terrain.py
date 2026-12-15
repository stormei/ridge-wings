#!/usr/bin/env python3
"""Verify downloaded terrain, node alignment, coverage and encoded elevations."""
import argparse,hashlib,json,math
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
REPORT=ROOT/'reports/norway-terrain-audit.json'
parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--sites',nargs='+',choices=['voss','starmoen'],default=['voss','starmoen']);args=parser.parse_args()
results={}
for site in args.sites:
 folder=ROOT/'public/terrain'/site
 manifest=json.loads((folder/'manifest.json').read_text())
 edges={};fallback=0;total=0;directions=[]
 preview=Image.new('RGB',(1400,1400))
 for meta in manifest['tiles']+[manifest['detail'],manifest['overview']]:
  path=folder/meta['file'];assert hashlib.sha256(path.read_bytes()).hexdigest()==meta['sha256'],path
  a=np.asarray(Image.open(path));assert a.shape==(meta['size'],meta['size'],3),path
  encoded=a[:,:,0].astype(np.uint16)*256+a[:,:,1];assert not np.any(encoded==65535),path
  h=(encoded.astype(np.float32)-1000)/10;assert np.isfinite(h).all() and h.min()>=-100 and h.max()<=3000,path
  if '_' not in meta['id']:continue
  fallback+=int(np.count_nonzero(a[:,:,2]));total+=h.size
  x,y=map(int,meta['id'].split('_'));edges[(x,y)]=(h[0,:],h[-1,:],h[:,0],h[:,-1],a[0,:,2],a[-1,:,2],a[:,0,2],a[:,-1,2])
  small=np.asarray(Image.fromarray(h).resize((100,100),Image.Resampling.BILINEAR));dy,dx=np.gradient(small)
  shade=np.clip((.6-.012*dx+.017*dy)/np.sqrt(1+(dx*.02)**2+(dy*.02)**2),.12,1)
  t=np.clip(small/2200,0,1);rgb=np.stack([65+150*t,100+100*t,65+135*t],axis=2)*shade[:,:,None]
  preview.paste(Image.fromarray(rgb.clip(0,255).astype('uint8')),((x+7)*100,(y+7)*100))
 # Compare shared nodes only where both exports retain Kartverket samples.
 seam=[];all_seams=[]
 for (x,y),edge in edges.items():
  if (x+1,y) in edges:
   other=edges[(x+1,y)];mask=(edge[7]==0)&(other[6]==0);seam.extend(np.abs(edge[3]-other[2])[mask].tolist());all_seams.extend(np.abs(edge[3]-other[2]).tolist())
  if (x,y+1) in edges:
   other=edges[(x,y+1)];mask=(edge[5]==0)&(other[4]==0);seam.extend(np.abs(edge[1]-other[0])[mask].tolist());all_seams.extend(np.abs(edge[1]-other[0]).tolist())
 assert len(edges)==196
 # The same local-coordinate convention is used by the flight runtime.
 for degrees in range(0,360,15):
  radians=math.radians(degrees);east=120000*math.sin(radians);south=-120000*math.cos(radians)
  key=(math.floor(east/20000),math.floor(south/20000));assert key in edges,key
  directions.append(dict(bearing=degrees,eastM=east,southM=south,tile=f'{key[0]}_{key[1]}'))
 source_max=max(seam,default=0);assert source_max<=.11,(site,source_max)
 draw=ImageDraw.Draw(preview);draw.ellipse((100,100,1300,1300),outline='white',width=2);draw.text((20,20),f'{site.upper()} / 280 km square / white circle: 120 km flight radius',fill='white')
 preview.save(ROOT/f'reports/{site}-terrain-coverage.jpg',quality=90)
 results[site]=dict(regionalTiles=len(edges),flightRadiusM=120000,halfExtentM=140000,regionalStepM=10,airfieldStepM=1,
  fallbackSamples=fallback,regionalSamples=total,kartverketPercent=100*(total-fallback)/total,missingSamples=0,
  sharedKartverketEdgeMaxDifferenceM=source_max,sharedAllSourcesEdgeMaxDifferenceM=max(all_seams,default=0),
  bytes=sum(meta['bytes'] for meta in manifest['tiles']+[manifest['detail'],manifest['overview']]),directions=directions)
 print(site,json.dumps({k:v for k,v in results[site].items() if k!='directions'}),flush=True)
REPORT.write_text(json.dumps(results,indent=2)+'\n')
