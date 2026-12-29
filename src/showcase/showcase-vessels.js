import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {attachGround} from '../scenery/airfield/ground.js';
import {createFerryDeckCars} from '../scenery/ferry-deck-cars.js';
const origin={lat:62.30,lon:8.10};
export const vesselPoint=(lat,lon,site=origin)=>new THREE.Vector3((lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),.5-(site.elevationM??0),(site.lat-lat)*111320);
export function makeVesselRoute(geometry,site=origin){
 const points=geometry.map(p=>vesselPoint(p.lat,p.lon,site)),lengths=[0];
 for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+points[i].distanceTo(points[i-1]));
 return {points,lengths,length:lengths.at(-1)};
}
function atDistance(route,distance){
 const d=THREE.MathUtils.clamp(distance,0,route.length);let i=1;
 while(i<route.lengths.length-1&&route.lengths[i]<d)i++;
 return route.points[i-1].clone().lerp(route.points[i],(d-route.lengths[i-1])/(route.lengths[i]-route.lengths[i-1]));
}
export function vesselPose(route,seconds,crossingSeconds,phase=0){
 const hold=60,leg=crossingSeconds+hold,clock=((seconds+phase*leg*2)%(leg*2)+leg*2)%(leg*2);
 const reverse=clock>=leg,t=clock%leg;
 const u=THREE.MathUtils.clamp((t-hold)/crossingSeconds,0,1);
 // Constant-speed passage, slowing over the final/first 5% of each leg.
 const ramp=.05;
 const travel=u<ramp?u*u/(2*ramp):u>1-ramp?1-ramp-(1-u)*(1-u)/(2*ramp):u-ramp/2;
 const fraction=travel/(1-ramp),d=(reverse?1-fraction:fraction)*route.length;
 const position=atDistance(route,d),ahead=atDistance(route,d+(reverse?-25:25)),behind=atDistance(route,d+(reverse?25:-25));
 const direction=ahead.sub(behind).normalize();
 const speedFactor=t<=hold?0:Math.min(1,u/ramp,(1-u)/ramp);
 return {position,heading:Math.atan2(direction.x,direction.z),moving:t>hold&&u<1,speedFactor,distance:d,travelSign:reverse?-1:1};
}
export function createFerry(length=84){
 const root=new THREE.Group(),parts=new Map();
 const materials=[0xedece5,0x253b48,0x565b5b,0x182b35,0xc67d32].map(color=>new THREE.MeshStandardMaterial({color,roughness:.65,metalness:.12}));
 const add=(geometry,material,x=0,y=0,z=0)=>{geometry.translate(x,y,z);if(!parts.has(material))parts.set(material,[]);parts.get(material).push(geometry);};
 const box=(w,h,d,x,y,z,m=0)=>add(new THREE.BoxGeometry(w,h,d),m,x,y,z);
 // Original double-ended coastal car ferry, not a specific operator's vessel.
 const contour=[[-5,-42],[5,-42],[8,-32],[8,32],[5,42],[-5,42],[-8,32],[-8,-32]],pos=[],idx=[];
 for(const [y,s] of [[-1.3,.75],[.7,1],[3,1]])for(const [x,z] of contour)pos.push(x*s,y,z);
 for(let k=0;k<2;k++)for(let j=0;j<8;j++){const a=k*8+j,b=k*8+(j+1)%8;idx.push(a,a+8,b,b,a+8,b+8);}
 const hull=new THREE.BufferGeometry();hull.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));hull.setIndex(idx);hull.computeVertexNormals();add(hull,1);
 box(15.6,.3,65,0,3,0,2);
 for(const s of [-1,1]){
  box(2.5,3.2,48,s*6.2,4.65,0);box(.18,.25,68,s*7.6,4.1,0);
  for(let z=-30;z<=30;z+=5)box(.14,1.1,.14,s*7.6,3.7,z,2);
  box(10,.3,9,0,3.15,s*36,2);
  box(2,1.2,5,s*6,6.8,14,4);
  for(let z=-20;z<=20;z+=3)box(.06,1,1.8,s*7.48,5.15,z,3);
 }
 box(15,1,17,0,7,0);box(7,3,8,0,9,0);box(8,.3,9,0,10.65,0);
 for(const z of [-4.02,4.02])box(6.4,1.3,.07,0,9.35,z,3);
 for(const x of [-3.52,3.52])box(.07,1.3,6.8,x,9.35,0,3);
 box(.22,4,.22,0,12.7,0,2);box(4,.15,.15,0,13.4,0);
 for(let i=0;i<8;i++){const x=i%2?2:-2,z=-22+Math.floor(i/2)*12;box(1.8,1.2,4,x,3.8,z,i%3===0?1:0);box(1.55,.65,2,x,4.55,z,3);}
 for(const [m,geometries] of parts){const flat=geometries.map(g=>{const f=g.index?g.toNonIndexed():g;f.deleteAttribute('uv');return f;});const merged=mergeGeometries(flat);const mesh=new THREE.Mesh(merged,materials[m]);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);new Set([...geometries,...flat]).forEach(g=>g.dispose());}
 root.scale.setScalar(length/84);return root;
}
// Original generic coastal passenger ship; no operator branding or asset downloads.
export function createCoastalShip(){
 const root=new THREE.Group();root.name='Coastal passenger ship · 112 m';
 const groups=[[],[],[]],materials=[0x263b49,0xf1eee5,0x344e5d].map(color=>new THREE.MeshStandardMaterial({color,roughness:.58,metalness:.15}));
 const box=(x,y,z,w,h,d,m)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);groups[m].push(g);};
 const outline=new THREE.Shape();outline.moveTo(-8,-56);outline.lineTo(8,-56);outline.lineTo(10,-43);outline.lineTo(10,33);outline.quadraticCurveTo(8,48,0,56);outline.quadraticCurveTo(-8,48,-10,33);outline.lineTo(-10,-43);outline.closePath();
 const hull=new THREE.ExtrudeGeometry(outline,{depth:5,bevelEnabled:false,curveSegments:6});hull.rotateX(Math.PI/2);hull.translate(0,4,0);groups[0].push(hull);
 for(let deck=0;deck<3;deck++){
  const y=5.5+deck*2.7;box(0,y,-5-deck*3,18-deck*2,2.6,82-deck*12,1);
  for(const side of [-1,1])for(let z=-36+deck*3;z<27-deck*3;z+=3.2)box(side*(9-deck+.025),y+.3,z,.06,1.05,1.9,2);
 }
 box(0,14,17,13,2.5,8,1);box(0,14.4,21.05,11,1,.08,2);
 box(0,14,-20,5,5,6,0);box(0,17,16,.25,4,.25,1);
 for(let m=0;m<groups.length;m++){
  const flat=groups[m].map(g=>{const f=g.index?g.toNonIndexed():g;f.deleteAttribute('uv');return f;});
  const mesh=new THREE.Mesh(mergeGeometries(flat),materials[m]);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
  new Set([...groups[m],...flat]).forEach(g=>g.dispose());
 }
 return root;
}
// Positions in the imported meshes are in metres in the ferry's local frame.
function finishVestrefjord(model){
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  mesh.castShadow=mesh.receiveShadow=true;
  let m=mesh.material;
  if(m.name.startsWith('Marine glazing')){
   const glass=new THREE.MeshPhysicalMaterial();
   glass.name=m.name;
   glass.color.copy(m.color);
   glass.side=m.side;
   glass.metalness=0;
   glass.roughness=.095;
   glass.ior=1.52;
   glass.clearcoat=.9;
   glass.clearcoatRoughness=.065;
   glass.color.multiplyScalar(.38);
   mesh.material=glass;
   m.dispose();
   return;
  }
  if(m.name==='Window seals')m.roughness=.87;
  if(m.name==='Galvanized fittings'){m.metalness=.83;m.roughness=.38;}
  const hull=m.name.startsWith('Hull');
  const deck=m.name.startsWith('Vehicle deck');
  const paint=m.name.startsWith('Porcelain')||m.name.startsWith('Signal red');
  if(!hull&&!deck&&!paint)return;
  if(paint||hull){
   const enamel=new THREE.MeshPhysicalMaterial({
    name:m.name,color:m.color,side:m.side,metalness:0,clearcoat:hull?.32:.23,
    clearcoatRoughness:hull?.22:.31
   });
   mesh.material=enamel;m.dispose();m=enamel;
  }
  m.roughness=deck?.91:hull?.39:.36;
  m.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 ferryPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n ferryPosition=position;');
   shader.fragmentShader='varying vec3 ferryPosition;\n'+shader.fragmentShader
    .replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p=ferryPosition;
     float streak=.5+.5*sin(p.z*1.42+sin(p.z*.83)+p.x*.36+p.y*.12);
     float detail=1.-smoothstep(.18,1.1,fwidth(p.z)+fwidth(p.x));
     float wear=streak*detail;
     ${deck?'float lanes=exp(-pow((abs(p.x)-2.8)/1.25,2.)); diffuseColor.rgb*=.92+.08*wear-.13*lanes;':
        hull?'float wet=1.-smoothstep(.08,.95,p.y+.12*wear); diffuseColor.rgb*=.96+.04*wear-.33*wet;':
        'diffuseColor.rgb*=1.-.065*wear*(1.-smoothstep(3.,12.,p.y));'}`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
     roughnessFactor=clamp(roughnessFactor+.07*(wear-.5)${hull?'-.19*wet':''},.08,1.);`);
  };
  m.customProgramCacheKey=()=>deck?'ferry-deck':hull?'ferry-hull':'ferry-paint';
 });
}
async function applyFerryOcclusion(model,signal){
 const response=await fetch('/models/watercraft/mf-vestrefjord.ao.gz',{signal});
 if(!response.ok)throw Error('Ferry ambient occlusion unavailable');
 let bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes[0]===31&&bytes[1]===139){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  bytes=new Uint8Array(await new Response(stream).arrayBuffer());
 }
 if(bytes.length!==38*46*188*4)throw Error('Invalid ferry occlusion volume');
 const volume=new THREE.Data3DTexture(bytes,38,46,188);
 volume.format=THREE.RGBAFormat;
 volume.minFilter=volume.magFilter=THREE.LinearFilter;volume.needsUpdate=true;
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const m=mesh.material,finish=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey();
  m.onBeforeCompile=(shader,renderer)=>{
   finish(shader,renderer);
   shader.uniforms.ferryVisibility={value:volume};
   shader.vertexShader='varying vec3 ferryAoUVW,ferryAoNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    ferryAoNormal=normal;
    ferryAoUVW=(position+.49*normal-vec3(-11.,-5.,-56.))/(.6*vec3(38.,46.,188.));`);
   shader.fragmentShader='uniform highp sampler3D ferryVisibility; varying vec3 ferryAoUVW,ferryAoNormal;\n'+shader.fragmentShader.replace('#include <aomap_fragment>',`#include <aomap_fragment>
    vec4 visibility=texture(ferryVisibility,ferryAoUVW);
    float access=clamp(visibility.r+2.*dot(visibility.gba-.5,normalize(ferryAoNormal)),0.,1.);
    reflectedLight.indirectDiffuse*=mix(.28,1.,access);
    reflectedLight.indirectSpecular*=mix(.52,1.,access);`);
  };
  m.customProgramCacheKey=()=>key+'-volume-ao';
 });
 return volume;
}

function ferryWaterShadow(){
 const material=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{offset:{value:new THREE.Vector2()}},
  vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform vec2 offset;
   float footprint(vec2 q,vec2 halfSize,float softness){
    vec2 d=abs(q)-halfSize+4.;
    float distanceToEdge=length(max(d,0.))+min(max(d.x,d.y),0.)-4.;
    return 1.-smoothstep(-1.,softness,distanceToEdge);
   }
   void main(){
    float hull=footprint(p-offset*2.,vec2(8.5,51.),2.);
    float house=footprint(p-offset*9.,vec2(8.,32.),4.);
    float bridge=footprint(p-offset*14.,vec2(7.,14.),5.);
    float alpha=max(hull*.38,max(house*.29,bridge*.22));
    if(alpha<.005)discard;
    gl_FragColor=vec4(.009,.027,.036,alpha);
    #include <colorspace_fragment>
   }`});
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(195,280),material);
 shadow.name='Waterline shadow';shadow.rotation.x=-Math.PI/2;shadow.position.y=.07;shadow.renderOrder=2;
 return shadow;
}

