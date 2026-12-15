import * as THREE from 'three';
const BASE='/scenery/voss-ground-sample/';
export const VOSS_SAMPLE_HALF_EXTENT=10000;
export function sampleUv(east,south){return [(east+10000)/20000,(10000-south)/20000];}
export function createVossGroundSample({camera,canvas,rgbLayer=null,grassDetail=null,sampleHeight,isTerrainReady=()=>true}){
 const loader=new THREE.TextureLoader(),uniforms={vossSampleMode:{value:rgbLayer?4:3},vossSatelliteReady:{value:0},vossMaterialsReady:{value:0}};
 let loaded=0,failed=false;
 const texture=(file,color=false,repeat=false,onLoad=()=>{})=>{
  const t=loader.load(BASE+file,onLoad,undefined,()=>{failed=true;status.textContent='A sample download failed. Select Current to keep comparing the existing scenery.';});
  t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=8;
  if(repeat)t.wrapS=t.wrapT=THREE.RepeatWrapping;
  return {value:t};
 };
 const style=document.createElement('style');style.textContent=`body.voss-ground-comparison>:not(#game):not(#voss-ground-comparison):not(#voss-side-by-side){display:none!important}#voss-ground-comparison{position:fixed;z-index:9999;left:20px;bottom:20px;max-width:590px;padding:16px 20px;background:#10252aee;color:#f4f4e9;border:1px solid #a5b5aa60;border-radius:12px;font:14px system-ui;backdrop-filter:blur(12px)}#voss-ground-comparison h2{font-size:20px;margin:0 0 7px}#voss-ground-comparison p{margin:8px 0;color:#bdcdcb;line-height:1.4}#voss-ground-comparison button{padding:9px 12px;margin:4px 4px 4px 0;background:#294247;color:#fff;border:1px solid #658080;border-radius:6px;cursor:pointer}#voss-ground-comparison button[aria-pressed=true]{background:#dfc46e;color:#152329}#voss-ground-comparison a{color:#cbdcd8}#voss-ground-comparison small{display:block;font-size:11px;line-height:1.5;color:#adc1bf}#voss-ground-comparison output{display:block;margin-top:8px}`;
 document.head.append(style);document.body.classList.add('voss-ground-comparison');
 const panel=document.createElement('aside');panel.id='voss-ground-comparison';panel.innerHTML='<h2>Voss · Ground comparison</h2><p>Same terrain, camera and lighting. Compare the current aerial imagery with and without close-up grass detail. Satellite trials remain available.</p><nav aria-label="Ground imagery"></nav><nav aria-label="Comparison viewpoint"></nav><output>Loading the 20 × 20 km sample…</output><small>2025 satellite mosaic · 10 m/pixel. Surface materials are illustrative.<br>Outside the sample: current imagery. Terrain: © Kartverket.<br><a href="https://www.kartverket.no/" target="_blank" rel="noopener">Contains modified Copernicus Sentinel data (2025), processed by Kartverket</a><br>Powered by <a href="https://polyhaven.com/" target="_blank" rel="noopener">Poly Haven</a> · CC0 ground materials</small>';
 document.body.append(panel);const status=panel.querySelector('output');
 uniforms.vossSatellite=texture('sentinel-2025.jpg',true,false,()=>{uniforms.vossSatelliteReady.value=1;});
 for(const kind of ['grass','rock'])for(const channel of ['color','normal','arm']){
  uniforms[`voss${kind[0].toUpperCase()+kind.slice(1)}${channel[0].toUpperCase()+channel.slice(1)}`]=texture(`${kind}-${channel}.jpg`,channel==='color',true,()=>{loaded++;uniforms.vossMaterialsReady.value=loaded===6?1:0;});
 }
 const modes=rgbLayer?[['Current',0],['Point-cloud colour',4]]:[['Current',0],['Current + grass',3],['Satellite',1],['Satellite + detail',2]];
 for(const [label,value] of modes){const b=document.createElement('button');b.textContent=label;b.type='button';b.setAttribute('aria-pressed',String(value===(rgbLayer?4:3)));b.onclick=()=>{uniforms.vossSampleMode.value=value;for(const child of panel.querySelectorAll('nav:first-of-type button'))child.setAttribute('aria-pressed',String(child===b));};panel.querySelector('nav').append(b);}
 const views=[{name:'Valley',eye:[-1300,-1900,700],target:[1800,1600,80]},{name:'Airfield',eye:[-180,-220,22],target:[140,450,8]},{name:'Grass close-up',eye:[-65,-120,3],target:[-40,-90,0]},{name:'Mountain',eye:[-4400,7400,45],target:[-4300,7200,5]}];
 if(rgbLayer){
  const regional=new URLSearchParams(location.search).get('rgbcloud')==='eidfjord',cx=regional?31241.3623:0,cz=regional?19020.4445:0;
  views[0]={name:regional?'Eidfjord overview':'Airfield overview',eye:[cx,cz,regional?400:700],target:[cx,cz+1,0]};
  views[2]={name:'Ground close-up',eye:[regional?cx-80:-65,regional?cz+80:-120,3],target:[regional?cx-40:-40,regional?cz+110:-90,0]};
  panel.querySelector('h2').textContent='Voss region · Point-cloud colour test';panel.querySelector('p').textContent=regional?'Actual RGB points near Eidfjord, inside the Voss flying region. Compare with the current aerial imagery.':'Actual RGB points around Bømoen. Compare with the current aerial imagery.';
  panel.querySelector('small').innerHTML='Point-cloud RGB rasterised at 25 cm · Small holes filled within 0.5 m.<br>Unfilled pixels show the current imagery. Terrain and point cloud: © Kartverket.<br>Current imagery: Esri, Maxar, Earthstar & GIS User Community.';
 }
 let view=views[0],capture=null,held=false;
 const steps=[{view:views[0],mode:0,id:"gliding-current"},{view:views[0],mode:rgbLayer?4:3,id:"gliding-detail"},{view:views[2],mode:0,id:"ground-current"},{view:views[2],mode:rgbLayer?4:3,id:"ground-detail"}];
 for(const item of (rgbLayer?[views[0],views[2]]:views)){const b=document.createElement('button');b.type='button';b.textContent=item.name;b.setAttribute('aria-pressed',String(item===view));b.onclick=()=>{view=item;for(const child of panel.querySelectorAll('nav:last-of-type button'))child.setAttribute('aria-pressed',String(child===b));};panel.querySelector('nav:last-of-type').append(b);}
 const compare=document.createElement('button');compare.textContent='Show side-by-side';compare.type='button';
 compare.onclick=()=>{capture={index:0,frames:0,since:performance.now(),images:{},previousView:view,previousMode:uniforms.vossSampleMode.value};view=steps[0].view;uniforms.vossSampleMode.value=0;compare.disabled=true;status.textContent='Preparing matching comparison views…';};panel.insertBefore(compare,status);
 async function showComparison(images){
  const c=document.createElement('canvas');c.width=1920;c.height=1280;const ctx=c.getContext('2d');
  ctx.fillStyle='#0b191f';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#f0eee5';ctx.font='bold 34px system-ui';ctx.fillText(rgbLayer?'Voss region · Current imagery vs point-cloud colour':'Voss · Current imagery with and without grass detail',32,48);
  ctx.font='21px system-ui';ctx.fillStyle='#b9cecc';ctx.fillText(rgbLayer?`${rgbLayer.manifest?.project||'Kartverket RGB'} · 25 cm colour raster from actual points · Matching terrain and camera`:'Same aerial imagery, camera and lighting · Close-up CC0 grass colour, normal and roughness maps',32,83);
  const names=rgbLayer?[`Overview · ${views[0].eye[2]} m above ground`,'Near the ground · about 3 m above ground']:['Gliding height · about 700 m above ground','Near the ground · about 3 m above ground'];
  for(let row=0;row<2;row++){
   const y=112+row*558;ctx.fillStyle='#f0eee5';ctx.font='bold 24px system-ui';ctx.fillText(names[row],32,y+30);
   for(let col=0;col<2;col++){
    const key=steps[row*2+col].id,img=new Image();img.src=images[key];await img.decode();
    const x=32+col*944;ctx.font='bold 21px system-ui';ctx.fillStyle=col?'#e5c96e':'#c6ded5';ctx.fillText(col?(rgbLayer?'POINT-CLOUD COLOUR':'CURRENT + GRASS DETAIL'):'CURRENT IMAGERY',x,y+66);
    const scale=Math.min(928/img.naturalWidth,466/img.naturalHeight),w=img.naturalWidth*scale,h=img.naturalHeight*scale;ctx.drawImage(img,x+(928-w)/2,y+80+(466-h)/2,w,h);
   }
  }
  ctx.font='17px system-ui';ctx.fillStyle='#a9c2be';ctx.fillText(rgbLayer?'Point cloud and terrain © Kartverket · Missing pixels retain the current imagery · Current imagery: Esri and contributors':'Terrain © Kartverket · Imagery: Esri, Maxar, Earthstar & GIS User Community · Grass material: Poly Haven CC0',32,1260);
  const combined=c.toDataURL('image/jpeg',.94),overlay=document.createElement('section');overlay.id='voss-side-by-side';overlay.style.cssText='position:fixed;inset:0;z-index:10001;background:#0b191f;overflow:auto;padding:20px;color:#eee;font:15px system-ui';
  const back=document.createElement('button');back.textContent='Back to live comparison';back.style.cssText='padding:10px 15px;margin:0 12px 16px 0;cursor:pointer';back.onclick=()=>{overlay.remove();held=false;};overlay.append(back);
  const download=document.createElement('a');download.textContent='Download comparison image';download.href=combined;download.download=rgbLayer?'voss-rgb-side-by-side.jpg':'voss-grass-side-by-side.jpg';download.style.cssText='color:#e5c96e';overlay.append(download);
  const image=document.createElement('img');image.src=combined;image.alt=rgbLayer?'Current imagery on the left and point-cloud colour on the right, from above and near the ground':'Voss current imagery on the left and the same imagery with grass detail on the right, at gliding height and near the ground';image.style.cssText='display:block;width:100%;max-width:1920px;height:auto';overlay.append(image);document.body.append(overlay);held=true;
  canvas.dataset.vossComparison='complete';
  try{const result=await fetch('/__voss-ground-comparison',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:rgbLayer?'pointcloud-rgb':'current-grass',...images,'side-by-side':combined})});if(!result.ok)throw new Error('Export unavailable');canvas.dataset.vossComparisonSaved='true';}catch(error){console.warn('Comparison is available through the download link',error);}
 }
 function afterRender(){
  if(!capture||(rgbLayer?!rgbLayer.uniforms.vossRgbReady.value:!grassDetail?.uniforms.vossFieldReady.value)||!isTerrainReady()||!uniforms.vossSatelliteReady.value||!uniforms.vossMaterialsReady.value)return;
  if(performance.now()-capture.since<4500||++capture.frames<90)return;
  const step=steps[capture.index];capture.images[step.id]=canvas.toDataURL('image/jpeg',.95);capture.index++;capture.frames=0;capture.since=performance.now();
  if(capture.index<steps.length){view=steps[capture.index].view;uniforms.vossSampleMode.value=steps[capture.index].mode;}
  else{const saved=capture;capture=null;view=saved.previousView;uniforms.vossSampleMode.value=saved.previousMode;compare.disabled=false;showComparison(saved.images);}
 }
 camera.fov=55;camera.updateProjectionMatrix();
 function update(){
  if(rgbLayer)rgbLayer.uniforms.vossRgbEnabled.value=uniforms.vossSampleMode.value===4?1:0;
  if(grassDetail)grassDetail.uniforms.vossFieldEnabled.value=uniforms.vossSampleMode.value===3?1:0;
  const [x,z,h]=view.eye,[tx,tz,th]=view.target;
  camera.position.set(x,sampleHeight(x,z)+h,z);camera.lookAt(tx,sampleHeight(tx,tz)+th,tz);
  canvas.dataset.vossSample=String(uniforms.vossSampleMode.value);canvas.dataset.vossSampleView=view.name;
  const ready=uniforms.vossSatelliteReady.value&&uniforms.vossMaterialsReady.value&&canvas.dataset.terrainLods;
  canvas.dataset.vossSampleReady=String(!!ready);
  if(capture)status.textContent=`Capturing ${capture.index+1} of 4 matching views…`;
  else if(!failed)status.textContent=ready?`${modes.find(m=>m[1]===uniforms.vossSampleMode.value)[0]} · ${view.name} · view held steady`:'Loading satellite and surface materials…';
 }
 return {uniforms,update,afterRender,get held(){return held;}};
}
export function addVossGroundSample(shader,sample){
 Object.assign(shader.uniforms,sample.uniforms);
 shader.fragmentShader=`uniform float vossSampleMode,vossSatelliteReady,vossMaterialsReady;uniform sampler2D vossSatellite,vossGrassColor,vossGrassNormal,vossGrassArm,vossRockColor,vossRockNormal,vossRockArm;\n${shader.fragmentShader}`;
 shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 float vossMask=0.,vossDetail=0.,vossRock=0.;vec3 vossColour=vec3(0.),vossFineNormal=vec3(0.,0.,1.);vec3 vossArm=vec3(1.,.95,0.);
 if(vossSampleMode>.5&&vossSampleMode<2.5&&vossSatelliteReady>.5){
  vec2 vossUv=vec2((vTerrainWorldPosition.x+10000.)/20000.,(10000.-vTerrainWorldPosition.z)/20000.);
  float vossEdge=10000.-max(abs(vTerrainWorldPosition.x),abs(vTerrainWorldPosition.z));vossMask=smoothstep(0.,250.,vossEdge);
  if(vossMask>.001){
   vossColour=texture2D(vossSatellite,vossUv).rgb;
   float vossDistance=length(vViewPosition);float vossFootprint=max(length(dFdx(vTerrainWorldPosition)),length(dFdy(vTerrainWorldPosition)));
   float vossSnow=smoothstep(.3,.65,min(min(vossColour.r,vossColour.g),vossColour.b));
   vossRock=smoothstep(.18,.6,1.-abs(normalize(vGroundNormal).y));
   float vossGreen=smoothstep(.002,.035,vossColour.g-(vossColour.r+vossColour.b)*.5);
   float vossWater=1.-smoothstep(.002,.012,dot(vossColour,vec3(.2126,.7152,.0722)));
   vossDetail=step(1.5,vossSampleMode)*vossMaterialsReady*(1.-smoothstep(150.,950.,vossDistance))*(1.-smoothstep(.5,3.,vossFootprint))*max(vossGreen,vossRock)*(1.-vossSnow)*(1.-vossWater)*vossMask;
   if(vossDetail>.001){
    vec2 vossGrassUv=vTerrainWorldPosition.xz/2.;
    vec3 vossN=abs(normalize(vGroundNormal));
    vec2 vossRockUv=vossN.y>.55?vTerrainWorldPosition.xz/6.:(vossN.x>vossN.z?vTerrainWorldPosition.zy/6.:vTerrainWorldPosition.xy/6.);
    vec3 vossGrain=mix(texture2D(vossGrassColor,vossGrassUv).rgb,texture2D(vossRockColor,vossRockUv).rgb,vossRock);
    float vossLuma=dot(vossGrain,vec3(.2126,.7152,.0722));
    vec3 vossTexture=vossColour*clamp(vossLuma/0.12,.45,1.8);
    vossColour=mix(vossColour,vossTexture,vossDetail*.85);
    vossFineNormal=mix(texture2D(vossGrassNormal,vossGrassUv).rgb,texture2D(vossRockNormal,vossRockUv).rgb,vossRock)*2.-1.;
    vossArm=mix(texture2D(vossGrassArm,vossGrassUv).rgb,texture2D(vossRockArm,vossRockUv).rgb,vossRock);
    vossColour*=mix(1.,mix(.85,1.,vossArm.r),vossDetail);
   }
   diffuseColor.rgb=mix(diffuseColor.rgb,vossColour,vossMask);
  }
 }
 `);
 shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>\n totalEmissiveRadiance=mix(totalEmissiveRadiance,vossColour*.16,vossMask);`);
 shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 vec3 vossT=normalize((viewMatrix*vec4(1.,0.,0.,0.)).xyz),vossB=normalize((viewMatrix*vec4(0.,0.,1.,0.)).xyz);
 normal=normalize(normal+(vossT*vossFineNormal.x+vossB*vossFineNormal.y)*vossDetail*.3*(1.-smoothstep(40.,180.,length(vViewPosition))));`);
 shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,vossArm.g,vossDetail*.7);`);
}
