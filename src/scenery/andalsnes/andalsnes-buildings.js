import {norwegianGeometry,norwegianEnabled,norwegianMaterial} from '../norwegian-architecture.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {BuildingBatch,paint} from '../buildings.js';
import {createUrbanCells,urbanRoofColour,urbanSlateRoof} from '../molde/molde-urban.js';
import {buildUrbanGeometry} from '../urban-building-geometry.js';

export function offset(site,lon,lat){
 return {x:(lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),z:(site.lat-lat)*111320};
}

export function andalsnesGeometry(b,site,height,models,batch){
 const asset=models[b.id];
 if(!asset)return buildUrbanGeometry(b,site,height,urbanRoofColour(b),urbanSlateRoof(b),null,batch);
 const lon=b.p.reduce((v,p)=>v+p[0],0)/b.p.length;
 const lat=b.p.reduce((v,p)=>v+p[1],0)/b.p.length;
 const origin=offset(site,lon,lat);
 const vertices=asset.v.map(([x,north,z])=>new Vector3(x,z,-north));
 const colors=asset.colors.map(hex=>paint('#'+hex));
 const xyz=[],rgb=[];
 for(const [ia,ib,ic,material] of asset.tri){
  const a=vertices[ia],b=vertices[ib],c=vertices[ic];
  const normal=Vector3.Cross(b.subtract(a),c.subtract(a));
  // Blender panel windings vary between opposite sides of the envelope.
  const facing=Math.abs(normal.y)>.05*normal.length()?normal.y:normal.x*(a.x+b.x+c.x)+normal.z*(a.z+b.z+c.z);
  for(const p of facing<0?[a,c,b]:[a,b,c]){
   xyz.push(origin.x+p.x,height+p.y,origin.z+p.z);
   colors[material].toArray(rgb,rgb.length);
  }
 }
 const streams=(batch??new BuildingBatch()).appendModel(xyz,rgb);
 return batch??streams.finish();
}

export function createTownBuildings(scene,site,sampleHeight,buildings,models){
 const m24=site.icao==='ENLB'&&norwegianEnabled();
 const geometry=(b,site,height,batch)=>m24&&!models[b.id]?
  norwegianGeometry(b,site,height,batch):andalsnesGeometry(b,site,height,models,batch);
 return createUrbanCells(scene,site,sampleHeight,buildings,geometry,'Åndalsnes',undefined,m24?norwegianMaterial():undefined);
}
