import {CONDITION_SITES} from '../atmosphere/soaring-condition-data.js';
import {flightStartPreview,normalizeDropoff,normalizeDropoffHeight} from '../flight/flight-start.js';
import {imageryUrl} from './swiss-scenery.js';

export function createAirfieldDropoff(host,commit){
 const root=document.createElement('section');root.className='dropoff-editor';
 root.innerHTML=`<h2>Glider drop-off</h2><p class="dropoff-hint"></p>
 <div class="dropoff-map"><div class="dropoff-tiles"></div><i class="dropoff-runway" title="Runway centre"></i>
 <button class="dropoff-marker" type="button" aria-label="Glider drop-off position" title="Drag to position, or use the arrow keys"><svg aria-hidden="true" viewBox="0 0 40 40"><path d="M20 2c1 0 2 3 2 7v5l16 5v3l-16-2-1 11 6 3v2l-7-1-7 1v-2l6-3-1-11-16 2v-3l16-5V9c0-4 1-7 2-7z"/></svg></button>
 <div class="dropoff-zoom"><button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button></div><small class="dropoff-credit"></small></div>
 <div class="dropoff-bar"><button type="button" class="dropoff-reset">Reset to runway</button><output class="dropoff-position"></output></div>
 <label>Drop-off height <input type="range" min="500" max="5000" step="100" aria-label="Drop-off height above terrain"><output class="dropoff-height"></output></label>`;
 host.append(root);
 const get=s=>root.querySelector(s),map=get('.dropoff-map'),tiles=get('.dropoff-tiles'),marker=get('.dropoff-marker'),slider=get('input'),buttons=root.querySelectorAll('.dropoff-zoom button');
 let site='',state,level=15,centre={x:0,z:0},point,gesture,locked=false;
 function project(p){
  const [lat,lon]=CONDITION_SITES[site],n=256*2**level;
  const latitude=(lat-p.z/111320)*Math.PI/180;
  return {x:((lon+p.x/(111320*Math.cos(lat*Math.PI/180))+180)/360)*n,y:(1-Math.asinh(Math.tan(latitude))/Math.PI)*n/2};
 }
 function unproject(x,y){
  const [lat,lon]=CONDITION_SITES[site],n=256*2**level;
  return {x:(360*x/n-180-lon)*111320*Math.cos(lat*Math.PI/180),z:(lat-Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI)*111320};
 }
 function draw(){
  if(!site||!map.clientWidth)return;
  const c=project(centre),left=c.x-map.clientWidth/2,top=c.y-map.clientHeight/2;
  const visible=new Set();
  for(let y=Math.floor(top/256);y<=Math.floor((top+map.clientHeight)/256);y++)for(let x=Math.floor(left/256);x<=Math.floor((left+map.clientWidth)/256);x++){
   const key=level+'-'+x+'-'+y;visible.add(key);
   let img=tiles.querySelector('[data-tile="'+key+'"]');
   if(!img){img=new Image();img.alt='';img.draggable=false;img.dataset.tile=key;img.src=imageryUrl(site,level,x,y);tiles.append(img);}
   img.style.transform='translate('+Math.round(x*256-left)+'px,'+Math.round(y*256-top)+'px)';
  }
  for(const img of [...tiles.children])if(!visible.has(img.dataset.tile))img.remove();
  for(const [el,p] of [[marker,point],[get('.dropoff-runway'),{x:0,z:0}]]){
   const pos=project(p);el.style.left=(pos.x-left)+'px';el.style.top=(pos.y-top)+'px';
  }
  buttons[0].disabled=level>=18;buttons[1].disabled=level<=10;
  get('.dropoff-position').textContent=locked?'Fixed challenge start':point.x||point.z?Math.abs(point.x)+' m '+(point.x<0?'W':'E')+' · '+Math.abs(point.z)+' m '+(point.z<0?'N':'S'):'Over the runway';
 }
 function zoom(delta){level=Math.max(10,Math.min(18,level+delta));draw();}
 buttons[0].onclick=()=>zoom(1);buttons[1].onclick=()=>zoom(-1);
 get('.dropoff-reset').onclick=()=>{centre={x:0,z:0};commit({dropoff:null});};
 slider.oninput=()=>commit({'dropoff-height-ft':slider.value});
 map.addEventListener('pointerdown',e=>{
  if(e.button!==0||gesture||e.target.closest('.dropoff-zoom'))return;
  const moving=marker.contains(e.target);if(moving&&locked)return;
  gesture={id:e.pointerId,moving,startX:e.clientX,startY:e.clientY,origin:project(moving?point:centre)};
  map.setPointerCapture(e.pointerId);e.preventDefault();
 });
 function move(e){
  if(gesture?.id!==e.pointerId)return;
  const g=gesture,dx=e.clientX-g.startX,dy=e.clientY-g.startY;
  if(g.moving){
   // Pointer capture continues outside the map. Keep the marker at its
   // visible edge so it can still be grabbed after release at any zoom.
   const c=project(centre),halfW=map.clientWidth/2,halfH=map.clientHeight/2;
   const x=Math.max(c.x-halfW,Math.min(c.x+halfW,g.origin.x+dx));
   const y=Math.max(c.y-halfH,Math.min(c.y+halfH,g.origin.y+dy));
   point=normalizeDropoff(unproject(x,y));
  }else{
   centre=normalizeDropoff(unproject(g.origin.x-dx,g.origin.y-dy));
  }
  draw();
 }
 map.addEventListener('pointermove',move);
 map.addEventListener('pointerup',e=>{if(gesture?.id!==e.pointerId)return;move(e);const moving=gesture.moving;gesture=null;if(moving)commit({dropoff:point});});
 map.addEventListener('pointercancel',()=>{gesture=null;update(state);});
 marker.onkeydown=e=>{const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!delta||locked)return;e.preventDefault();const step=e.shiftKey?100:10;const p=normalizeDropoff({x:point.x+step*delta[0],z:point.z+step*delta[1]});centre=p;commit({dropoff:p});};
 function update(plan){
  state=plan;const s=flightStartPreview(plan.location,plan.mode,plan.aircraft,()=>0,plan.weather.dropoff,plan.weather['dropoff-height-ft']);
  if(site!==plan.location||locked!==s.challenge){site=plan.location;centre={x:s.x,z:s.z};level=15;tiles.replaceChildren();gesture=null;}
  locked=s.challenge;point={x:s.x,z:s.z};marker.disabled=slider.disabled=get('.dropoff-reset').disabled=locked;
  get('.dropoff-hint').textContent=locked?'This challenge sets the starting position and height.':'Drag the glider to set the start. Drag the map to pan.';
  get('.dropoff-credit').textContent=site==='schanis'?'© swisstopo':site==='aubenasson'?'© IGN':site==='wasserkuppe'?'GeoBasis-DE / BKG':'Imagery © Esri and contributors';
  marker.querySelector('svg').style.transform='rotate('+s.headingDeg+'deg)';
  slider.value=normalizeDropoffHeight(plan.weather['dropoff-height-ft']);get('.dropoff-height').textContent=locked?'Fixed challenge height':Number(slider.value).toLocaleString('en-US')+' ft above terrain';
  draw();
 }
 const resize=new ResizeObserver(draw);resize.observe(map);return {update,dispose:()=>resize.disconnect()};
}
