#!/usr/bin/env python3
"""Match shared tile nodes and feather any source-mosaic discrepancies over 100 m."""
import argparse,hashlib,json
from pathlib import Path
import numpy as np
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]/'public/terrain'
def stitch(site):
 folder=ROOT/site;edges={};flags={};metas={};corners={}
 for path in folder.glob('*_*.json'):
  meta=json.loads(path.read_text());a=np.asarray(Image.open(folder/meta['file']));v=a[:,:,0].astype(np.uint16)*256+a[:,:,1];x,y=map(int,meta['id'].split('_'))
  edges[x,y]=[v[0].copy(),v[-1].copy(),v[:,0].copy(),v[:,-1].copy()];flags[x,y]=[a[0,:,2].copy(),a[-1,:,2].copy(),a[:,0,2].copy(),a[:,-1,2].copy()];metas[x,y]=meta
  for key,value,flag in [((x,y),v[0,0],a[0,0,2]),((x+1,y),v[0,-1],a[0,-1,2]),((x,y+1),v[-1,0],a[-1,0,2]),((x+1,y+1),v[-1,-1],a[-1,-1,2])]:corners.setdefault(key,[]).append((int(value),int(flag)))
 targets={key:[v.copy() for v in values] for key,values in edges.items()};target_flags={key:[v.copy() for v in values] for key,values in flags.items()};maximum=0
 for (x,y),values in edges.items():
  for other,a,b in [((x+1,y),3,2),((x,y+1),1,0)]:
   if other not in edges:continue
   original=values[a].astype(float);opposite=edges[other][b].astype(float);maximum=max(maximum,float(abs(original-opposite).max())/10)
   shared=np.rint((original+opposite)/2).astype(np.uint16);shared_flags=np.maximum(flags[x,y][a],flags[other][b])
   targets[x,y][a]=shared.copy();targets[other][b]=shared.copy();target_flags[x,y][a]=shared_flags.copy();target_flags[other][b]=shared_flags.copy()
 for (x,y),values in targets.items():
  for key,positions in [((x,y),[(0,0),(2,0)]),((x+1,y),[(0,-1),(3,0)]),((x,y+1),[(1,0),(2,-1)]),((x+1,y+1),[(1,-1),(3,-1)])]:
   average=round(sum(v for v,f in corners[key])/len(corners[key]));flag=max(f for v,f in corners[key])
   for edge,index in positions:values[edge][index]=average;target_flags[x,y][edge][index]=flag
 changed=0
 for key,target in targets.items():
  meta=metas[key]
  if all(np.array_equal(a,b) for a,b in zip(edges[key],target)) and all(np.array_equal(a,b) for a,b in zip(flags[key],target_flags[key])):continue
  path=folder/meta['file'];rgb=np.array(Image.open(path));original=rgb[:,:,0].astype(np.float32)*256+rgb[:,:,1];v=original.copy();width=10
  for distance in range(width):
   weight=(1-distance/width)**2
   v[distance,:]+=(target[0].astype(float)-original[0,:])*weight
   v[-1-distance,:]+=(target[1].astype(float)-original[-1,:])*weight
   v[:,distance]+=(target[2].astype(float)-original[:,0])*weight
   v[:,-1-distance]+=(target[3].astype(float)-original[:,-1])*weight
  v=np.rint(v).clip(0,65534).astype(np.uint16)
  v[0]=target[0];v[-1]=target[1];v[:,0]=target[2];v[:,-1]=target[3]
  rgb[:,:,0]=v>>8;rgb[:,:,1]=v&255
  rgb[0,:,2]=target_flags[key][0];rgb[-1,:,2]=target_flags[key][1];rgb[:,0,2]=target_flags[key][2];rgb[:,-1,2]=target_flags[key][3]
  Image.fromarray(rgb).save(path,compress_level=6)
  meta.update(sha256=hashlib.sha256(path.read_bytes()).hexdigest(),bytes=path.stat().st_size,
              minM=float((int(v.min())-1000)/10),maxM=float((int(v.max())-1000)/10),edgeBlendM=100,edgeMatching='Shared nodes averaged; discrepancies feathered over 100 m',fallbackSamples=int(np.count_nonzero(rgb[:,:,2])))
  (folder/f'{meta["id"]}.json').write_text(json.dumps(meta,indent=2)+'\n');changed+=1
 print(site,'matched',changed,'tiles; original maximum edge discrepancy',maximum,'m',flush=True)
 manifest_path=folder/'manifest.json'
 if manifest_path.exists():
  manifest=json.loads(manifest_path.read_text());manifest['tiles']=[json.loads((folder/f'{m["id"]}.json').read_text()) for m in manifest['tiles']];manifest['edgeMatching']=dict(blendM=100,originalMaxDifferenceM=maximum);manifest_path.write_text(json.dumps(manifest,indent=2)+'\n')
if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('sites',nargs='+',choices=['voss','starmoen']);args=parser.parse_args()
 for site in args.sites:stitch(site)
