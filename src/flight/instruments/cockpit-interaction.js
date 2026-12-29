import {Raycaster,Vector2} from 'three';

// Never reach through a solid panel to find an instrument behind it.
export function pickCockpitControl(hits,resolve){
 if(!hits.length)return null;
 const nearest=hits[0].distance;
 for(const hit of hits){if(hit.distance>nearest+.002)break;const control=resolve(hit.object);if(control)return control;}
 return null;
}
export function bindCockpitInteraction(canvas,{model,camera,pickPanel,resolve,execute,includeGlassLayer=false,consumeDoubleClick=false,active=()=>true,ignore=()=>false,onHover=()=>{}}){
 const ray=new Raycaster(),pointer=new Vector2();ray.layers.enable(1);if(includeGlassLayer)ray.layers.enable(2);
 let tooltip=null;
 const hideTooltip=()=>{if(tooltip)tooltip.hidden=true;};
 const showTooltip=(text,event)=>{
  if(typeof document==='undefined')return false;
  if(!tooltip){tooltip=document.createElement('div');tooltip.setAttribute('role','tooltip');tooltip.style.cssText='position:fixed;z-index:10000;pointer-events:none;max-width:280px;padding:7px 10px;border:1px solid #7896a7;border-radius:5px;background:#10212af5;color:#f0f5f7;font:12px/1.4 system-ui;box-shadow:0 3px 12px #0005';document.body.append(tooltip);}
  tooltip.textContent=text;tooltip.hidden=false;
  const rect=tooltip.getBoundingClientRect();
  tooltip.style.left=Math.max(8,Math.min(event.clientX+14,innerWidth-rect.width-8))+'px';
  tooltip.style.top=Math.max(8,event.clientY+18+rect.height>innerHeight-8?event.clientY-rect.height-12:event.clientY+18)+'px';
  return true;
 };
 let press=null,hovering=false;const originalCursor=canvas.style?.cursor??'',originalTitle=canvas.title??'';
 const consume=e=>{e.preventDefault();e.stopImmediatePropagation();};
 const restore=()=>{hideTooltip();if(hovering&&canvas.style){canvas.style.cursor=originalCursor;canvas.title=originalTitle;}hovering=false;};
 function pick(event){
  if(!active())return null;
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;
  pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
  camera.updateMatrixWorld();model.updateWorldMatrix(true,true);ray.setFromCamera(pointer,camera);
  const intersections=ray.intersectObject(model,true);
  const count=intersections.length;
  pickPanel?.(ray.ray,ray.layers.mask,intersections);
  if(intersections.length!==count)intersections.sort((a,b)=>a.distance-b.distance);
  const hits=intersections.filter(hit=>{
   for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;
   const materials=[].concat(hit.object.material??[]);if(materials.length&&materials.every(m=>m.visible===false))return false;
   return !ignore(hit.object);
  });
  return pickCockpitControl(hits,resolve);
 }
 function release(){
  const p=press;if(!p)return;
  press=null;p.control.end?.();
  if(canvas.hasPointerCapture?.(p.pointer))canvas.releasePointerCapture(p.pointer);
 }
 const down=e=>{
  if(e.button!==0||press)return;const control=pick(e);if(!control)return;
  hideTooltip();press={control,time:e.timeStamp,x:e.clientX,y:e.clientY,pointer:e.pointerId,moved:false,lastX:e.clientX,lastY:e.clientY};canvas.setPointerCapture(e.pointerId);control.down?.();consume(e);
 };
 const move=e=>{
  if(press){
   if(e.pointerId!==press.pointer)return;
   if(!active()){release();restore();return;}
   const x=e.clientX-press.x,y=e.clientY-press.y;
   if(Math.hypot(x,y)>=6)press.moved=true;
   if(press.moved){
    press.control.drag?.(e.clientX-press.lastX,e.clientY-press.lastY,x,y);
    press.lastX=e.clientX;press.lastY=e.clientY;
   }
   e.stopImmediatePropagation();return;
  }
  // Do not steal a camera drag that began outside a control.
  if(e.buttons){hideTooltip();return;}
  const control=pick(e);
  if(!control){restore();return;}
  hovering=true;canvas.style.cursor='pointer';const value=control.readout?.();
  const help=control.label+(value?' · '+value:'')+(control.drag?(control.rotate?' · drag or scroll':' · hold and drag'):control.down?' · hold':control.screen?' · click to open display':control.rotate?(control.mouseStep?' · scroll or click to turn · Shift reverses':' · scroll to turn · click to press · Shift reverses'):' · click to press');canvas.title=showTooltip(help,e)?'':help;onHover(control);
  e.stopImmediatePropagation();
 };
 const up=e=>{
  if(!press||e.pointerId!==press.pointer)return;const p=press;
  const control=active()&&!p.moved&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<6?pick(e):null;
  release();if(control?.id===p.control.id)execute(control,control.canHold&&e.timeStamp-p.time>=4000?'hold':'click',e.shiftKey?-1:1);consume(e);
 };
 const cancel=e=>{if(press&&e.pointerId===press.pointer){release();consume(e);}restore();};
 const wheel=e=>{const delta=e.deltaY||(e.shiftKey?e.deltaX:0);if(!delta)return;const control=pick(e);if(!control?.rotate||(!e.deltaY&&!control.mouseStep))return;hideTooltip();execute(control,'rotate',(delta<0?1:-1)*(e.shiftKey?-1:1));consume(e);};
 const handlers=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',cancel],['lostpointercapture',cancel],['pointerleave',restore],['wheel',wheel]];
 if(consumeDoubleClick)handlers.push(['dblclick',e=>{if(pick(e))consume(e)}]);
 for(const [event,fn]of handlers)canvas.addEventListener(event,fn,{capture:true,passive:false});
 const blur=()=>{release();restore();};
 globalThis.addEventListener?.('blur',blur);
 return()=>{globalThis.removeEventListener?.('blur',blur);release();restore();tooltip?.remove();for(const [event,fn]of handlers)canvas.removeEventListener(event,fn,true);};
}
