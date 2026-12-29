import {FlightStream} from '../flight-geometry.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';

import {refineArcusAsiPointer} from './arcus-asi-depth.js';
import {buildArcusPanelSwitches,buildArcusPanelKnobs,buildArcusPanelScrews} from './arcus-panel-hardware.js';
import {instrumentBuilder,buildInstrumentDial,buildInstrumentPointer} from './arcus-asi-reference.js';

// Centres/radii follow source/panel_hardware16.py, converted from Blender to
// host coordinates. These are source visual dimensions, not certified gauges.
const layout=[['ASI',0,.151,.041],['VARIO',.115,.116,.029],['BACKUP_VARIO',-.115,.116,.029],['ALTIMETER',-.059,-.006,.040],['NAV',.060,-.006,.040],['RADIO',.173,-.010,.029],['COMPASS',-.174,-.012,.029]];
export const arcusInstrumentLayout=seat=>layout.map(([kind,x,y,r],i)=>({kind,x,y:y+(seat?.045:-.015),r,id:i,z:seat?1.504:2.834}));
const name=o=>o.userData.simulator_node_name??o.parent?.userData.simulator_node_name??o.name;
export const ARCUS_INSTRUMENT_RECESS=.008; // visual estimate, metres into panel
const v=(x=0,y=0,z=0)=>new Vector3(x,y,z),face=v(0,0,-1);
function cases(gauges,glass=false,seat=0){
 const out=instrumentBuilder();
 for(const g of gauges){
  if(glass){const r=g.r*.943,sag=g.r*.016,N=48,z=g.z-.0142+ARCUS_INSTRUMENT_RECESS;
   for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2,n=t=>v(2*sag/r*Math.cos(t),2*sag/r*Math.sin(t),-1).normalize();out.triangle(v(g.x,g.y,z-sag),v(g.x+r*Math.cos(a),g.y+r*Math.sin(a),z),v(g.x+r*Math.cos(b),g.y+r*Math.sin(b),z),face.clone(),n(a),n(b),[[.5,.5],[.5+.5*Math.cos(a),.5+.5*Math.sin(a)],[.5+.5*Math.cos(b),.5+.5*Math.sin(b)]],[g.id,g.id,g.id]);}
  }else{
   // Narrow rolled lip and shared shoulder normals replace the broad flat
   // annulus. Four profile rings keep the same 1,824 triangles per seat.
   // Mounting foot stays on the panel; lip, lens, dial and needle sit 8 mm deeper.
   // Front analogue rolled lips are slimmer; digital collars are a little
   // squarer. Retain the mounting foot/contact AO, lens seat and inner aperture.
   // These manufactured profiles are visual estimates, not factory dimensions.
   const digital=g.id===4||g.id===5,compass=g.id===6;
   const radii=seat?[1.002,.950]:digital?[.996,.958]:compass?[.984,.947]:[.986,.948];
   const profile=[[g.r*1.045,g.z-.0006],[g.r*radii[0],g.z-.0140+ARCUS_INSTRUMENT_RECESS],[g.r*radii[1],g.z-.0146+ARCUS_INSTRUMENT_RECESS],[g.r*.925,g.z-.0052+ARCUS_INSTRUMENT_RECESS]],N=g.r>.035?48:40;
   const point=(j,a)=>v(g.x+profile[j][0]*Math.cos(a),g.y+profile[j][0]*Math.sin(a),profile[j][1]);
   // Continuous normals across wall/lip/well make the three existing bands
   // read as a small rolled edge rather than a wide machined flat washer.
   const normal=(j,a)=>{const radial=(seat?[1,.60,-.48,-1]:digital?[1,.90,-.20,-1]:[1,.78,-.45,-1])[j],axial=(seat?[-.06,-.80,-.877,-.10]:digital?[-.06,-.44,-.98,-.10]:[-.06,-.63,-.893,-.10])[j];return v(radial*Math.cos(a),radial*Math.sin(a),axial).normalize();};
   for(let j=0;j<3;j++)for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2;out.triangle(point(j,a),point(j,b),point(j+1,b),normal(j,a,j),normal(j,b,j),normal(j+1,b,j),[[i/N,j/3],[(i+1)/N,j/3],[(i+1)/N,(j+1)/3]],[j+1,j+1,j+1]);out.triangle(point(j,a),point(j+1,b),point(j+1,a),normal(j,a,j),normal(j+1,b,j),normal(j+1,a,j),[[i/N,j/3],[(i+1)/N,(j+1)/3],[i/N,(j+1)/3]],[j+1,j+1,j+1]);}
  }
 }
 const geometry=out.geometry(),p=geometry.attributes.position,profile=geometry.attributes.arcusAsiProfile,data=new Float32Array(p.count*4);
 for(let i=0;i<p.count;i++){let nearest=gauges[0],distance=Infinity;for(const g of gauges){const d=(p.getX(i)-g.x)**2+(p.getY(i)-g.y)**2;if(d<distance){distance=d;nearest=g;}}data.set([(p.getX(i)-nearest.x)/nearest.r,(p.getY(i)-nearest.y)/nearest.r,profile.getX(i),nearest.id],i*4);}
 geometry.deleteAttribute('arcusAsiProfile');geometry.setAttribute('arcusInstrumentData',new FlightStream(data,4));return geometry;
}
export function applyArcusInstrumentFinish(mesh){
 if(Array.isArray(mesh.material))return false;const n=name(mesh),m=mesh.material,seat=/REAR/.test(n)?1:0,gauges=arcusInstrumentLayout(seat);let role=null,geometry;
 if(/^PANEL_HARDWARE16_(FRONT|REAR)$/.test(n)){
  if(m.name==='Panel hardware | rolled black bezel'){role='case';geometry=cases(gauges,false,seat);}
  else if(/^Instrument cover \| optical glass/.test(m.name)){role='glass';geometry=cases(gauges,true);}
  else if(m.name==='Panel hardware | countersunk steel'){role='fasteners';geometry=buildArcusPanelScrews(gauges,seat);}
  else if(m.name==='Panel hardware | moulded knob'){role='knobs';geometry=buildArcusPanelKnobs(seat);}
  else if(m.name==='Panel hardware | recessed slots'){role='retired-slots';mesh.visible=false;}
 }else if(/^CONTROLS17_(FRONT|REAR)_PANEL_SWITCHES$/.test(n)){role=m.name==='Controls17 | satin metal'?'switch-metal':'switch-tip';geometry=buildArcusPanelSwitches(seat,role==='switch-tip');}
 else if(/^(FRONT|REAR) \| .+ DIAL$/.test(n)){role='dial';geometry=buildInstrumentDial(mesh.geometry,32,.001+ARCUS_INSTRUMENT_RECESS);}
 else if(/^(FRONT|REAR) \| .*NEEDLE$/.test(n)){role='pointer';geometry=buildInstrumentPointer(mesh,{planeCentre:true});const p=geometry.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)+.0008+ARCUS_INSTRUMENT_RECESS);}
 else if(/^INSTRUMENT27_(FRONT|REAR)_VARIO_LCD$/.test(n)){role='lcd';geometry=mesh.geometry.clone();const p=geometry.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)+.003+ARCUS_INSTRUMENT_RECESS);}
 else if(/^BATCH \| (FRONT|REAR)_COCKPIT \| Panel \| graphite/.test(n))role='panel';
 if(!role)return false;
 const asiDetail=seat===0&&(n==='FRONT | ASI_NEEDLE'||n==='FRONT | ASI DIAL');
 if(role==='pointer'){const original=geometry;geometry=refineArcusAsiPointer(mesh,geometry,{hub:!n.includes('THOUSANDS')});original.dispose();}
 if(geometry){geometry.computeBoundingBox();geometry.computeBoundingSphere();mesh.geometry=geometry;}mesh.material=m.clone();delete mesh.material.userData.arcusRuntimeFinished;
 mesh.userData.arcusInstrumentRole=role;mesh.material.userData.arcusInstrumentRole=role;
 mesh.material.userData.arcusInstrumentLayout=gauges;mesh.material.userData.arcusInstrumentSeat=seat;mesh.material.userData.arcusAsiDetail=asiDetail;mesh.material.userData.arcusPointerDetail=role==='pointer';
 mesh.material.userData.arcusAnalogueDial=role==='dial'&&/^(FRONT|REAR) \| (ASI|ALTIMETER|VARIO|BACKUP_VARIO) DIAL$/.test(n);
 if(role==='pointer'){const c=geometry.userData.arcusAsiContact,dx=c.tip[0]-c.centre[0],dy=c.tip[1]-c.centre[1],length=Math.hypot(dx,dy);mesh.material.userData.arcusNeedleCrown=[c.centre[0],c.centre[1],dx/length,dy/length];}
 return true;
}
function gaugeSelection(layout,point){
 return `vec3 instGauge=vec3(${layout[0].x},${layout[0].y},${layout[0].r});float instDistance=1e5;`+layout.map(g=>`{vec2 delta=${point}.xy-vec2(${g.x.toFixed(6)},${g.y.toFixed(6)});float d=dot(delta,delta);if(d<instDistance){instDistance=d;instGauge=vec3(${g.x.toFixed(6)},${g.y.toFixed(6)},${g.r.toFixed(6)});}}`).join('\n');
}
export function finishArcusInstruments(material){
 const {arcusInstrumentRole:role,arcusInstrumentLayout:gauges,arcusInstrumentSeat:seat}=material.userData;if(!role)return;
 if(role==='case'){material.color.set(.014,.013,.012);material.metalness=seat?.12:.08;material.envMapIntensity=seat?.58:.42;material.roughness=.34;material.specularIntensity=.85;}
 if(role==='dial'&&material.userData.arcusAnalogueDial){material.roughness=.84;material.envMapIntensity=.08;}
 if(role==='knobs'){material.normalScale.set(.20,.20);material.metalness=0;material.envMapIntensity=.42;material.specularIntensity=.48;}
 if(role==='switch-tip'){material.color.set(.74,.70,.61);material.metalness=0;material.roughness=.48;material.envMapIntensity=.35;material.specularIntensity=.45;material.clearcoat=.02;}
 if(role==='pointer'){material.color.set(.72,.73,.68);material.metalness=.02;material.roughness=.42;material.envMapIntensity=.34;material.specularIntensity=.70;}
 if(role==='glass'){material.side=Mesh.FRONTSIDE;material.envMapIntensity=1.20;material.userData.arcusAsiReflection={texture:{value:null},previous:{value:null},blend:{value:1},ready:{value:0}};}
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);shader.vertexShader='varying vec3 vInstrumentPoint,vInstrumentNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvInstrumentPoint=position;vInstrumentNormal=normal;');shader.fragmentShader='varying vec3 vInstrumentPoint,vInstrumentNormal;\n'+shader.fragmentShader;
  if(role==='case'||role==='glass'){
   shader.vertexShader='attribute vec4 arcusInstrumentData;varying vec4 vInstrumentData;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvInstrumentData=arcusInstrumentData;');shader.fragmentShader='varying vec4 vInstrumentData;\n'+shader.fragmentShader;
   if(role==='case')shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float instGasket=smoothstep(${(gauges[0].z-.0020).toFixed(6)},${(gauges[0].z-.0006).toFixed(6)},vInstrumentPoint.z),instWell=step(2.5,vInstrumentData.z);
    float instLip=step(1.5,vInstrumentData.z)*(1.-instWell);
    float asiBarrelSelected=${seat===0?'1.':'0.'};
    float instAnalogueBezel=1.-step(3.5,vInstrumentData.w)+step(5.5,vInstrumentData.w);
    float instDigital=asiBarrelSelected*step(3.5,vInstrumentData.w)*(1.-step(5.5,vInstrumentData.w));
    float instCompass=asiBarrelSelected*step(5.5,vInstrumentData.w);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.010,.0105,.011),instDigital);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.0115,.0105),instCompass);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.019,.018,.017),instLip*.55);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.007,.008),instWell);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.015,.0135),instAnalogueBezel*instLip);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008),instGasket);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0038,.0040,.0042),instWell*asiBarrelSelected);
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.42,mix(.27,.34,asiBarrelSelected),instLip);
    roughnessFactor=mix(roughnessFactor,mix(.58,.46,instLip),instDigital);
    roughnessFactor=mix(roughnessFactor,mix(.48,.38,instLip),instCompass);
    // Analogue gauges in both seats: polished rolled paint catches a narrow neutral highlight;
    // the mounting shoulder remains satin, gasket and deep well stay matte.
    roughnessFactor=mix(roughnessFactor,mix(.36,.22,instLip),instAnalogueBezel);
    roughnessFactor=mix(roughnessFactor,.78,instGasket);roughnessFactor=mix(roughnessFactor,mix(.62,.70,asiBarrelSelected),instWell);
   `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
    reflectedLight.indirectDiffuse*=mix(1.,.78,instWell);
    reflectedLight.indirectSpecular*=mix(1.,.70,instWell*asiBarrelSelected);
   `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=mix(metalnessFactor,.01,instDigital);
    metalnessFactor=mix(metalnessFactor,.04,instCompass);
   `);
   else {
    shader.vertexShader='varying vec3 vInstrumentEye;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvInstrumentEye=transpose(mat3(modelViewMatrix))*(-mvPosition.xyz);');
    shader.fragmentShader='varying vec3 vInstrumentEye;\n'+shader.fragmentShader;
    {const local=material.userData.arcusAsiReflection;shader.uniforms.uAsiLocalReflection=local.texture;shader.uniforms.uAsiLocalReady=local.ready;shader.uniforms.uAsiPreviousReflection=local.previous;shader.uniforms.uAsiReflectionBlend=local.blend;shader.uniforms.uAsiSkyReflection={value:material.envMap?.isCube?material.envMap:null};shader.uniforms.uAsiSkyReady={value:material.envMap?.isCube?1:0};shader.uniforms.uAsiSkyIntensity={value:material.envMapIntensity};shader.uniforms.uAsiSkyFlip={value:material.envMap?.isRenderTarget?1:-1};shader.fragmentShader=`uniform samplerCube uAsiLocalReflection,uAsiPreviousReflection,uAsiSkyReflection;uniform float uAsiLocalReady,uAsiReflectionBlend,uAsiSkyReady,uAsiSkyFlip,uAsiSkyIntensity;
