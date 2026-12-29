import test from 'node:test';import assert from 'node:assert/strict';import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import data from '../public/scenery/molde/urban-buildings.json' with {type:'json'};
import detailed from '../public/scenery/molde/city-landmarks.json' with {type:'json'};
import {urbanGeometry,createMoldeUrban,urbanRoofColour} from '../src/scenery/molde/molde-urban.js';
import {urbanAppearance} from '../src/scenery/urban-appearance.js';
const site={lat:62.745594,lon:7.267617};
test('mapped wall colours override inference and building families differ',()=>{
 assert.equal(urbanAppearance({id:1,kind:'house',h:6,colour:'#123456'}).wall.toGammaSpace(true).toHexString().slice(1).toLowerCase(),'123456');
 assert.equal(urbanAppearance({id:1,kind:'garage',h:3}).floors,1);
 assert.ok(urbanAppearance({id:1,kind:'warehouse',h:8}).industry);
 assert.ok(urbanAppearance({id:1,kind:'apartments',h:12}).apartment);
});
test('notched houses have pitched roofs and correctly facing walls without footprint expansion',()=>{
 const xy=[[0,0],[16,0],[16,12],[8,12],[8,10],[0,10]],b={id:1,h:6,estimated:true,home:true,kind:'house',roof:'gabled',p:xy.map(([x,z])=>[site.lon+x/(111320*Math.cos(site.lat*Math.PI/180)),site.lat-z/111320])};
 const g=urbanGeometry(b,site),p=g.attributes.position,n=g.attributes.normal;
 assert.ok(g.boundingBox.max.y>7);assert.ok(g.boundingBox.max.x<=16.2&&g.boundingBox.max.z<=12.2); // 18 cm eaves only
 for(let i=0;i<p.count;i++){assert.ok(Number.isFinite(n.getX(i)));if(Math.abs(p.getZ(i))<.001&&Math.abs(n.getY(i))<.001&&Math.abs(n.getX(i))<.001)assert.ok(n.getZ(i)<0);}
 assert.equal(g.attributes.facadeDetail.count,p.count);g.dispose();
});
test('estimated roofs vary predictably and preserve explicit colours',()=>{
 const colours=new Set(),reds=new Set(['984b3b','a85a43','864437']);let redCount=0;
 for(let id=100000;id<110000;id++){
  const b={id,home:true},hex=urbanRoofColour(b).toGammaSpace(true).toHexString().slice(1).toLowerCase();colours.add(hex);
  assert.equal(hex,urbanRoofColour(b).toGammaSpace(true).toHexString().slice(1).toLowerCase());
  if(reds.has(hex))redCount++;
  assert.ok(!reds.has(urbanRoofColour({...b,home:false}).toGammaSpace(true).toHexString().slice(1).toLowerCase()));
 }
 assert.equal(colours.size,9);assert.ok(redCount>3300&&redCount<4300);
 for(const roofColour of ['red','black','#123456'])assert.equal(urbanRoofColour({id:1,home:true,roofColour}).toGammaSpace(true).toHexString().slice(1).toLowerCase(),({red:'ff0000',black:'000000','#123456':'123456'})[roofColour]);
});
test('urban coverage excludes detailed IDs and all generated geometry is finite',()=>{
 assert.ok(data.buildings.length>10000);assert.equal(new Set(data.buildings.map(b=>b.id)).size,data.buildings.length);
 for(const b of data.buildings){assert.ok(!detailed.buildings.some(d=>d.id===b.id));const g=urbanGeometry(b,site,10);assert.ok(g.attributes.position.count>0,String(b.id));assert.ok([...g.attributes.position.array].every(Number.isFinite),String(b.id));assert.equal(g.attributes.color.count,g.attributes.position.count);g.dispose();}
});
test('city streaming waits for terrain, batches, evicts and disposes',()=>{
 const scene={};let h=null;const urban=createMoldeUrban(scene,site,()=>h),camera=new Vector3(0,100,0);
 urban.update(0,camera);assert.equal((scene.buildingParts?.length??0),0);h=5;
 for(let t=3;t<20;t++)urban.update(t,camera);
 assert.ok((scene.buildingParts?.length??0)>0&&(scene.buildingParts?.length??0)<=17);
 urban.update(30,new Vector3(100000,0,100000));assert.equal((scene.buildingParts?.length??0),0);
 urban.dispose();urban.update(31,camera);assert.equal((scene.buildingParts?.length??0),0);
});
