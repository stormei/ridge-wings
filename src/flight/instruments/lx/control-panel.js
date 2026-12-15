import {NAVIGATION_CONTROLS} from './navigation.js';
// Optional accessible popout. Aircraft may bind the same commands to 3D knobs.
export function createLXControlPanel(instrument,{title=instrument.profile.name,showControls=false}={}){
 const root=document.createElement('aside');root.hidden=true;
 root.style.cssText='position:fixed;right:12px;bottom:90px;z-index:25;max-width:310px;max-height:80vh;overflow:auto;padding:10px;border:1px solid #7896a7;border-radius:8px;background:#112431f2;color:#ecf1f2;font:13px system-ui';
 root.dataset.lxPanel=title;
 const details=document.createElement('details'),summary=document.createElement('summary');details.style.cssText='position:static;width:auto;max-width:none;background:transparent;border:0;padding:0;margin:0';summary.style.cssText='position:static;color:inherit;cursor:pointer;padding:3px 28px 3px 3px;font:inherit';summary.textContent=title+' navigation';details.append(summary);
 const close=document.createElement('button');close.type='button';close.textContent='×';close.title='Close display';close.style.cssText='position:absolute;top:6px;right:6px;text-align:center;width:24px;height:24px;margin:0;padding:0;border:0;border-radius:4px;background:transparent;color:inherit;font:22px/1 system-ui;cursor:pointer';close.setAttribute('aria-label','Close '+title+' navigation');close.hidden=true;
 const hint=document.createElement('p');hint.textContent='Click cockpit buttons · Scroll knobs · Click the screen for this view';if(showControls)details.append(hint);
 const controls=document.createElement('div');controls.style.cssText='display:flex;gap:5px;flex-wrap:wrap;margin:10px 0';
 if(showControls)for(const [i,control]of NAVIGATION_CONTROLS.entries())for(const direction of i<4?[-1,1]:[1]){
  const button=document.createElement('button');button.type='button';button.dataset.lxCommand=control.action;button.textContent=control.label+(i<4?(direction<0?' −':' +'):'');
  button.title=control.label+(i<4?(direction<0?' · decrease / previous':' · increase / next'):'');
  button.onclick=()=>{instrument.action(control.action,direction);button.blur();};controls.append(button);
 }
 const canvas=document.createElement('canvas');canvas.width=instrument.profile.width;canvas.height=instrument.profile.height;canvas.setAttribute('aria-label',title+' navigation display');canvas.style.cssText='display:block;width:100%;height:auto;max-height:50vh;object-fit:contain';
 if(showControls)details.append(controls);details.append(canvas);root.append(details,close);document.body.append(root);
 for(const type of ['pointerdown','pointerup','pointermove','wheel','keydown','keyup'])root.addEventListener(type,event=>event.stopPropagation());
 const collapse=()=>{details.open=false;close.hidden=true;if(!showControls)root.hidden=true;close.blur();};close.onclick=collapse;
 const escape=e=>{if(e.key==='Escape'&&details.open&&!root.hidden){collapse();e.preventDefault();e.stopImmediatePropagation();}};
 details.addEventListener('toggle',()=>{close.hidden=!details.open;if(!showControls&&!details.open)root.hidden=true;});
 document.addEventListener('keydown',escape,true);
 return {element:root,open(){root.hidden=false;details.open=true;close.hidden=false;instrument.draw(canvas.getContext('2d'),canvas.width,canvas.height);close.focus({preventScroll:true});},close:collapse,get isOpen(){return details.open&&!root.hidden;},update(visible=true){root.hidden=!visible||(!showControls&&!details.open);close.hidden=!details.open;if(visible&&details.open)instrument.draw(canvas.getContext('2d'),canvas.width,canvas.height);},dispose(){document.removeEventListener('keydown',escape,true);root.remove();}};
}
