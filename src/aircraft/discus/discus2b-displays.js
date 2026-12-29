import {CockpitTile} from '../cockpit-tile.js';

export function createDiscusDisplays(model,{traffic=()=>[]}={}){
 const owned=[],screens={};let next=0,trail=[];
 for(const key of ['nav','evario','compass','radio','traffic']){
  let material;model.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.name===(key==='traffic'?'Traffic head | printed legends':`Dial artwork | ${key}`))material=m;});
  if(!material)continue;
  const original={map:material.map,emissiveMap:material.emissiveMap},image=material.map.image.data??material.map.image;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=key==='traffic'?Math.round(512*image.height/image.width):512;
  const ctx=canvas.getContext('2d');ctx.scale(.5,.5);
  const texture=new CockpitTile(canvas,canvas.width,material.name,{canvas:true,anisotropy:4,repeat:false});
  material.map=material.emissiveMap=texture;material.needsUpdate=true;
  screens[key]={ctx,texture,image,height:canvas.height*2};owned.push(()=>{material.map=original.map;material.emissiveMap=original.emissiveMap;texture.dispose();});
 }
 function text(ctx,s,x,y,size=38,color='#e5eee2',align='left'){
  ctx.fillStyle=color;ctx.font=`${size}px monospace`;ctx.textAlign=align;ctx.fillText(s,x,y);
 }
 function clear(ctx){ctx.fillStyle='#0e1415';ctx.fillRect(0,0,1024,1024);}
 return {
  update(now,state){if(now<next)return;next=now+250;
   const {speedKts,altitudeM,varioMps,headingDeg,x=0,z=0,activeFrequency=123.5,standbyFrequency=121.5}=state;
   if(trail.length&&Math.hypot(trail.at(-1).x-x,trail.at(-1).z-z)>1000)trail=[];
   trail.push({x,z});if(trail.length>240)trail.shift();
   if(screens.traffic){const {ctx,texture,height}=screens.traffic;clear(ctx);
    const targets=traffic().map(p=>Math.hypot(p.x-x,p.z-z)).filter(d=>d<10000).sort((a,b)=>a-b);
    text(ctx,'SIM TRAFFIC',512,height*.25,Math.round(height*.16),'#879b91','center');
    text(ctx,targets.length?`${targets.length}  ${(targets[0]/1000).toFixed(1)} km`:'NO TARGETS',512,height*.72,Math.round(height*.27),'#b1ce9b','center');texture.needsUpdate=true;}
   if(screens.evario){const {ctx,texture,image}=screens.evario;clear(ctx);ctx.drawImage(image,0,0,1024,1024);
    ctx.fillStyle='#182c23';ctx.fillRect(320,432,384,160);
    text(ctx,`${varioMps>=0?'+':''}${varioMps.toFixed(1)}`,512,510,64,'#b9d89b','center');
    text(ctx,`${Math.round(altitudeM)} m`,512,566,30,'#b9d89b','center');texture.needsUpdate=true;}
   if(screens.compass){const {ctx,texture}=screens.compass;clear(ctx);ctx.fillStyle='#07100f';ctx.fillRect(155,300,714,390);
    ctx.save();ctx.beginPath();ctx.rect(170,310,684,370);ctx.clip();
    const base=Math.floor(headingDeg/10)*10;
    for(let h=base-60;h<=base+60;h+=10){const px=512+(h-headingDeg)*6;
     const value=(h%360+360)%360,label=value===0?'N':value===90?'E':value===180?'S':value===270?'W':String(value/10).padStart(2,'0');
     text(ctx,label,px,490,48,'#e4e9dc','center');ctx.fillStyle='#c1c9bb';ctx.fillRect(px-2,530,4,30);}
    ctx.restore();ctx.fillStyle='#e99c44';ctx.fillRect(509,330,6,290);
    text(ctx,'TRUE HEADING',512,790,28,'#87948b','center');texture.needsUpdate=true;}
   if(screens.radio){const {ctx,texture}=screens.radio;clear(ctx);
    text(ctx,'COM',512,250,38,'#96a59a','center');ctx.fillStyle='#192a22';ctx.fillRect(170,300,684,340);
    text(ctx,activeFrequency.toFixed(3),512,445,82,'#c6dbab','center');
    text(ctx,`STBY ${standbyFrequency.toFixed(3)}`,512,565,44,'#91a883','center');
    text(ctx,'VHF',512,790,30,'#87948b','center');texture.needsUpdate=true;}
   if(screens.nav){const {ctx,texture}=screens.nav;clear(ctx);ctx.fillStyle='#172c31';ctx.fillRect(202,202,620,620);
    text(ctx,`${Math.round(altitudeM)}m  ${Math.round(speedKts*1.852)}km/h`,220,242,28);
    const scale=620/Math.max(6000,Math.hypot(x,z)*2.8);ctx.save();ctx.beginPath();ctx.rect(202,260,620,490);ctx.clip();ctx.translate(512,512);ctx.rotate(-headingDeg*Math.PI/180);
    ctx.strokeStyle='#26444a';ctx.lineWidth=2;
    for(let i=-4;i<=4;i++){ctx.beginPath();ctx.moveTo(i*100,-450);ctx.lineTo(i*100,450);ctx.moveTo(-450,i*100);ctx.lineTo(450,i*100);ctx.stroke();}
    ctx.strokeStyle='#8cc5bd';ctx.lineWidth=3;ctx.beginPath();trail.forEach((p,i)=>{const px=(p.x-x)*scale,py=(p.z-z)*scale;i?ctx.lineTo(px,py):ctx.moveTo(px,py);});ctx.stroke();
    const ax=-x*scale,ay=-z*scale;ctx.strokeStyle='#f3d795';ctx.setLineDash([8,8]);ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(ax,ay);ctx.stroke();ctx.setLineDash([]);ctx.strokeRect(ax-9,ay-9,18,18);text(ctx,'FIELD',ax+15,ay+8,22,'#f3d795');
    ctx.restore();ctx.fillStyle='#ffffff';ctx.beginPath();ctx.moveTo(512,489);ctx.lineTo(502,528);ctx.lineTo(512,520);ctx.lineTo(522,528);ctx.closePath();ctx.fill();
    text(ctx,`FIELD ${(Math.hypot(x,z)/1000).toFixed(1)} km`,220,792,26);
    text(ctx,`${Math.round(headingDeg).toString().padStart(3,'0')}°`,800,792,26,'#d9e9dd','right');texture.needsUpdate=true;}
  },dispose(){owned.forEach(fn=>fn());}
 };
}

