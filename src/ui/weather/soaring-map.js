export function smoothMapHeading(current,target,dt){
 const delta=Math.atan2(Math.sin(target-current),Math.cos(target-current));
 return current+delta*(1-Math.exp(-Math.max(0,dt)/.25));
}
export function mapOffsetToWorld(x,z,rotation){
 return {x:x*Math.cos(rotation)-z*Math.sin(rotation),z:x*Math.sin(rotation)+z*Math.cos(rotation)};
}
export function airCategory(air){
 if(air.shelter>.45&&air.ridge<-.25)return 'lee';
 if(air.up<-.35)return 'sink';
 if(air.wave>.25&&air.wave>Math.max(air.thermal,air.ridge))return 'wave';
 if(air.thermal>.35&&air.thermal>=air.ridge)return 'thermal';
 if(air.ridge>.35)return 'ridge';
 return 'neutral';
}
const colors={wave:'#d7adff',thermal:'#68efb1',ridge:'#ffd078',sink:'#779aff',lee:'#ff907c',neutral:'#8195a3'};
export function soaringLesson(air){
 const kind=airCategory(air);
 if(kind==='lee')return ['Lee-side descending air','Wind crossing the ridge can descend and become turbulent here. Move toward the windward side with ample terrain clearance.'];
 if(kind==='wave')return ['Mountain wave lift','Look for a broad band of rising air downwind of the ridge.'];
 if(kind==='ridge')return ['Windward ridge lift','Wind is being pushed up this slope. Follow the lifting band with safe clearance; turn away from the hillside.'];
 if(kind==='thermal')return ['Thermal lift','Try a steady, coordinated circle. Compare lift around each turn, then move the circle toward the stronger half.'];
 if(kind==='sink')return ['Descending air','Avoid circling in sustained sink. Continue toward a lifting area and watch your height above terrain.'];
 return ['Search for usable lift','Look for sunlit trigger ground or a wind-facing slope. Clouds are clues, but the vario confirms whether you are climbing.'];
}
export function bindSoaringMapFocus(root,restoreFlightFocus){
 let pointerSelect=null;
 root.addEventListener('pointerdown',event=>{
  pointerSelect=event.target.closest('select');
 });
 root.addEventListener('click',event=>{
  // Native selects must keep focus until their popup selection is committed.
  if(event.detail>0&&!event.target.closest('select'))restoreFlightFocus();
 });
 root.addEventListener('change',event=>{
  if(event.target===pointerSelect){pointerSelect=null;restoreFlightFocus();}
 });
 root.addEventListener('keydown',event=>{
  pointerSelect=null;
  const control=event.target.closest('select,button,summary');
  if(!control)return;
  if(event.key==='Escape'){
   event.preventDefault();event.stopPropagation();restoreFlightFocus();return;
  }
  // Preserve keyboard navigation, but never swallow flight shortcuts globally.
  if(['Tab','Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(event.key)){
   event.stopPropagation();return;
  }
  restoreFlightFocus();
 });
}
export function createSoaringMap({elevation=0,restoreFlightFocus=()=>document.activeElement?.blur()}={}){
 const root=document.createElement('aside');root.className='soaring-map';root.hidden=true;root.setAttribute('aria-label','Soaring learning map');
 root.innerHTML=`<header><strong>SOARING EXPLORER</strong><span><button type="button" class="map-close" aria-label="Close soaring map">×</button> <button type="button" class="map-collapse" aria-expanded="true" aria-label="Collapse soaring map">−</button></span></header>
 <div class="map-content"><div class="map-tools"><label>View <select aria-label="Soaring map view"><option value="air">Air at my altitude</option><option value="ridge">Ridge study · 150 m AGL</option></select></label><button type="button" class="map-range" aria-label="Change soaring map range">3 km</button></div>
 <div class="map-tools"><label>Orientation <select aria-label="Soaring map orientation"><option value="heading">Heading-up</option><option value="north">North-up</option></select></label><button type="button" class="map-links" aria-pressed="false">Cloud links</button></div>
 <canvas width="300" height="260" role="img" aria-label="Heading-up map of rising and sinking air, terrain and your flight path"></canvas>
 <div class="map-caption"></div><div class="map-legend"><span style="color:#68efb1">↑ Thermal</span><span style="color:#ffd078">≋ Ridge</span><span style="color:#d7adff">∿ Wave</span><span style="color:#779aff">↓ Sink</span><span style="color:#ff907c">× Lee</span></div>
 <div class="map-reading"></div><div class="map-probe">Click the map to investigate an air area.</div><strong class="map-lesson-title"></strong><p class="map-lesson"></p>
 <details><summary>How to read the air</summary><p>Heading-up follows your heading smoothly, not your bank or camera. North-up keeps north at the top. The N arrow always points north; the coloured trail shows air you flew through. Green circles mark modelled thermal cores at your altitude. The map shows vertical air speed, not glider climb: the glider still sinks through the air.</p><p>Ridge study samples 150 metres above each terrain point. It explains the wind-facing slope and lee side; it does not promise lift at your current altitude. Grey cells in the altitude view are terrain above you. Always maintain clearance.</p><p>The field is sampled progressively and may be a few seconds old. This is a learning overlay of the simulation, not a real-world weather forecast.</p></details></div>`;
 document.body.append(root);
 const reopen=document.createElement('button');reopen.type='button';reopen.textContent='Soaring map';reopen.setAttribute('aria-label','Show soaring map');
 reopen.style.cssText='position:fixed;right:16px;top:145px;z-index:18;background:#102b3c;color:#e0edf4;border:1px solid #62829477;border-radius:8px;padding:8px 12px;cursor:pointer';reopen.hidden=true;document.body.append(reopen);
 let dismissed=false;try{dismissed=localStorage.getItem('ridgewing-soaring-map-closed')==='1';}catch{}
 const saveDismissed=()=>{try{localStorage.setItem('ridgewing-soaring-map-closed',dismissed?'1':'0');}catch{}};
 root.querySelector('.map-close').onclick=()=>{dismissed=true;saveDismissed();root.hidden=true;reopen.hidden=false;restoreFlightFocus();};
 reopen.onclick=()=>{dismissed=false;saveDismissed();root.hidden=false;reopen.hidden=true;restoreFlightFocus();};
 bindSoaringMapFocus(root,restoreFlightFocus);
 const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d'),view=root.querySelector('select'),caption=root.querySelector('.map-caption'),reading=root.querySelector('.map-reading'),title=root.querySelector('.map-lesson-title'),lesson=root.querySelector('.map-lesson');
 const n=23,total=n*n;let range=3000,collapsed=false,job=null,field=null,nextScan=0,nextPaint=0,nextTrail=0,lastTime=-Infinity,trail=[];
 const orientation=root.querySelector('[aria-label="Soaring map orientation"]');
 let selected=null,mapHeading=null,drawTransform=null,showLinks=false;
 root.querySelector('.map-links').onclick=event=>{showLinks=!showLinks;selected=null;root.querySelector('.map-probe').textContent='Click the map to investigate an air area.';event.currentTarget.setAttribute('aria-pressed',String(showLinks));nextPaint=0;};
 orientation.onchange=()=>{nextPaint=0;canvas.setAttribute('aria-label',`${orientation.value==='heading'?'Heading-up':'North-up'} map of rising and sinking air, terrain and your flight path`);};
 canvas.onclick=event=>{if(!field||!drawTransform)return;const box=canvas.getBoundingClientRect(),offset=mapOffsetToWorld(((event.clientX-box.left)/box.width-.5)*drawTransform.range,((event.clientY-box.top)/box.height-.5)*drawTransform.range*canvas.height/canvas.width,drawTransform.rotation);selected={x:drawTransform.x+offset.x,z:drawTransform.z+offset.z};nextPaint=0;};
 root.querySelector('.map-collapse').onclick=event=>{collapsed=!collapsed;root.querySelector('.map-content').hidden=collapsed;event.currentTarget.textContent=collapsed?'+':'−';event.currentTarget.setAttribute('aria-expanded',String(!collapsed));};
 view.onchange=()=>{field=null;job=null;nextScan=0};
 root.querySelector('.map-range').onclick=event=>{range=range===3000?6000:3000;event.currentTarget.textContent=`${range/1000} km`;field=null;job=null;nextScan=0};
 const format=x=>`${x>=0?'+':''}${x.toFixed(1)}`;
 function draw(p,heading,windFrom,windKts,time,sources){
  const w=canvas.width,h=canvas.height;ctx.fillStyle='#102231';ctx.fillRect(0,0,w,h);
  const origin=field??job;if(!origin)return;
  const rotation=orientation.value==='heading'?mapHeading:0;
  drawTransform={x:p.x,z:p.z,range,rotation};
  const scale=w/range,px=x=>w/2+(x-p.x)*scale,pz=z=>h/2+(z-p.z)*scale;
  ctx.save();ctx.translate(w/2,h/2);ctx.rotate(-rotation);ctx.translate(-w/2,-h/2);
  if(origin){
   const cell=origin.range/n*scale;
   for(const tile of origin.cells){
    const x=px(tile.x)-cell/2,y=pz(tile.z)-cell/2;
    const shade=Math.max(25,Math.min(72,38+tile.ground/90));ctx.fillStyle=`rgb(${shade},${shade+13},${shade+20})`;ctx.fillRect(x,y,cell+1,cell+1);
    if(tile.blocked){ctx.fillStyle='#a2a8aa';ctx.globalAlpha=.35;ctx.fillRect(x,y,cell,cell);ctx.globalAlpha=1;continue;}
    const kind=airCategory(tile.air);
    if(kind!=='neutral'){ctx.globalAlpha=Math.min(.78,.2+Math.abs(tile.air.up)*.19);ctx.fillStyle=colors[kind];ctx.fillRect(x,y,cell+1,cell+1);ctx.globalAlpha=1;
     if(tile.index%3===0){ctx.save();ctx.translate(x+cell/2,y+cell/2);ctx.rotate(rotation);ctx.fillStyle=colors[kind];ctx.font='11px system-ui';ctx.textAlign='center';ctx.fillText(kind==='thermal'?'↑':kind==='ridge'?'≋':kind==='wave'?'∿':kind==='lee'?'×':'↓',0,4);ctx.restore();}}
   }
  }
  ctx.strokeStyle='#c8dfeb22';ctx.lineWidth=1;for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(w*i/4,0);ctx.lineTo(w*i/4,h);ctx.stroke();}
  if(view.value==='air'){ctx.strokeStyle=colors.thermal;ctx.lineWidth=1.5;for(const s of sources){if(s.strength<.5||p.y>=(s.top??s.base)||p.y<s.ground)continue;ctx.beginPath();ctx.ellipse(px(s.x),pz(s.z),Math.max(4,s.radius*scale),Math.max(4,s.radius*scale),0,0,Math.PI*2);ctx.stroke();}}
  if(selected&&field){const tile=field.cells.reduce((best,t)=>!best||Math.hypot(t.x-selected.x,t.z-selected.z)<Math.hypot(best.x-selected.x,best.z-selected.z)?t:best,null);ctx.strokeStyle='white';ctx.strokeRect(px(selected.x)-5,pz(selected.z)-5,10,10);
   root.querySelector('.map-probe').textContent=tile.blocked?'Selected: terrain above this altitude.':`Selected · ${airCategory(tile.air)} · ${format(tile.air.up)} m/s air · ${Math.round(Math.hypot(selected.x-p.x,selected.z-p.z))} m away`;
  }
  for(const t of trail){ctx.fillStyle=colors[t.kind];ctx.globalAlpha=Math.max(.15,1-(time-t.time)/90);ctx.beginPath();ctx.arc(px(t.x),pz(t.z),2.4,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
  if(showLinks){
   const linked=sources.filter(s=>s.cloud>.015&&Number.isFinite(s.cloudX)).sort((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z)).slice(0,4);
   ctx.save();ctx.strokeStyle='#fff';ctx.setLineDash([3,4]);
   for(const s of linked){ctx.beginPath();ctx.moveTo(px(s.sourceX),pz(s.sourceZ));ctx.lineTo(px(s.x),pz(s.z));ctx.lineTo(px(s.cloudX),pz(s.cloudZ));ctx.stroke();ctx.strokeRect(px(s.sourceX)-3,pz(s.sourceZ)-3,6,6);ctx.beginPath();ctx.arc(px(s.cloudX),pz(s.cloudZ),7,0,Math.PI*2);ctx.stroke();}
   ctx.restore();
   if(!selected)root.querySelector('.map-probe').textContent=linked.length?`Links: square = ground trigger → core → white circle = cloud. Nearest ${linked[0].id}, base ${Math.round((linked[0].base+elevation)*3.28084)} ft MSL, stored heat ${linked[0].storedHeat.toFixed(2)}.`:'No linked thermal clouds nearby (blue or decayed thermals are possible).';
  }
  ctx.save();ctx.translate(px(p.x),pz(p.z));ctx.rotate(orientation.value==='heading'?rotation:heading);ctx.fillStyle='white';ctx.strokeStyle='#102231';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(6,7);ctx.lineTo(0,4);ctx.lineTo(-6,7);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  ctx.restore();
  ctx.fillStyle='#fff';ctx.font='bold 12px system-ui';ctx.textAlign='left';ctx.fillText('N',10,18);
  ctx.save();ctx.translate(30,16);ctx.rotate(-rotation);ctx.strokeStyle='#fff';ctx.beginPath();ctx.moveTo(0,8);ctx.lineTo(0,-8);ctx.lineTo(-4,-3);ctx.moveTo(0,-8);ctx.lineTo(4,-3);ctx.stroke();ctx.restore();
  ctx.textAlign='right';ctx.fillText(`Wind from ${Math.round(windFrom)}° · ${Math.round(windKts)} kt`,w-8,18);
  ctx.save();ctx.translate(w-22,38);ctx.rotate((windFrom+180)*Math.PI/180-rotation);ctx.strokeStyle='#fff';ctx.beginPath();ctx.moveTo(0,10);ctx.lineTo(0,-9);ctx.lineTo(-4,-4);ctx.moveTo(0,-9);ctx.lineTo(4,-4);ctx.stroke();ctx.restore();
  caption.textContent=field?`${view.value==='ridge'?'Study slice: 150 m above terrain':`Air slice: ${Math.round((field.y+elevation)*3.28084)} ft MSL`} · ${Math.max(0,time-field.time).toFixed(0)} s old`:`Sampling local air… ${Math.round((job?.index??0)/total*100)}%`;
 }
 return {update({enabled,time,p,heading,windFrom,windKts,sample,height,sources,localAir}){
  root.hidden=!enabled||dismissed;reopen.hidden=!enabled||!dismissed;if(!enabled||dismissed){job=null;return;}
  if(time<lastTime){field=null;job=null;trail=[];mapHeading=null;nextScan=nextPaint=nextTrail=0;}
  mapHeading=mapHeading===null||time-lastTime>1?heading:smoothMapHeading(mapHeading,heading,time-lastTime);lastTime=time;
  if(collapsed)return;
  // Overscan covers corners while rotating, without adding more samples.
  if(!job&&(time>=nextScan||!field)){job={x:p.x,z:p.z,y:p.y,range:range*1.5,time,cells:[],index:0};}
  if(job){const start=performance.now();let count=0;while(job.index<total&&count<8&&performance.now()-start<1.5){
   const index=job.index++,col=index%n,row=Math.floor(index/n),x=job.x+((col+.5)/n-.5)*job.range,z=job.z+((row+.5)/n-.5)*job.range,ground=height(x,z),y=view.value==='ridge'?ground+150:job.y;
   const blocked=!Number.isFinite(ground)||ground>=y-10;
   job.cells.push({index,x,z,ground:Number.isFinite(ground)?ground:0,blocked,air:blocked?null:sample({x,y,z})});count++;
  }if(job.index===total){field=job;job=null;nextScan=time+2;}}
  if(time>=nextTrail){nextTrail=time+1;trail.push({x:p.x,z:p.z,time,kind:airCategory(localAir)});trail=trail.filter(t=>time-t.time<90).slice(-90);}
  if(time>=nextPaint){nextPaint=time+.05;draw(p,heading,windFrom,windKts,time,sources());
   reading.textContent=`HERE · Air ${format(localAir.up)} m/s · Thermal ${format(localAir.thermal)} · Ridge ${format(localAir.ridge)}${Math.abs(localAir.wave??0)>.1?` · Wave ${format(localAir.wave)}`:''}`;
   const advice=soaringLesson(localAir);title.textContent=advice[0];title.style.color=colors[airCategory(localAir)];lesson.textContent=advice[1];
  }
 },dispose(){root.remove();reopen.remove();}};
}
