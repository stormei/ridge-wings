import * as THREE from 'three';
import {BJORLI_RUNWAY} from '../scenery/bjorli/bjorli-airfield-layout.js';
import {weatherRunwayPaint} from '../scenery/bjorli/bjorli-pavement.js';
import {createBjorliRunwayMaterial} from '../scenery/runway-surface.js';
import {bjorliVerge} from './bjorli-verge.js';
import {runwayShoulders} from './me-shoulders.js';
import {runwayPavement,runwayPaint} from './runway-pavement.js';
import {createMoldeRunwayMaterial} from '../scenery/runway-surface.js';

export function createRunway(scene,renderer,AIRPORT,selectedLocation,m73,landingPractice=false,prepared){
 const runwayGroup=new THREE.Group();runwayGroup.rotation.y=Math.PI-THREE.MathUtils.degToRad(AIRPORT.headingDeg);if(selectedLocation==='bjorli')runwayGroup.position.set(BJORLI_RUNWAY.centerX,0,BJORLI_RUNWAY.centerZ);scene.add(runwayGroup);
 const runwayMat=selectedLocation==='molde'?createMoldeRunwayMaterial(AIRPORT.widthM,AIRPORT.runwayM,renderer.capabilities.getMaxAnisotropy()):selectedLocation==='bjorli'?createBjorliRunwayMaterial(AIRPORT.widthM,AIRPORT.runwayM,renderer.capabilities.getMaxAnisotropy(),renderer.materials.sceneryLoader,prepared?.runway):new THREE.MeshStandardMaterial({color:0x353b3e,roughness:.94,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});const runway=new THREE.Mesh(runwayPavement(AIRPORT.widthM,AIRPORT.runwayM),runwayMat);runway.rotation.x=-Math.PI/2;runway.receiveShadow=true;runwayGroup.add(runway);
 const shoulders=landingPractice||m73?runwayShoulders(AIRPORT.widthM,AIRPORT.runwayM):null;
 if(shoulders)runwayGroup.add(shoulders);
 const verge=selectedLocation==='bjorli'&&new URLSearchParams(location.search).get('grassdetail')!=='0'
  ?bjorliVerge(runwayGroup,AIRPORT.widthM,AIRPORT.runwayM,m73,prepared?.verge):null;
 const paintMaterial=selectedLocation==='bjorli'?THREE.MeshStandardMaterial:THREE.MeshBasicMaterial;
 const edgeMat=new paintMaterial({color:0xe8e5d7,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
 if(AIRPORT.surface==='grass')runway.visible=false;
 if(selectedLocation!=='molde'&&AIRPORT.surface!=='grass'){
  const markings=new THREE.Mesh(runwayPaint(AIRPORT.widthM,AIRPORT.runwayM),edgeMat);
  if(selectedLocation==='bjorli'){
   weatherRunwayPaint(markings.geometry,edgeMat);
   markings.receiveShadow=true;
  }
  runwayGroup.add(markings);
 }
 return {runwayGroup,runwayMat,verge,dispose(){
  verge?.dispose();
  runwayGroup.removeFromParent();
  for(const mesh of runwayGroup.children)mesh.geometry?.dispose();
  shoulders?.material.dispose();
  runwayMat.dispose();
  edgeMat.dispose();
 }};
}
