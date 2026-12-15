import {CONDITION_SITES} from '../../atmosphere/soaring-condition-data.js';
import {createSoaringWeather} from '../../atmosphere/soaring-weather.js';

const span=18000,size=72,zoom=10;
const tile=(lat,lon,z=zoom)=>({x:(lon+180)/360*2**z,y:(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z});
export function createConditionMap(host){
 host.innerHTML='<h3>Ridge study · selected airfield</h3><p class="condition-map-status" role="status">Loading terrain…</p><canvas width="576" height="576" role="img" aria-label="North-up terrain map showing estimated ridge lift and lee sink"></canvas><p class="condition-map-legend">Gold: rising ridge air · Blue: descending air · Red: sheltered lee</p><p class="condition-map-probe">Click the map to inspect terrain and estimated vertical air speed.</p><small>18 × 18 km · north up · sampled 150 m above terrain. Coarse Mapzen/AWS elevation, not the full in-flight terrain mesh. Same ridge-flow model as flight; no thermals or glider sink rate included. Not real-world flight guidance.</small>';
 const canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d'),status=host.querySelector('[role=status]'),probe=host.querySelector('.condition-map-probe');
 const mapControls=document.createElement('div');
 mapControls.innerHTML='<label>Lift colour opacity <input type="range" min="0" max="100" value="80" aria-label="Lift colour opacity"> <output>80%</output></label><p class="condition-basemap-status" role="status">Loading labelled topographic map…</p><small>Map data: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>, SRTM · Map style: <a href="https://opentopomap.org" target="_blank" rel="noopener">© OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC-BY-SA</a>)</small>';
 canvas.before(mapControls);
 const gridLabel=document.createElement('label');gridLabel.innerHTML='<input type="checkbox" aria-label="Show reference grid"> Show reference grid';mapControls.prepend(gridLabel);
 gridLabel.style.display='block';gridLabel.style.marginBottom='10px';
 const gridToggle=gridLabel.querySelector('input');
 gridToggle.addEventListener('change',()=>{probe.textContent='Click the map to inspect a slope.';draw();});
 const opacity=mapControls.querySelector('input[type=range]'),mapStatus=mapControls.querySelector('[role=status]');
 opacity.addEventListener('input',()=>{mapControls.querySelector('output').textContent=`${opacity.value}%`;draw();});
 let siteId='',settings={},terrain=null,engine=null,abort=null,timer=0,disposed=false,cells=[],basemap=null;
 async function loadBasemap(site,signal){
  const [lat,lon]=site,cos=Math.cos(lat*Math.PI/180),z=12,n=2**z;
  const nw=tile(lat+span/2/111320,lon-span/2/(111320*cos),z),se=tile(lat-span/2/111320,lon+span/2/(111320*cos),z);
  const surface=document.createElement('canvas');surface.width=surface.height=576;const g=surface.getContext('2d');
  const jobs=[];for(let y=Math.floor(nw.y);y<=Math.floor(se.y);y++)for(let x=Math.floor(nw.x);x<=Math.floor(se.x);x++)jobs.push([x,y]);
  const screenY=y=>(.5-(Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI-lat)*111320/span)*576;
  try{
   for(let i=0;i<jobs.length;i+=3)await Promise.all(jobs.slice(i,i+3).map(async([x,y])=>{
    const response=await fetch(`https://a.tile.opentopomap.org/${z}/${x}/${y}.png`,{signal:AbortSignal.any([signal,AbortSignal.timeout(20000)])});if(!response.ok)throw Error('Map unavailable');
    const bitmap=await createImageBitmap(await response.blob());
    const left=(x-nw.x)/(se.x-nw.x)*576,right=(x+1-nw.x)/(se.x-nw.x)*576,top=screenY(y),bottom=screenY(y+1);
    g.drawImage(bitmap,left,top,right-left,bottom-top);bitmap.close();
   }));
   if(signal.aborted||disposed)return;
   basemap=surface;mapStatus.textContent='Topographic map: mountain and place names, roads, water and contours. Set opacity to 0% to read the map without lift colours.';draw();
  }catch(error){if(!signal.aborted&&!disposed)mapStatus.textContent='Labelled map unavailable — showing elevation shading instead. Check your connection or try again later.';}
 }
 async function load(id){
  abort?.abort();abort=new AbortController();const signal=abort.signal;
  terrain=null;engine=null;cells=[];basemap=null;ctx.clearRect(0,0,576,576);status.textContent='Loading local elevation…';probe.textContent='Click the map to inspect a slope.';mapStatus.textContent='Loading labelled topographic map…';
  const site=CONDITION_SITES[id];if(!site){status.textContent='Terrain preview unavailable for this location.';return;}
  void loadBasemap(site,signal);
  const [lat,lon,elevation]=site,cos=Math.cos(lat*Math.PI/180),margin=span/2+1800;
  const nw=tile(lat+margin/111320,lon-margin/(111320*cos)),se=tile(lat-margin/111320,lon+margin/(111320*cos)),tiles=new Map();
  try{
   const jobs=[];for(let y=Math.floor(nw.y);y<=Math.floor(se.y);y++)for(let x=Math.floor(nw.x);x<=Math.floor(se.x);x++)jobs.push([x,y]);
   // Bound concurrency and memory: only this location's nearby DEM tiles.
   for(let i=0;i<jobs.length;i+=3)await Promise.all(jobs.slice(i,i+3).map(async([x,y])=>{
    const response=await fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${zoom}/${x}/${y}.png`,{signal});if(!response.ok)throw Error('Elevation service unavailable');
    const bitmap=await createImageBitmap(await response.blob());const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(bitmap,0,0);bitmap.close();tiles.set(`${x}/${y}`,g.getImageData(0,0,256,256).data);
   }));
   if(signal.aborted||disposed)return;
   terrain=(x,z)=>{const t=tile(lat-z/111320,lon+x/(111320*cos)),ix=Math.floor(t.x),iy=Math.floor(t.y),pixels=tiles.get(`${ix}/${iy}`);if(!pixels)return NaN;
    const px=Math.min(254,(t.x-ix)*255),py=Math.min(254,(t.y-iy)*255),a=Math.floor(px),b=Math.floor(py),fx=px-a,fy=py-b;
    const h=(u,v)=>{const k=(v*256+u)*4;return pixels[k]*256+pixels[k+1]+pixels[k+2]/256-32768-elevation;};
    return (h(a,b)*(1-fx)+h(a+1,b)*fx)*(1-fy)+(h(a,b+1)*(1-fx)+h(a+1,b+1)*fx)*fy;
   };
   engine=createSoaringWeather({height:terrain});draw();
  }catch(error){if(!signal.aborted){status.textContent='Terrain preview unavailable. You can still edit and save conditions.';}}
 }
 function draw(){
  if(disposed)return;
  if(!engine){if(basemap)ctx.drawImage(basemap,0,0);return;}
  const from=Number(settings['wind-direction-setting']??260),speed=Number(settings['wind-speed-setting']??12);
  engine.configure({terrainFlow:settings['terrain-flow-setting']!=='off',windFrom:from,windMps:speed*.514444,ridge:Number(settings['ridge-setting']??100)/100,atmosphere:settings['atmosphere-model']||'fair'});
  ctx.fillStyle='#142c35';ctx.fillRect(0,0,576,576);cells=[];
  if(basemap)ctx.drawImage(basemap,0,0);
  const elevation=CONDITION_SITES[siteId][2];let lifting=0;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
   const x=((i+.5)/size-.5)*span,z=((j+.5)/size-.5)*span,h=terrain(x,z),air=engine.ridgeAt({x,z,y:h+150});cells.push({x,z,h,air});
   const shade=Math.max(.2,Math.min(1,.64-.23*air.gx-.28*air.gz)),heightTone=Math.max(0,Math.min(1,(h+elevation)/2800));
   if(!basemap){ctx.fillStyle=`rgb(${Math.round((75+95*heightTone)*shade)},${Math.round((116+50*heightTone)*shade)},${Math.round((89+70*heightTone)*shade)})`;ctx.fillRect(i*8,j*8,8,8);}
   if(Math.abs(air.ridge)>.15){const alpha=Number(opacity.value)/100*Math.min(1,Math.abs(air.ridge)/2);ctx.fillStyle=air.ridge>0?`rgba(255,195,67,${alpha})`:air.shelter>.45?`rgba(250,90,75,${alpha})`:`rgba(80,148,255,${alpha})`;ctx.fillRect(i*8,j*8,8,8);}
   if(air.ridge>.5)lifting++;
  }
  // Draw above both terrain and lift colours. The dark casing keeps the grid
  // readable on bright windward slopes without washing out the terrain.
  if(gridToggle.checked){ctx.save();
  ctx.beginPath();for(let p=0;p<=576;p+=96){ctx.moveTo(p,0);ctx.lineTo(p,576);ctx.moveTo(0,p);ctx.lineTo(576,p);}
  ctx.strokeStyle='rgba(8,24,34,.65)';ctx.lineWidth=3;ctx.stroke();
  ctx.strokeStyle='rgba(255,255,255,.65)';ctx.lineWidth=1;ctx.stroke();
  ctx.font='bold 12px system-ui';ctx.textBaseline='middle';
  for(let row=0;row<6;row++)for(let col=0;col<6;col++){
   const x=col*96+7,y=row*96+75;
   ctx.fillStyle='rgba(8,24,34,.75)';ctx.fillRect(x-3,y-10,27,20);
   ctx.fillStyle='#fff';ctx.fillText(`${String.fromCharCode(65+col)}${row+1}`,x,y);
  }
  ctx.restore();}
  ctx.fillStyle='#fff';ctx.font='bold 15px system-ui';ctx.strokeStyle='#142c35';ctx.lineWidth=3;
  const label=(text,x,y)=>{ctx.strokeText(text,x,y);ctx.fillText(text,x,y);};
  label('N ↑',16,26);if(gridToggle.checked)label('3 km grid',205,26);
  ctx.beginPath();ctx.arc(288,288,6,0,Math.PI*2);ctx.stroke();ctx.fill();label(siteId.toUpperCase(),300,287);
  const toward=(from+180)*Math.PI/180,dx=Math.sin(toward)*35,dy=-Math.cos(toward)*35;
  ctx.save();ctx.translate(510,65);ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-dx,-dy);ctx.lineTo(dx,dy);ctx.stroke();ctx.translate(dx,dy);ctx.rotate(toward);ctx.beginPath();ctx.moveTo(-7,12);ctx.lineTo(0,0);ctx.lineTo(7,12);ctx.stroke();ctx.restore();
  status.textContent=`Wind FROM ${from}° · ${speed} kt · ${Math.round(lifting/cells.length*100)}% of map exceeds +0.5 m/s ridge air at 150 m AGL. Arrow shows air movement.`;
 }
 canvas.addEventListener('click',event=>{const r=canvas.getBoundingClientRect(),i=Math.min(size-1,Math.floor((event.clientX-r.left)/r.width*size)),j=Math.min(size-1,Math.floor((event.clientY-r.top)/r.height*size)),c=cells[j*size+i];if(!c)return;const reference=`${String.fromCharCode(65+Math.floor(i/12))}${Math.floor(j/12)+1}`;probe.textContent=`${gridToggle.checked?`Grid ${reference} · `:''}Terrain ${Math.round(c.h+CONDITION_SITES[siteId][2])} m MSL · Ridge air ${c.air.ridge>=0?'+':''}${c.air.ridge.toFixed(1)} m/s · ${c.air.shelter>.45?'Sheltered lee: potential sink/turbulence':c.air.ridge>.35?'Promising windward slope':'Weak or descending ridge air'}.`;});
 return {update(next,id){settings=next;if(id!==siteId){siteId=id;load(id);}else{clearTimeout(timer);timer=setTimeout(draw,100);}},dispose(){disposed=true;clearTimeout(timer);abort?.abort();}};
}