export function createVesselWake(length,width){
 const material=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,lights:true,
  uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.lights,{
   time:{value:0},strength:{value:1},span:{value:new THREE.Vector2(width,length)}
  }]),
  vertexShader:`varying vec2 v;
   varying vec3 sideView,aftView,upView,toEye;
   void main(){
    v=uv;
    sideView=normalize(modelViewMatrix[0].xyz);
    aftView=normalize(modelViewMatrix[1].xyz);
    upView=normalize(modelViewMatrix[2].xyz);
    vec4 eye=modelViewMatrix*vec4(position,1.);
    toEye=-eye.xyz;
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:`varying vec2 v;varying vec3 sideView,aftView,upView,toEye;
   uniform float time,strength;uniform vec2 span;
   uniform vec3 ambientLightColor;
   #if NUM_DIR_LIGHTS > 0
    struct DirectionalLight{vec3 direction;vec3 color;};
    uniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];
   #endif
   float hash(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
   void main(){
    float age=v.y;
    float trail=age*span.y,unit=span.y/6.,side=(v.x-.5)*span.x;
    vec2 flow=vec2(side,trail)/unit;
    float speedScale=mix(.3,1.,strength);
    float clock=time*.24*speedScale;
    float broad=noise(flow*vec2(8.,3.)-vec2(0.,clock));
    float offset=(broad-.5)*unit*(.025+.09*age);
    float x=side+offset;
    float radius=abs(x);
    float washWidth=unit*(.045+.12*age);
    float wash=exp(-pow(x/washWidth,2.))*exp(-age*4.);
    float jet=exp(-pow((radius-.035*unit)/(washWidth*.55),2.))*exp(-age*8.);
    float edge=radius-(unit*.06+trail*.32);
    float envelope=exp(-pow(edge/(unit*.055+trail*.095),2.));
    // Divergent crests and curved transverse waves travel at different rates.
    float phase=edge/unit*65.+broad*1.4-clock*2.6;
    float crossPhase=(flow.y+flow.x*flow.x/(.35+flow.y)*.7)*31.-clock*3.;
    float crossBand=(1.-smoothstep(.02,.17,radius/(unit+trail)))*exp(-age*3.);
    float crossWave=crossBand*(1.-smoothstep(.6,2.5,fwidth(crossPhase)));
    float crossCrest=pow(.5+.5*cos(crossPhase),6.)*crossWave;
    float resolved=1.-smoothstep(.7,2.8,fwidth(phase));
    float crest=pow(.5+.5*cos(phase),5.)*resolved;
    vec2 bubbles=flow*vec2(45.,31.)+vec2(broad*2.,-clock*2.);
    float grain=mix(noise(bubbles),.5,smoothstep(.3,1.,length(fwidth(bubbles))));
    float foam=clamp((wash*.64+jet*.6+envelope*crest*.27+crossCrest*.13)*(.22+.78*smoothstep(.29,.74,broad*.38+grain*.62)),0.,1.);
    float slope=sin(phase)*envelope*resolved*.19;
    vec3 n=normalize(upView+slope*(sign(x)*sideView-.32*aftView)+aftView*sin(crossPhase)*crossWave*.12);
    vec3 foamLight=vec3(.22)+ambientLightColor;
    float glint=0.;
    #if NUM_DIR_LIGHTS > 0
     for(int i=0;i<NUM_DIR_LIGHTS;i++){
      vec3 l=directionalLights[i].direction;
      foamLight+=directionalLights[i].color*max(dot(n,l),0.)*.45;
      glint+=pow(max(dot(n,normalize(l+normalize(toEye))),0.),52.)*length(directionalLights[i].color)*.6;
     }
    #endif
    float fade=(1.-smoothstep(.54,1.,age))*smoothstep(0.,.006,age)*strength;
    float ripple=envelope*resolved*(.11+.23*crest)+crossCrest*.15;
    float opacity=(foam+ripple)*fade;
    if(opacity<.004)discard;
    vec3 tint=mix(vec3(.042,.13,.16)+glint,foamLight*vec3(.8,.91,.90),foam/max(.001,foam+ripple));
    gl_FragColor=vec4(tint,min(.92,opacity));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`});
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,length,1,length>160?24:1),material);mesh.rotation.x=-Math.PI/2;mesh.position.set(0,.12,-length/2);mesh.renderOrder=3;return mesh;
}
export function createShowcaseVessels(scene,{site=origin,extraBoats=0,waterDemo=false,legacyFerry=false,airportTraffic=false,coastalShip=false,coastalShipCount=1,deferInitialVisibility=false}={}){
 const root=new THREE.Group();root.name='Moldefjord ferry and leisure traffic';root.visible=false;scene.add(root);
 const featured={ferry:null};
 let mainFerry=null;
 const entries=[],resources=new Set(),abort=new AbortController();let disposed=false;
 const track=o=>o.traverse(m=>{if(m.isInstancedMesh)resources.add(m);if(m.geometry)resources.add(m.geometry);if(m.material)for(const a of Array.isArray(m.material)?m.material:[m.material]){resources.add(a);for(const v of Object.values(a))if(v?.isTexture)resources.add(v);}});
 const add=(model,route,crossing,phase,length,mooring=null)=>{
  const group=new THREE.Group();
  if(deferInitialVisibility)group.visible=false;
  const foam=createVesselWake(length*(length>40?6:3.5),length*(length>40?4.8:2.9));
  foam.position.z-=length*.48;
  const shadow=model===mainFerry?ferryWaterShadow():null;
  if(shadow)group.add(shadow);
  group.add(model,foam);foam.visible=!mooring;root.add(group);track(group);
  entries.push({group,model,foam,route,crossing,phase,length,mooring,shadow,baseHeight:model.position.y});
  return group;
 };
 const ready=(async()=>{
  const response=await fetch('/scenery/molde/ferry-routes.json',{signal:abort.signal});if(!response.ok)throw Error('Ferry route data unavailable');
  const data=await response.json();if(disposed)return;
  // Gameplay starts the two Molde services near the town end of their REAL
  // routes. Showcase staging is preserved; no ferry is relocated off-route.
  const moldeVestnesId=16797483;
  let vestrefjord=null;
  try {
   const url=legacyFerry ? '/models/watercraft/mf-vestrefjord.glb' : '/models/watercraft/mf-vestrefjord-r6.glb';
   const response=await fetch(url,{signal:abort.signal});
   if(!response.ok)throw Error('HTTP '+response.status);
   const gltf=await new GLTFLoader().parseAsync(await response.arrayBuffer(),'/models/watercraft/');
   vestrefjord=gltf.scene;
   if(legacyFerry){
    finishVestrefjord(vestrefjord);
    try{resources.add(await applyFerryOcclusion(vestrefjord,abort.signal));}
    catch(error){if(!disposed)console.warn('Ferry ambient occlusion:',error);}
   }else{
    // R6 contains its own PBR materials and packed occlusion. The old
    // material replacements and volume AO apply only to the legacy mesh.
    vestrefjord.traverse(child=>{
     if(child.isMesh)child.castShadow=child.receiveShadow=true;
    });
    vestrefjord.position.y=-.46; // route origin +0.50 m, game sea plane +0.04 m
   }
   resources.add(attachGround(vestrefjord,createFerryDeckCars(!legacyFerry)));
   track(vestrefjord);
   if(disposed){resources.forEach(r=>r.dispose());return;}
  }catch(error){
   if(disposed)return;
   console.warn('MF Vestrefjord unavailable, using procedural ferry',error);
  }
  mainFerry=vestrefjord;
  const mainCrossing=[moldeVestnesId,108.8,2100,waterDemo ? .25 : airportTraffic ? .43 : .15];
  const specs=waterDemo?[mainCrossing]:[mainCrossing,[73267813,60,2400,airportTraffic?.075:.62],[44935360,65,900,.35]];
  for(const [id,length,crossing,phase] of specs){
   const source=data.elements.find(r=>r.id===id);
   if(!source)continue;
   const model=(id===moldeVestnesId&&vestrefjord)||createFerry(length);
   const group=add(model,makeVesselRoute(source.geometry,site),crossing,phase,length);
   if(waterDemo&&id===moldeVestnesId)featured.ferry=group.position;
  }
  if(waterDemo)return;
  if(coastalShip){
   const source=data.elements.find(r=>r.id===16797483);
   if(source){const route=makeVesselRoute(source.geometry,site);
    // Reuse the established water corridor, stopping offshore instead of
    // sending a larger hull into the ferry berth. This is scenic traffic.
    if(route.length>1600){
     const points=[atDistance(route,600),...route.points.filter((_,i)=>route.lengths[i]>600&&route.lengths[i]<route.length-600),atDistance(route,route.length-600)];
     const lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+points[i].distanceTo(points[i-1]));
     const corridor={points,lengths,length:lengths.at(-1)},template=createCoastalShip();
     // Share geometry/materials; stagger the ships along the offshore corridor.
     const fleet=[[112,.29],[120,.05],[132,.17],[144,.41]];
     for(const [length,phase] of fleet.slice(0,Math.max(1,Math.min(4,Math.floor(coastalShipCount))))){
      const ship=template.clone(true);ship.scale.setScalar(length/112);ship.name=`Coastal passenger ship · ${length} m`;
      add(ship,corridor,2200,phase,length);
     }
    }
   }
  }
  const paths=await (await fetch('/scenery/molde/boat-paths.json',{signal:abort.signal})).json();
  if(airportTraffic){const response=await fetch('/scenery/molde/airport-boat-paths.json',{signal:abort.signal});if(!response.ok)throw Error('Airport boat routes unavailable');paths.push(...await response.json());}
  const moorings=await (await fetch('/scenery/molde/harbour-boats.json',{signal:abort.signal})).json();
  // Extra traffic shares validated water-only paths, never random land offsets.
  const trafficCount=paths.length+Math.max(0,Math.min(24,Math.floor(extraBoats)));
  const loader=new GLTFLoader(),names=['boat-speed-a','boat-sail-a','boat-fishing-small'];
  for(let k=0;k<names.length;k++){
   const response=await fetch('/models/watercraft/'+names[k]+'.glb',{signal:abort.signal});
   const gltf=await loader.parseAsync(await response.arrayBuffer(),'/models/watercraft/');track(gltf.scene);
   if(disposed){resources.forEach(r=>r.dispose());return;}
   const bounds=new THREE.Box3().setFromObject(gltf.scene),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3());
   for(let i=k;i<trafficCount+moorings.length;i+=3){const mooring=i>=trafficCount?moorings[i-trafficCount]:null,model=gltf.scene.clone(true),length=k===0?8:k===1?11:10,s=length/size.z;
    model.scale.setScalar(s);model.position.set(-center.x*s,-.18*size.y*s,-center.z*s);
    model.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;o.material.roughness=.6;o.material.metalness=.08;}});
    const route=mooring?null:makeVesselRoute(paths[i%paths.length],site);
    add(model,route,k===0?330:650,i*.073,length,mooring);
   }
  }
 })().catch(e=>{if(!disposed)console.warn('Showcase vessel loading:',e);});
 const sun=scene.children.find(o=>o.isDirectionalLight&&o.castShadow&&o.userData.worldOnly);
 const sunLocal=new THREE.Vector3();
 return {ready,featured,update(seconds,visible,viewer=null){
  root.visible=visible;
  if(!visible)return;
  for(const e of entries){
   const p=e.mooring?{position:vesselPoint(e.mooring.lat,e.mooring.lon,site),heading:e.mooring.heading,moving:false}:vesselPose(e.route,seconds,e.crossing,e.phase);
   e.group.visible=!viewer||p.position.distanceToSquared(viewer)<(e.crossing>800?20000:8000)**2;
   if(!e.group.visible)continue;
   const bob=.035*Math.sin(seconds*.7+e.phase*20);
   e.group.position.copy(p.position);e.group.rotation.y=p.heading;
   e.model.position.y=e.baseHeight+bob;
   e.model.rotation.z=.008*Math.sin(seconds*.55+e.phase*20);
   if(e.shadow&&sun){
    sunLocal.copy(sun.position).sub(sun.target.position).applyAxisAngle(THREE.Object3D.DEFAULT_UP,-p.heading).normalize();
    e.shadow.material.uniforms.offset.value.set(-sunLocal.x,sunLocal.z).divideScalar(Math.max(.24,sunLocal.y));
    e.shadow.visible=sunLocal.y>0;
   }
   e.foam.visible=!!p.moving;
   if(!p.moving)continue;
   const foam=e.foam,geometry=foam.geometry,length=geometry.parameters.height;
   foam.scale.y=.18+.82*p.speedFactor;
   foam.position.z=-length*.5*foam.scale.y-e.length*.48;
   foam.material.uniforms.time.value=seconds;
   foam.material.uniforms.strength.value=p.speedFactor;
   // Trace the travelled channel at each row of the ribbon. Older foam stays
   // in the previous heading through bends instead of swinging with the stern.
   if(geometry.parameters.heightSegments>1&&Math.floor(seconds*5)!==e.trailTick){
    e.trailTick=Math.floor(seconds*5);
    const positions=geometry.attributes.position,rows=geometry.parameters.heightSegments;
    const sin=Math.sin(p.heading),cos=Math.cos(p.heading);
    for(let row=0;row<=rows;row++){
     const age=1-row/rows,astern=age*length*foam.scale.y;
     const d=p.distance-p.travelSign*(astern+e.length*.48);
     const past=atDistance(e.route,d).sub(p.position);
     const lateral=past.x*cos-past.z*sin;
     const forward=past.x*sin+past.z*cos;
     // Across a berth the planned route ends. Let the contracted trail fade
     // straight out instead of folding the strip onto the endpoint.
     const inRoute=d>=0&&d<=e.route.length;
     const y=inRoute?(-forward+foam.position.z)/foam.scale.y:(age-.5)*length;
     for(let edge=0;edge<2;edge++)
      positions.setXY(row*2+edge,(edge-.5)*geometry.parameters.width+(inRoute?lateral:0),y);
    }
    positions.needsUpdate=true;geometry.computeBoundingSphere();
   }
  }
 },dispose(){disposed=true;abort.abort();root.removeFromParent();resources.forEach(r=>r.dispose());}};
}
