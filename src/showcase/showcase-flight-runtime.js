import {electricAirframe} from '../../aircraft/as33-me/drive.js';
import {JSBSimSdk} from '@0x62/jsbsim-wasm';
import {wasmModuleUrl,wasmBinaryUrl} from '@0x62/jsbsim-wasm/wasm';
import {ShowcaseFlightDynamics,SHOWCASE_LS8_FILES} from './showcase-flight-dynamics.js';

export async function loadShowcaseFlight(signal,model='ls8'){
 const files=model==='ls8'?SHOWCASE_LS8_FILES:[`${model}.xml`];
 const data=await Promise.all(files.map(async name=>{
  const response=await fetch(`/jsbsim-data/aircraft/${model}/${name}`,{signal});
  if(!response.ok)throw Error(`Showcase aircraft data: ${response.status}`);
  const xml=await response.text();return model==='as33'?electricAirframe(xml):xml;
 }));
 const fdm=await JSBSimSdk.create({moduleUrl:wasmModuleUrl,wasmUrl:wasmBinaryUrl,log:{console:false,stripAnsi:true}});
 try{
  if(signal.aborted)throw Error('Showcase disposed while loading JSBSim');
  files.forEach((name,i)=>fdm.writeDataFile(`aircraft/${model}/${name}`,data[i]));
  fdm.configurePaths({rootDir:'/runtime',aircraftPath:'aircraft',enginePath:'engine',systemsPath:'systems'});fdm.setDt(1/120);
  if(!fdm.loadModel(model))throw Error('Showcase aircraft model failed to load');
  return new ShowcaseFlightDynamics(fdm,{model});
 }catch(error){fdm.destroy();throw error;}
}
