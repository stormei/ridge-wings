import test from 'node:test';
import assert from 'node:assert/strict';
import {Shape,Path,Vector2,ShapeGeometry} from 'three';
import {VAGAVATNET_WATER} from '../src/scenery/water/water-data.js';
import {LESJASKOGSVATNET_WATER} from '../src/scenery/bjorli/bjorli-water-data.js';
for(const [name,polygons,vertices,islands] of [['Vågå',[VAGAVATNET_WATER],870,4],['Bjorli',LESJASKOGSVATNET_WATER,6928,38]]){
 test(`${name}: full boundaries, islands and valid triangulation`,()=>{
  assert.equal(polygons.reduce((n,p)=>n+p.outer.length,0),vertices);
  assert.equal(polygons.reduce((n,p)=>n+p.holes.length,0),islands);
  const shapes=polygons.map(p=>{
   for(const r of [p.outer,...p.holes]){assert.ok(r.length>=3);for(const point of r)assert.ok(point.every(Number.isFinite));}
   const s=new Shape(p.outer.map(([x,z])=>new Vector2(x,-z)));
   s.holes=p.holes.map(r=>new Path(r.map(([x,z])=>new Vector2(x,-z))));return s;
  });
  const geometry=new ShapeGeometry(shapes);
  assert.ok(geometry.index.count>0);
  assert.ok([...geometry.attributes.position.array].every(Number.isFinite));
  geometry.dispose();
 });
}