// Front analogue gauges: five nearby radiance rays soften the low-resolution local
// reflection. Convert depth alpha to occupancy before averaging; never blur
// radial depth used by the geometric reprojection.
vec4 asiOpticalTap(samplerCube source,vec3 ray){vec4 c=textureCube(source,ray);return vec4(c.rgb,smoothstep(.005,.25,c.a));}
vec4 asiOpticalFilter(samplerCube source,vec3 ray,float spread){
 vec3 up=abs(ray.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.);
 // Four diagonal taps span roughly one cube texel; keep total radiance weight 1.
 vec3 tangent=normalize(cross(ray,up)),bitangent=normalize(cross(ray,tangent));
 vec3 x=(tangent+bitangent)*spread*.70710678,y=(tangent-bitangent)*spread*.70710678;
 return asiOpticalTap(source,ray)*.4+(asiOpticalTap(source,normalize(ray+x))+asiOpticalTap(source,normalize(ray-x))+asiOpticalTap(source,normalize(ray+y))+asiOpticalTap(source,normalize(ray-y)))*.15;
}
`+shader.fragmentShader;}
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float instLensEdge=smoothstep(.77,.945,length(vInstrumentData.xy));float instLensCloud=smoothstep(.35,.95,length(vInstrumentData.xy));
    roughnessFactor=mix(.045,.075,instLensEdge)+instLensCloud*.003;
    roughnessFactor=mix(roughnessFactor,mix(.035,.065,instLensEdge)+instLensCloud*.003,1.-step(3.5,vInstrumentData.w)+step(5.5,vInstrumentData.w));
   `).replace('diffuseColor.a=min(.75,lensSheetF);',`diffuseColor.a=min(.75,lensSheetF+.001*instLensEdge);`).replace('float lensCos=',`vec3 instLensReflection=reflect(-normalize(vInstrumentEye),normalize(vInstrumentNormal));
     float instCockpitAperture=smoothstep(-.18,.22,instLensReflection.y);
     float lensCos=`).replace('float lensSheetF=',`vec3 instLensIndirect=reflectedLight.indirectSpecular*mix(.12,1.,instCockpitAperture);
     ${`if(uAsiLocalReady>.5){
      vec3 instProbe=vec3(${gauges[0].x.toFixed(6)},${gauges[0].y.toFixed(6)},${(gauges[0].z-.0142+ARCUS_INSTRUMENT_RECESS).toFixed(6)});
      vec3 instOffset=vInstrumentPoint-instProbe,instSampleRay=instLensReflection;
      float instLocalConfidence=1.,instProjectedDepth=0.;
      vec4 cockpit=textureCube(uAsiLocalReflection,instSampleRay);
      // Two bounded depth reprojections anchor frame/seat edges at their real
      // distances instead of treating nearby cockpit parts as infinitely far.
      for(int instStep=0;instStep<2;instStep++){
       if(cockpit.a<=.2501)break;
       float instDepth=(cockpit.a-.25)/.75*2.5,instB=dot(instOffset,instLensReflection);
       float instDiscriminant=instB*instB+instDepth*instDepth-dot(instOffset,instOffset);
       if(instDiscriminant<=0.){instLocalConfidence=0.;break;}
       float instT=-instB+sqrt(instDiscriminant);
       if(instT<=.002){instLocalConfidence=0.;break;}
       instSampleRay=normalize(instOffset+instLensReflection*instT);instProjectedDepth=instDepth;
       cockpit=textureCube(uAsiLocalReflection,instSampleRay);
      }
      // Off-axis gauges share this capture. At a depth discontinuity, retain
      // the established sky/cockpit fallback rather than stretch a near edge.
      if(instProjectedDepth>0.&&cockpit.a>.2501){
       float instMeasuredDepth=(cockpit.a-.25)/.75*2.5;
       float instDepthTolerance=max(.03,instMeasuredDepth*.08);
       instLocalConfidence*=1.-smoothstep(instDepthTolerance,instDepthTolerance*2.,abs(instMeasuredDepth-instProjectedDepth));
      }
      float instOccupancy=smoothstep(.005,.25,cockpit.a);
      {
       float asiOpticalSpread=mix(.012,.022,instLensEdge);
       vec4 asiFiltered=asiOpticalFilter(uAsiLocalReflection,instSampleRay,asiOpticalSpread);
       if(uAsiReflectionBlend<1.)asiFiltered=mix(asiOpticalFilter(uAsiPreviousReflection,instSampleRay,asiOpticalSpread),asiFiltered,uAsiReflectionBlend);
       cockpit.rgb=asiFiltered.rgb;instOccupancy=asiFiltered.a;
      }
      // Both seats: all gauge covers sample the live exterior radiance in the actual world-space
      // reflected direction. The local cube supplies the canopy opening mask;
      // no painted bright patch or aircraft-local horizon can replace it.
      vec3 instOpeningRadiance=reflectedLight.indirectSpecular;
      if(uAsiSkyReady>.5&&instOccupancy<.999){
       vec3 asiSkyRay=transformDirectionByInverseViewMatrix(reflect(-normalize(vViewPosition),normal),viewMatrix);
       asiSkyRay.x*=uAsiSkyFlip;
       // Reuse generated sky mipmaps: one filtered lookup, no new capture
       // or five-tap sky kernel. The nearby cockpit mask stays separate.
       vec3 asiSky=textureCube(uAsiSkyReflection,asiSkyRay,0.5).rgb;
       instOpeningRadiance=asiSky*uAsiSkyIntensity*lensF;
      }
      instLensIndirect=mix(instLensIndirect,instOpeningRadiance*(1.-instOccupancy)+cockpit.rgb*lensF,instLocalConfidence);
     }`}
     float lensSheetF=`).replace('reflectedLight.directSpecular+reflectedLight.indirectSpecular','reflectedLight.directSpecular+instLensIndirect');
   }
  }else if(role==='pointer'&&material.userData.arcusPointerDetail){
   shader.uniforms.uNeedleCrown={value:new Vector4(...material.userData.arcusNeedleCrown)};
   shader.vertexShader='uniform vec4 uNeedleCrown;attribute float arcusAsiProfile;varying float vAsiHub;varying vec3 vNeedleAcross;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAsiHub=arcusAsiProfile;vNeedleAcross=normalMatrix*vec3(-uNeedleCrown.w,uNeedleCrown.z,0.);');
   shader.fragmentShader='uniform vec4 uNeedleCrown;varying float vAsiHub;varying vec3 vNeedleAcross;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat asiNeedleFace=smoothstep(.4,.9,abs(normalize(vInstrumentNormal).z));\ndiffuseColor.rgb*=mix(.58,1.,asiNeedleFace);\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.022,.021,.019),vAsiHub);').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.42,.30,vAsiHub);').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=(1.-vAsiHub)*asiNeedleFace*.18;').replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    // Slight enamel crown changes only the highlight normal, never depth,
    // silhouette, pivot or the physical sun-shadow/contact projection.
    float needleAcross=dot(vInstrumentPoint.xy-uNeedleCrown.xy,vec2(-uNeedleCrown.w,uNeedleCrown.z))/.0011;
    float needleCrown=sign(needleAcross)*smoothstep(.25,.95,abs(needleAcross))*.075;
    normal=normalize(normal+normalize(vNeedleAcross)*needleCrown*asiNeedleFace*(1.-vAsiHub));
   `);
  }else if(role==='dial'){
   shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
    #ifdef USE_MAP
     float instDialEdge=smoothstep(.74,.98,length(vMapUv*2.-1.));
     reflectedLight.indirectDiffuse*=1.-.46*instDialEdge;
    #endif`);
   if(material.userData.arcusAnalogueDial)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    #ifdef USE_MAP
     float asiInk=dot(sampledDiffuseColor.rgb,vec3(.333333));
     roughnessFactor=mix(.84,.74,smoothstep(.035,.45,asiInk));
    #endif`);
  }else if(role==='knobs'){
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=mix(.66,.52,pow(abs(normalize(vInstrumentNormal).z),8.));`).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\nnormal=normalize(mix(normal,nonPerturbedNormal,pow(abs(normalize(vInstrumentNormal).z),12.)));`);
  }else if(role==='switch-metal'){
   shader.vertexShader='attribute float arcusSwitchRole;varying float vSwitchRole;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSwitchRole=arcusSwitchRole;');shader.fragmentShader='varying float vSwitchRole;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.017,.016,.014),step(.5,vSwitchRole));`).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
