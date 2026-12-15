#!/usr/bin/env python3
"""Rasterise actual LAS/LAZ RGB into the simulator's east/south axes.
No aerial photo, satellite colour, AI enhancement or terrain shading is added.
Only isolated holes within two 0.25 m cells are filled from neighbouring colours.
"""
import argparse,hashlib,json,math
from pathlib import Path
import numpy as np
import laspy
from PIL import Image
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[1];LAT,LON=60.6381,6.4998
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--input',type=Path,required=True);parser.add_argument('--output',type=Path,required=True)
parser.add_argument('--bounds',type=float,nargs=4,required=True,metavar=('WEST','NORTH','EAST','SOUTH'))
parser.add_argument('--project',required=True);parser.add_argument('--step',type=float,default=.25)
a=parser.parse_args();files=sorted(a.input.rglob('*.laz'))+sorted(a.input.rglob('*.las'));assert files,'No point cloud files'
xmin,zmin,xmax,zmax=a.bounds;w=round((xmax-xmin)/a.step);h=round((zmax-zmin)/a.step)
heights=np.full(w*h,-np.inf,dtype=np.float32);rgb=np.zeros((w*h,3),dtype=np.uint8)
transformer=Transformer.from_crs(25832,4326,always_xy=True)
count=0;used=0;rgb_min=np.full(3,65535);rgb_max=np.zeros(3);encodings=set();records=[]
for path in files:
 with laspy.open(path) as reader:
  source_crs=reader.header.parse_crs();horizontal=source_crs.sub_crs_list[0] if source_crs is not None and source_crs.is_compound else source_crs
  if horizontal is not None and horizontal.to_epsg() not in [None,25832]:raise ValueError(f'Unexpected point CRS: {horizontal}')
  dims=list(reader.header.point_format.dimension_names);assert all(c in dims for c in ['red','green','blue']),f'{path}: RGB missing'
  records.append(dict(file=path.name,points=reader.header.point_count,bytes=path.stat().st_size,sha256=hashlib.sha256(path.read_bytes()).hexdigest()))
  for points in reader.chunk_iterator(1000000):
   colours=np.column_stack((points.red,points.green,points.blue));rgb_min=np.minimum(rgb_min,colours.min(axis=0));rgb_max=np.maximum(rgb_max,colours.max(axis=0))
   if colours.max()<=255:divisor=1
   elif np.all(colours%256==0):divisor=256
   else:divisor=257
   encodings.add(divisor);colours=np.rint(colours.astype(np.float32)/divisor).clip(0,255).astype(np.uint8)
   lon,lat=transformer.transform(np.asarray(points.x),np.asarray(points.y));east=(lon-LON)*111320*math.cos(math.radians(LAT));south=(LAT-lat)*111320
   px=np.floor((east-xmin)/a.step).astype(np.int32);py=np.floor((south-zmin)/a.step).astype(np.int32)
   valid=(px>=0)&(px<w)&(py>=0)&(py<h)&(~np.asarray(points.withheld,dtype=bool))
   ids=py[valid]*w+px[valid];z=np.asarray(points.z,dtype=np.float32)[valid];c=colours[valid]
   # Keep the topmost observed surface in each cell, including roofs/canopy.
   order=np.lexsort((z,ids));ids=ids[order];z=z[order];c=c[order]
   last=np.r_[ids[1:]!=ids[:-1],True] if len(ids) else np.array([],dtype=bool)
   ids=ids[last];z=z[last];c=c[last];take=z>=heights[ids];heights[ids[take]]=z[take];rgb[ids[take]]=c[take]
   count+=len(points);used+=int(valid.sum())
 print(path.name,'rasterised',flush=True)
if used==0:raise ValueError('No valid points fall inside the requested sample bounds')
valid=np.isfinite(heights).reshape(h,w);rgb=rgb.reshape(h,w,3);native=int(valid.sum())
for iteration in range(2):
 sums=np.zeros((h,w,3),dtype=np.uint16);weights=np.zeros((h,w),dtype=np.uint8)
 for dz,dx in [(-1,0),(1,0),(0,-1),(0,1),(-1,-1),(-1,1),(1,-1),(1,1)]:
  sy=slice(max(0,-dz),min(h,h-dz));sx=slice(max(0,-dx),min(w,w-dx));dy=slice(max(0,dz),min(h,h+dz));dsx=slice(max(0,dx),min(w,w+dx))
  mask=valid[sy,sx];sums[dy,dsx]+=rgb[sy,sx].astype(np.uint16)*mask[:,:,None];weights[dy,dsx]+=mask
 fill=(~valid)&(weights>=3);rgb[fill]=np.rint(sums[fill]/weights[fill,None]).astype(np.uint8);valid|=fill
rgba=np.dstack((rgb,valid.astype(np.uint8)*255));a.output.mkdir(parents=True,exist_ok=True)
Image.fromarray(rgba).save(a.output/'texture.png',compress_level=6)
preview=rgb.copy();preview[~valid]=[190,30,150];Image.fromarray(preview).save(a.output/'preview.jpg',quality=96,subsampling=0)
manifest=dict(version=1,project=a.project,source='Kartverket Høydedata image-matching point cloud',license='CC-BY-4.0',attribution='© Kartverket',
 terms='https://www.kartverket.no/api-og-data/vilkar-for-bruk',bounds=dict(west=xmin,north=zmin,east=xmax,south=zmax),stepM=a.step,width=w,height=h,
 pointsRead=count,pointsInBounds=used,nativePixelPercent=100*native/(w*h),filledPixelPercent=100*(valid.sum()-native)/(w*h),missingPixelPercent=100*(~valid).sum()/(w*h),
 rgbMin=rgb_min.tolist(),rgbMax=rgb_max.tolist(),rgbDivisors=sorted(encodings),files=records,
 processing='Topmost RGB point per 0.25 m cell; up to two neighbour-fill passes (0.5 m). No colour enhancement. Missing pixels retain alpha=0; preview shows them magenta. Grid spacing is not an accuracy claim.',
 sha256=hashlib.sha256((a.output/'texture.png').read_bytes()).hexdigest())
(a.output/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps({k:v for k,v in manifest.items() if k not in ['files']},indent=2))
