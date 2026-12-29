import {Scene} from '@babylonjs/core/scene.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {ArcRotateCamera} from '@babylonjs/core/Cameras/arcRotateCamera.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {CreateLines} from '@babylonjs/core/Meshes/Builders/linesBuilder.js';
import {CreateGround} from '@babylonjs/core/Meshes/Builders/groundBuilder.js';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {withFlightEngine} from '../src/rendering/babylon/flight-engine.js';
import {createAirfieldLayer} from '../src/rendering/babylon/airfield.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {attachGround} from '../src/scenery/airfield/ground.js';
import {createRunway} from '../src/flight/site-runway.js';
import {buildCityLandmark,cityFrame} from '../src/scenery/molde/molde-city-landmarks.js';
import {buildMoldeLandmark,landmarkFrame} from '../src/scenery/molde/molde-landmarks.js';
import {MOLDE_AIRPORT_IDS} from '../src/scenery/molde/molde-airport-buildings.js';
import {imageryUrl} from '../src/scenery/swiss-scenery.js';
import city from '../public/scenery/molde/city-landmarks.json' with {type:'json'};
import airport from '../public/scenery/molde/airport-additions.json' with {type:'json'};
import landmarks from '../public/scenery/molde/landmarks.json' with {type:'json'};

const canvas=document.body.appendChild(document.createElement('canvas'));
canvas.style='display:block;width:100vw;height:100vh;touch-action:none';
const site={lat:62.745594,lon:7.267617};
const page=location.pathname.split('/').at(-1).replace(/(-preview)?\.html$/,'');
const options=new URLSearchParams(location.search);
const engine=await withFlightEngine(canvas,{},engine=>engine);
const scene=new Scene(engine);
scene.useRightHandedSystem=true;
scene.clearColor=new Color4(.61,.74,.82,1);
const camera=new ArcRotateCamera('Review',0,1,180,Vector3.Zero(),scene);
camera.minZ=.1;camera.maxZ=5000;camera.fov=43*Math.PI/180;
camera.lowerRadiusLimit=1;camera.upperRadiusLimit=1800;
camera.wheelDeltaPercentage=.01;camera.attachControl(canvas,true);
const sky=new HemisphericLight('Sky',Vector3.Up(),scene);
sky.groundColor=new Color3(.45,.42,.36);sky.intensity=1.25;
const sun=new DirectionalLight('Sun',new Vector3(.4,-1,-.65).normalize(),scene);
sun.intensity=1.8;
const materials=createMaterialLibrary(scene),renderer={scene,materials,frustum:{intersectsSphere:()=>true},
 capabilities:{getMaxAnisotropy:()=>engine.getCaps().maxAnisotropy}};