metalnessFactor*=1.-step(.5,vSwitchRole);`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=mix(.34,.78,step(.5,vSwitchRole));`);
  }else if(role==='fasteners'){
   shader.vertexShader='attribute vec4 arcusFastenerData;varying vec4 vFastenerData;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFastenerData=arcusFastenerData;');shader.fragmentShader='varying vec4 vFastenerData;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 instScrewQ=vFastenerData.xy;float instRadius=vFastenerData.z,instScrewAA=max(length(fwidth(instScrewQ)),.000025);
    float instAngle=vFastenerData.w,instCap=pow(abs(normalize(vInstrumentNormal).z),6.);
    vec2 instSlotQ=mat2(cos(instAngle),-sin(instAngle),sin(instAngle),cos(instAngle))*instScrewQ;
    float instSlot=(1.-smoothstep(instRadius*.095,instRadius*.095+instScrewAA,abs(instSlotQ.y)))*(1.-smoothstep(instRadius*.62,instRadius*.62+instScrewAA,abs(instSlotQ.x)))*instCap;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.05,.055),instSlot*.75);
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.30,.57,instSlot);
   `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec3 instDx=dFdx(-vViewPosition),instDy=dFdy(-vViewPosition),instR1=cross(instDy,normal),instR2=cross(normal,instDx);float instDet=dot(instDx,instR1);
    float instHeight=-.00012*instSlot;normal=normalize(max(abs(instDet),1e-15)*normal-sign(instDet)*(instR1*dFdx(instHeight)+instR2*dFdy(instHeight)));
   `);
  }
 };
 material.customProgramCacheKey=()=>`${key}-arcus-instruments-${role}-${seat}-${material.userData.arcusAsiDetail?'asi-detail':'standard'}-${role==='case'?'bezel-v26':role==='pointer'?'needle-enamel-v23':role==='dial'?'dial-material-v23':role==='glass'?'seat-optics-v28':['knobs','switch-metal','switch-tip'].includes(role)?'hardware-material-v29':'v20'}`;material.needsUpdate=true;
}
export {gaugeSelection as instrumentGaugeSelection};
