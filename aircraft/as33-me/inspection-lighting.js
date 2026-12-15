import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
import {DataTexture,RGBAFormat,FloatType,EquirectangularReflectionMapping,PMREMGenerator,Vector3} from 'three';

// A daylight hemisphere and muted ground replace the indoor white-box probe.
// The small solar disc is supplied by the shadow-casting directional light;
// this probe carries only broad sky/ground radiance and a soft bright sky lobe.
export function createAS33InspectionEnvironment(renderer){
 const width=256,height=128,data=new Float32Array(width*height*4),sun=new Vector3(-.45,.72,-.52).normalize();
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const phi=(y+.5)/height*Math.PI,theta=(x+.5)/width*2*Math.PI;
  const direction=new Vector3(-Math.sin(phi)*Math.cos(theta),Math.cos(phi),Math.sin(phi)*Math.sin(theta));
  const up=Math.max(0,direction.y),sky=[.54-.26*up,.61-.21*up,.67-.09*up],ground=[.15,.135,.105];
  const horizon=Math.max(0,Math.min(1,(direction.y+.055)/.11));
  const lobe=Math.pow(Math.max(0,direction.dot(sun)),32)*.65;
  const i=(y*width+x)*4;
  for(let k=0;k<3;k++)data[i+k]=(ground[k]*(1-horizon)+sky[k]*horizon+lobe)*1.2;
  data[i+3]=1;
 }
 const texture=new DataTexture(data,width,height,RGBAFormat,FloatType);texture.mapping=EquirectangularReflectionMapping;texture.needsUpdate=true;
 const pmrem=new PMREMGenerator(renderer),target=pmrem.fromEquirectangular(texture);texture.dispose();pmrem.dispose();
 return target;
}

export function configureAS33InspectionKey(light,{detail=true,raking=false,interior=false}={}){
 light.intensity=raking?1.7:0;
 light.color.setRGB(1,.985,.955);
 // The overcast HDR supplies broad illumination; reserve the hard key
 // for deliberate raking inspection so it cannot imprint shadow-map facets.
 // Seat fronts face the opposite direction from the instrument fascia.
 // Illuminate the inspected face rather than casting the rear shell onto it.
 light.position.set(...(interior?(raking?[-3,1.7,1.2]:[-2.8,4.8,1.6]):(raking?[-4,1.5,-2.6]:[-2.8,4.8,-3.8])));
 Object.assign(light.shadow.camera,detail?{left:-.68,right:.68,top:.68,bottom:-.68,near:.1,far:15}:{left:-11,right:11,top:8,bottom:-8,near:.1,far:40});
 // The broad, nearly planar seat pads exposed self-shadow sampling rings.
 // Keep the receiver offset below 1 mm, with a small additional depth bias.
 light.shadow.camera.updateProjectionMatrix();light.shadow.bias=detail?-.00010:-.00002;light.shadow.normalBias=detail?.00025:.001;
}

// Photographed outdoor sky/ground radiance, normalized to a consistent exposure.
export async function createAS33PhotographicEnvironment(renderer){
 try{
  const source=await new HDRLoader().setDataType(FloatType).loadAsync(new URL('./lighting/lythwood_field_1k.hdr',import.meta.url).href);
  source.mapping=EquirectangularReflectionMapping;
  const data=source.image.data,count=source.image.width*Math.floor(source.image.height/2);let sky=0;
  for(let i=0;i<count;i++)sky+=.2126*data[i*4]+.7152*data[i*4+1]+.0722*data[i*4+2];
  const factor=.9/(sky/count);
  for(let i=0;i<data.length;i+=4){data[i]*=factor;data[i+1]*=factor;data[i+2]*=factor;}
  source.needsUpdate=true;
  const pmrem=new PMREMGenerator(renderer),target=pmrem.fromEquirectangular(source);source.dispose();pmrem.dispose();return target;
 }catch(error){console.warn('Photographic environment unavailable; using inspection sky.',error);return createAS33InspectionEnvironment(renderer);}
}