const layer=createAirfieldLayer(renderer);
const owner={matrixWorld:{elements:Matrix.Identity().m},airfieldParts:[]};
const add=model=>attachGround(owner,model);
const view=(eye,target)=>{
 camera.setTarget(new Vector3(...target));
 camera.setPosition(new Vector3(...eye));
};
const ground=(size,height,color)=>{
 const mesh=CreateGround('Surroundings',{width:size,height:size},scene);
 mesh.position.y=height;
 mesh.material=new StandardMaterial('Ground',scene);
 mesh.material.diffuseColor=Color3.FromHexString(color).toLinearSpace(true).scale(.3);
 mesh.material.specularColor=Color3.Black();
};
const buildings=[...city.buildings,...airport.buildings];
function cluster(ids,origin){
 for(const b of buildings)if(ids.has(b.id)){
  const f=cityFrame(b,origin);
  add(buildCityLandmark(b,f)).position.set(f.x,0,f.z);
 }
}
const tiles=[];
function aerial(frame,origin){
 const scale=111320*Math.cos(origin.lat*Math.PI/180),lat=origin.lat-frame.z/111320,lon=origin.lon+frame.x/scale;
 const zoom=17,n=2**zoom,tx=Math.floor((lon+180)/360*n),ty=Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n);
 const latAt=y=>Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI;
 for(let y=ty-2;y<=ty+2;y++)for(let x=tx-2;x<=tx+2;x++){
  const x1=(x/n*360-180-lon)*scale,x2=((x+1)/n*360-180-lon)*scale;
  const z1=(lat-latAt(y))*111320,z2=(lat-latAt(y+1))*111320;
  const tile=CreateGround('Ortho',{width:x2-x1,height:z2-z1},scene);
  tile.position.set((x1+x2)/2,-.5,(z1+z2)/2);
  const mat=tile.material=new StandardMaterial('Imagery',scene);
  mat.disableLighting=true;
  mat.emissiveTexture=new Texture(imageryUrl('molde',zoom,x,y),scene,false,false);
  tiles.push(tile);
 }
}
const select=document.querySelector('select'),check=document.querySelector('input');
switch(page){
 case 'molde-airport':{
  cluster(MOLDE_AIRPORT_IDS,site);
  ground(1800,-.2,'#7e8585');
  if(options.has('tower'))view([5,45,290],[-55,8,214]);
  else view([-140,205,265],[-360,4,-65]);
  break;
 }
 case 'molde-landmarks':
  add(buildMoldeLandmark('seilet')).position.x=-65;
  add(buildMoldeLandmark('cathedral')).position.x=65;
  view([135,95,225],[0,20,0]);
  break;
 case 'brunvoll':
  cluster(new Set([182591186,297520245,730652403]),{lat:62.747,lon:7.253});
  ground(600,-.2,'#81877b');
  if(options.has('hq'))view([45,35,65],[0,7,-30]);
  else view([155,175,340],[0,5,50]);
  break;
 case 'molde-waterfront':{
  if(options.has('stadium')){
   cluster(new Set([74887533]),site);
   owner.airfieldParts[0].position.set(0,0,0);
   view([170,130,190],[0,5,0]);
  }else{
   add(buildMoldeLandmark('seilet'));
   view([78,48,125],[0,23,0]);
  }
  ground(1500,-1.1,'#818c89');
  break;
 }
 case 'molde-runway':{
  const {runwayGroup}=createRunway(owner,renderer,{headingDeg:180,widthM:45,runwayM:2220},'molde',false);
  const models=[297520245,183284347].map(id=>{
   const b=buildings.find(b=>b.id===id);
   return add(buildCityLandmark(b,cityFrame(b,site)));
  });
  select.onchange=()=>{
   const n=select.selectedIndex;
   runwayGroup.visible=n<2;
   models.forEach((m,i)=>m.visible=i===n-2);
   if(n<2){const sign=n===0?-1:1;view([35,85,sign*1260],[0,0,sign*975]);}
   else view([160,160,260],[0,5,0]);
  };
  select.onchange();
  break;
 }
 case 'molde-city':
 case 'molde-alignment':{
  const alignment=page==='molde-alignment';
  if(!alignment)city.buildings.forEach((b,i)=>select.add(new Option(b.name,i)));
  let model;
  select.onchange=check.onchange=()=>{
   model?.dispose();
   for(const mesh of tiles.splice(0))mesh.dispose(false,true);
   const b=(alignment?landmarks:city).buildings[select.selectedIndex];
   const f=(alignment?landmarkFrame:cityFrame)(b,site);
   const range=alignment?145:Math.max(f.size.x,f.size.y,80);
   if(alignment){
    model=add(buildMoldeLandmark(f.seilet?'seilet':'cathedral'));
    model.rotation.y=f.yaw;
    if(f.seilet)model.scale.x=f.length/74.7;else model.scale.z=f.length/62;
    model.visible=check.checked;
    const points=f.points.map(p=>new Vector3(p.x-f.x,.3,p.y-f.z));
    const line=CreateLines('Footprint',{points:[...points,points[0]]},scene);
    line.color=new Color3(0,1,1);tiles.push(line);
   }else model=add(buildCityLandmark(b,f));
   if(alignment||check.checked){
    aerial(f,site);
    view([0,range*1.7,.01],[0,0,0]);
   }else view([range*.4,range*.7,range*1.3],[0,8,0]);
  };
  select.onchange();
  break;
 }
}
const mask={layers:{mask:1}};
engine.runRenderLoop(()=>{
 layer.begin();layer.submit(owner,mask);scene.render();
});
addEventListener('resize',()=>engine.resize());
addEventListener('pagehide',()=>{
 engine.stopRenderLoop();
 for(const part of [...owner.airfieldParts])part.dispose();
 layer.dispose();materials.dispose();scene.dispose();engine.dispose();
},{once:true});
