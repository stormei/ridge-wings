import {groundStyle,GroundPart,attachGround} from '../scenery/airfield/ground.js';
import {BJORLI_RUNWAY} from '../scenery/bjorli/bjorli-airfield-layout.js';
import {weatherRunwayPaint} from '../scenery/bjorli/bjorli-pavement.js';
import {createBjorliRunwayMaterial,createMoldeRunwayMaterial} from '../scenery/runway-surface.js';
import {bjorliVerge} from './bjorli-verge.js';
import {enlbGroundClutter} from '../scenery/bjorli/te3-trial.js';
import {runwayShoulders} from './me-shoulders.js';
import {runwayPavement,runwayPaint} from './runway-pavement.js';

export function createRunway(scene,renderer,AIRPORT,selectedLocation,m73,landingPractice=false,prepared){
 const {widthM:width,runwayM:length,headingDeg}=AIRPORT;
 const runwayGroup=new GroundPart();
 runwayGroup.rotation.y=Math.PI-headingDeg*Math.PI/180;
 if(selectedLocation==='bjorli')runwayGroup.position.set(BJORLI_RUNWAY.centerX,0,BJORLI_RUNWAY.centerZ);
 const loader=renderer.materials.sceneryLoader,anisotropy=renderer.capabilities.getMaxAnisotropy();
 const runwayMat=selectedLocation==='molde'?createMoldeRunwayMaterial(width,length,anisotropy,loader):
  selectedLocation==='bjorli'?createBjorliRunwayMaterial(width,length,anisotropy,loader,prepared?.runway):
  groundStyle({color:0x353b3e,roughness:.94,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
 const runway=new GroundPart(runwayPavement(width,length),runwayMat);
 runway.rotation.x=-Math.PI/2;
 runway.receiveShadow=true;
 runwayGroup.add(runway);
 const shoulders=landingPractice||m73?runwayShoulders(width,length,selectedLocation==='bjorli'&&enlbGroundClutter()):null;
 if(shoulders)runwayGroup.add(shoulders);
 const verge=selectedLocation==='bjorli'&&new URLSearchParams(globalThis.location?.search).get('grassdetail')!=='0'
  ?bjorliVerge(runwayGroup,width,length,m73,prepared?.verge):null;
 if(AIRPORT.surface==='grass')runway.visible=false;
 if(selectedLocation!=='molde'&&AIRPORT.surface!=='grass'){
  const edgeMat=groundStyle({unlit:selectedLocation!=='bjorli',color:0xe8e5d7,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  const markings=new GroundPart(runwayPaint(width,length),edgeMat);
  if(selectedLocation==='bjorli'){
   weatherRunwayPaint(markings.geometry,edgeMat);
   markings.receiveShadow=true;
  }
  runwayGroup.add(markings);
 }
 attachGround(scene,runwayGroup);
 return {runwayGroup,runwayMat,verge,dispose(){
  verge?.dispose();
  runwayGroup.dispose();
 }};
}
