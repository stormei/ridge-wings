import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Float32BufferAttribute} from 'three';
import {channelDirections} from '../src/scenery/bjorli/bjorli-flow.js';
import {prepareHydroTile} from '../src/scenery/water/hydro-tile.js';

function flow(t,points,rivers,triangles){
 const g=new BufferGeometry();
 t.after(()=>g.dispose());
 g.setAttribute('position',new Float32BufferAttribute(points.flatMap(([x,z])=>[x,0,z]),3));
 if(triangles)g.setIndex(triangles);
 const tiles=new Map([['0_0',prepareHydroTile({lakes:[],rivers},'0_0')]]);
 const refresh=channelDirections(g,tiles);
 return {...g.attributes,refresh};
}

test('a bend turns the tangent smoothly, a wider main channel leads through a confluence',t=>{
 const bend=flow(t,[[100,30]],[{id:'a',points:[[10,30],[100,30],[100,130]],width:12}]);
 assert(Math.abs(bend.flowDirection.getX(0)-Math.SQRT1_2)<1e-6);
 assert(Math.abs(bend.flowDirection.getY(0)-Math.SQRT1_2)<1e-6);
 const junction=flow(t,[[100,100]],[
  {id:'main',points:[[0,100],[200,100]],width:20},
  {id:'side',points:[[100,0],[100,100]],width:4}
 ]);
 assert(junction.flowDirection.getX(0)>.95);
 assert(junction.flowDirection.getY(0)>0);
});

test('wet triangle continuity extends weak support but leaves a disconnected pool alone',t=>{
 const {flowDirection:f}=flow(t,[[8,46],[8,50],[12,50],[8,54],[8,58],[12,58]],
  [{id:'a',points:[[1,1],[100,1]],width:2}],[0,1,2,3,4,5]);
 assert(f.getX(0)>f.getX(1)&&f.getX(1)>0);
 assert.equal(f.getX(3),0);
});

test('terrain refresh measures downstream grade along the channel and keeps high banks emergent',t=>{
 const {position:p,riverSlope:s,refresh}=flow(t,[[100,50],[100,60],[100,40]],
  [{id:'a',points:[[0,50],[200,50]],width:16}]);
 refresh((x,z)=>10-.01*x+(z<44?4:0));
 assert(Math.abs(s.getX(0)-.01)<1e-6);
 assert.equal(p.getY(0),p.getY(1));
 assert(p.getY(2)<10);
 const version=s.version;
 refresh(x=>10+.01*x);
 assert.equal(s.getX(0),0);
 assert(s.version>version);
 assert(Math.abs(p.getY(0)-11.21)<1e-5);
});