export function createDiscusControlPanel({gear,canopy,radio,onGear,onCanopy,onRadioSwap,onStandby}){
 const root=document.createElement('aside');root.className='discus-controls';root.hidden=true;
 root.style.cssText='position:fixed;left:12px;bottom:104px;z-index:25;color:#e0edf4;background:#0b1c2bee;border:1px solid #62829477;border-radius:8px;padding:8px;font:12px system-ui;max-width:260px';
 root.innerHTML='<button type="button" class="discus-controls-toggle">Aircraft controls</button><section hidden><header style="display:flex;justify-content:space-between;margin:8px 0">Discus-2b <button type="button" aria-label="Close aircraft controls">×</button></header><button type="button" data-gear></button> <button type="button" data-canopy></button><label style="display:block;margin-top:10px">Radio standby <input aria-label="Radio standby MHz" type="number" min="118" max="136.975" step="0.025" value="121.500" style="width:80px"></label><button type="button" data-swap>Swap radio frequencies</button><small style="display:block;margin-top:8px">G gear · K canopy · B / Space wheel brake</small></section>';
 for(const b of root.querySelectorAll('button'))b.style.cssText='background:#213c50;color:#e0edf4;border:1px solid #6c8da377;border-radius:5px;padding:6px;cursor:pointer';
 document.body.append(root);const section=root.querySelector('section');
 const close=()=>{section.hidden=true;document.activeElement?.blur();};
 root.querySelector('.discus-controls-toggle').onclick=event=>{section.hidden=!section.hidden;event.currentTarget.blur();};
 root.querySelector('[aria-label="Close aircraft controls"]').onclick=close;
 root.querySelector('[data-gear]').onclick=event=>{onGear();event.currentTarget.blur();};
 root.querySelector('[data-canopy]').onclick=event=>{onCanopy();event.currentTarget.blur();};
 root.querySelector('[data-swap]').onclick=event=>{onRadioSwap();root.querySelector('input').value=radio().standbyFrequency.toFixed(3);event.currentTarget.blur();};
 root.querySelector('input').onchange=event=>{onStandby(Number(event.target.value));event.target.value=radio().standbyFrequency.toFixed(3);event.target.blur();};
 root.addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();close();}else if(event.target.matches('input'))event.stopPropagation();});
 return {update(visible){root.hidden=!visible;root.querySelector('[data-gear]').textContent=`Gear: ${gear()?'down':'up'}`;root.querySelector('[data-canopy]').textContent=`Canopy: ${canopy()?'open':'closed'}`;},dispose(){root.remove();}};
}
