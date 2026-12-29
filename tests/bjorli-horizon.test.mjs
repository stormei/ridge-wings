import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {horizonColour,horizonTile} from '../src/scenery/bjorli/bjorli-horizon.js';

test('Bjorli distant albedo grades from dark woods through neutral rock to snow',()=>{
 const colour=h=>horizonColour(new Color3(),h,1080,0,0);
 const woods=colour(720),rock=colour(1400),snow=colour(2100);
 assert.ok(woods.g>woods.b&&woods.g>woods.r);
 assert.ok(rock.g>woods.g&&Math.abs(rock.r-rock.b)<.03);
 assert.ok(snow.b>snow.r&&snow.r>rock.r&&snow.b<1);
 for(const h of [910,1310,1480,1960])assert.ok(Math.abs(colour(h+.1).g-colour(h-.1).g)<.001);
});

test('horizon edge strips face out, inherit colour and leave the DEM and its normals intact',()=>{
 const n=3,stride=n+1,count=stride*stride;
 const xyz=[],colors=[],uv=[],biome=[],indices=[];
 for(let z=0;z<=n;z++)for(let x=0;x<=n;x++){
  const a=x+z*stride;
  xyz.push(100*x,10*x+20*z,100*z);
  colors.push(.2,.2,.2,1);
  uv.push(x/n,z/n);
  biome.push(a);
  if(x<n&&z<n)indices.push(a,a+stride,a+1,a+1,a+stride,a+stride+1);
 }
 const original=xyz.slice(),triangles=indices.slice();
 const g=horizonTile(n,xyz,colors,biome,uv,indices);
 const {position,normal}=g.attributes;
 assert.deepEqual([...position.array.slice(0,count*3)],original);
 assert.deepEqual([...g.index.array.slice(0,triangles.length)],triangles);
 const slope=new Vector3(-.1,1,-.2).normalize();
 for(const a of Object.values(g.attributes))assert.equal(a.count,count+4*n);
 assert.equal(g.index.count,triangles.length+4*n*6);
 for(let i=0;i<position.count;i++){
  assert.ok(Vector3.Distance(Vector3.FromArray(normal.array,i*3),slope)<1e-6);
  if(i<count)continue;
  const j=g.attributes.biome.getX(i);
  assert.equal(position.getX(i),position.getX(j));
  assert.equal(position.getZ(i),position.getZ(j));
  assert.ok(position.getY(i)<position.getY(j));
  assert.equal(g.attributes.color.getW(i),1);
 }
 const point=i=>Vector3.FromArray(position.array,g.index.getX(i)*3);
 for(let i=triangles.length;i<g.index.count;i+=3){
  const a=point(i),b=point(i+1),c=point(i+2);
  const side=Vector3.Cross(b.subtract(a),c.subtract(a));
  assert.ok(side.dot(a.subtract(new Vector3(150,0,150)))>0);
 }
});
