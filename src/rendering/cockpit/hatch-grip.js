import {FlightStream} from '../../aircraft/flight-geometry.js';
import {trimPart} from './trim-geometry.js';

// Original AC3D round sliding-window grip bounds, converted to glTF:
// (x,y,z) -> (-z,y,x). Select only its disconnected triangles, not the pane.
export function splitHatchGrip(geometry){
 const p=geometry.getAttribute('position'),index=geometry.index;
 const grip=[],pane=[],count=index?index.count:p.count;
 const inside=i=>p.getX(i)>=-.289&&p.getX(i)<=-.270&&p.getY(i)>=.037&&p.getY(i)<=.055&&p.getZ(i)>=-.515&&p.getZ(i)<=-.499;
 for(let i=0;i<count;i+=3){const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);(ids.every(inside)?grip:pane).push(...ids);}
 if(!grip.length||!pane.length)return null;
 const gripGeometry=geometry.clone(),paneGeometry=geometry.clone();
 const Index=p.count>65535?Uint32Array:Uint16Array;
 gripGeometry.groups=[];paneGeometry.groups=[];
 gripGeometry.index=new FlightStream(Index.from(grip),1);
 paneGeometry.index=new FlightStream(Index.from(pane),1);
 return {gripGeometry,paneGeometry};
}

export function addRedHatchGrip(model,environmentMap){
 const pane=model.getObjectByName('canopywindowint');if(!pane||pane.getObjectByName('HATCH_GRIP'))return null;
 const split=splitHatchGrip(pane.geometry);if(!split)return null;
 const old=pane.geometry;pane.geometry=split.paneGeometry;old.dispose();
 return trimPart(pane,'HATCH_GRIP',split.gripGeometry,0xc92c24,{surface:'coated',roughness:.34,clearcoat:.3,clearcoatRoughness:.25,envMap:environmentMap,envMapIntensity:.4});
}
