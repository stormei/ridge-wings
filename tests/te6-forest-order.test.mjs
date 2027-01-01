import test from 'node:test';
import assert from 'node:assert/strict';
import {sceneryOrder} from '../src/rendering/babylon/forest-order.js';
import {farScanWGSL} from '../src/rendering/babylon/forest-far.js';

test('forest batches follow opaque terrain in ascending LOD regardless of creation order',()=>{
 const item=(uniqueId,forestTier)=>({material:{uniqueId},forestTier,getMesh(){return this;}});
 const sky=item(1),cover=item(80);
 const meshes=[sky,item(3,4),item(10,3),item(14,1),item(19),cover,item(4,1),item(15,2),item(11)];
 const order=sceneryOrder(sky,cover);
 assert.deepEqual(meshes.sort(order).map(m=>m.material.uniqueId),[80,11,19,4,14,15,10,3,1]);
 assert.deepEqual(meshes.slice(1).reverse().sort(sceneryOrder(sky)).map(m=>m.material.uniqueId),[11,19,4,14,15,10,3,1]);
});

test('conservative billboard bounds include all fan corners, centre and flattened quads',()=>{
 const source=farScanWGSL(true);
 assert.ok(source.includes('radius2=.85*diag2+.56*diameter*diameter'));
 assert.ok(source.includes('radius2=.373*(diag2+diameter*diameter)'));
 // Vertical projection is at most hypot(h,D)/1.64. Lateral extent
 // including width and lean is below .743D. Fan depth at a corner
 // is <= max(b*h,a*D)/1.64. The centre has no corner contribution.
 for(const h of [1,4,10,32])for(const width of [.25,2,6,19]){
  for(const d of [350,2400,2850,5000,7000]){
   const t=Math.min(1,Math.max(0,(d-3000)/4000)),D=width*1.356*(1+.55*t*t*(3-2*t));
   for(let i=-100;i<=100;i++){
    const a=Math.sqrt(1-(i/100)**2),b=Math.max(0,i/100);
    const span=Math.max(.01,a*h+b*D);
    const flat=(h*h+2*D*D)*.373;
    assert.ok((D*D+(a*h+b*D)**2)/1.64**2<=flat);
    if(i < -90||d>=2850)continue;
    const corner=(.743*D)**2+(span/1.64)**2+(a*b*(h*h-D*D)/1.64/span)**2;
    const centre=(.033*D)**2+(.0425*span)**2+(.39*h*D/span)**2;
    assert.ok(Math.max(centre,corner)<=.85*(h*h+D*D)+.56*D*D);
   }
  }
 }
});
