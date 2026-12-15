// Opt-in comparison: render the real scene at fixed cameras, changing only the terrain grade.
export function createTerrainColourComparison({camera,canvas,grade,sampleHeight,isReady,sourceComparison=false,renderSource=null,lightingComparison=false}){
 const views=sourceComparison?[{name:'Airfield · matching overhead view',eye:[0,0,700],target:[0,1,0]},{name:'Rochecourbe slopes · matching overhead view',eye:[1800,-2500,700],target:[1800,-2499,0]}]:[{name:'Gliding height · 700 m above ground',eye:[0,0,700],target:[1800,-2500,0]},{name:'Close to the ground · 3 m above ground',eye:[-160,60,3],target:[-90,0,0]}];
 const steps=views.flatMap((view,row)=>[{view,value:sourceComparison?1:0,key:`${row}-before`},{view,value:1,key:`${row}-after`}]);
 let index=0,frames=0,since=performance.now(),complete=false,building=false;
 const shots={};
 const exportCanvas=document.createElement('canvas');exportCanvas.width=1440;exportCanvas.height=810;const exportContext=exportCanvas.getContext('2d');
 const style=document.createElement('style');style.textContent='body.terrain-colour-comparison>:not(#game):not(#terrain-colour-panel):not(#terrain-colour-result){display:none!important}#terrain-colour-panel{position:fixed;left:20px;bottom:20px;background:#10252aee;color:#f4f4e9;padding:15px 20px;border-radius:10px;font:15px system-ui;z-index:10000}#terrain-colour-result{position:fixed;inset:0;background:#0b191f;overflow:auto;z-index:10001;padding:12px}#terrain-colour-result img{display:block;width:100%;height:auto}';document.head.append(style);document.body.classList.add('terrain-colour-comparison');
 const panel=document.createElement('aside');panel.id='terrain-colour-panel';panel.textContent='Preparing matching camera views…';document.body.append(panel);
 canvas.dataset.flightBenchmarkState='measuring';camera.fov=55;camera.updateProjectionMatrix();
 async function assemble(){
  const c=document.createElement('canvas');c.width=2000;c.height=1400;const ctx=c.getContext('2d');ctx.fillStyle='#0b191f';ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle='#f1eee6';ctx.font='bold 36px system-ui';ctx.fillText(sourceComparison?'Aubenasson · IGN source colours vs rendered terrain':lightingComparison?'Aubenasson · Photo-preserving terrain lighting':'Aubenasson · Terrain colour adjustment',32,50);ctx.font='22px system-ui';ctx.fillStyle='#b9cecc';ctx.fillText(sourceComparison?'Identical imagery tiles, terrain and cameras · Left bypasses lighting, fog, colour grading and final exposure':lightingComparison?'Same IGN imagery, terrain, camera and weather · Before: additional lighting / exposure · After: preserved photo colours':'Same IGN imagery, terrain, camera, weather and lighting · Only the colour grade and added distance haze change',32,89);
  for(let row=0;row<2;row++){
   const top=125+row*605;ctx.fillStyle='#f1eee6';ctx.font='bold 25px system-ui';ctx.fillText(views[row].name,32,top+25);
   for(let col=0;col<2;col++){
    const x=32+col*984;ctx.fillStyle=col?'#e5c96e':'#c6ded5';ctx.font='bold 22px system-ui';ctx.fillText(sourceComparison?(col?'CURRENT TERRAIN · Full simulator rendering':'IGN SOURCE COLOURS · Unlit terrain projection'):(lightingComparison?(col?'AFTER · Natural IGN photo colours':'BEFORE · Previous terrain lighting'):(col?'AFTER · Warmer ground, less blue haze':'BEFORE · Original cool grade')),x,top+63);
    const img=new Image();img.src=shots[`${row}-${col?'after':'before'}`];await img.decode();
    const w=952,h=500,scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);ctx.drawImage(img,x+(w-img.naturalWidth*scale)/2,top+78+(h-img.naturalHeight*scale)/2,img.naturalWidth*scale,img.naturalHeight*scale);
   }
  }
  ctx.fillStyle='#a9c2be';ctx.font='18px system-ui';ctx.fillText('Imagery © IGN · Licence Ouverte 2.0 · Actual simulator renders · No editing of source photographs',32,1374);
  const result=document.createElement('section');result.id='terrain-colour-result';const img=document.createElement('img');img.id='terrain-colour-comparison-image';img.alt=sourceComparison?'Original IGN image colours projected unlit on the left; current Aubenasson terrain rendering on the right, at the airfield and hillside':'Aubenasson before and after the colour adjustment, from 700 metres and 3 metres above ground';img.src=c.toDataURL('image/jpeg',.96);result.append(img);document.body.append(result);panel.remove();complete=true;canvas.dataset.colourComparison='complete';
 }
 function update(){if(complete||building)return;camera.aspect=16/9;camera.updateProjectionMatrix();const step=steps[index];grade.value=step.value;const [x,z,h]=step.view.eye,[tx,tz,th]=step.view.target;camera.position.set(x,sampleHeight(x,z)+h,z);camera.lookAt(tx,sampleHeight(tx,tz)+th,tz);panel.textContent=`Capturing ${index+1} of 4 · ${step.view.name} · ${step.value?'After':'Before'}`;}
 function afterRender(){
  if(complete||building||!isReady())return;
  if(performance.now()-since<(index%2===0?15000:3500)||++frames<60)return;
  if(sourceComparison&&steps[index].key.endsWith('before'))renderSource();
  exportContext.drawImage(canvas,0,0,1440,810);shots[steps[index].key]=exportCanvas.toDataURL('image/jpeg',.97);index++;frames=0;since=performance.now();
  if(index===steps.length){building=true;grade.value=1;assemble().catch(error=>{panel.textContent=`Comparison failed: ${error.message}`;});}
 }
 return {update,afterRender,get lockTerrain(){return index%2===1;},get held(){return complete||building;}};
}
