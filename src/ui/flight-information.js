import {controlGroups} from './flight-help.js';
import {isInformationShortcut} from './chase-information.js';
export function createFlightInformation({pause=()=>()=>{}}={}){
 const button=document.createElement('button');button.id='flight-information';button.type='button';button.textContent='i';button.title='Keyboard guide · I';button.setAttribute('aria-label','Flight information and keyboard controls');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-keyshortcuts','I');
 const dialog=document.createElement('dialog');dialog.className='flight-information-dialog';dialog.setAttribute('aria-labelledby','flight-information-title');dialog.innerHTML='<header><div><small>RIDGEWINGS</small><h2 id="flight-information-title">Flight controls</h2></div><button type="button" aria-label="Close flight information">×</button></header><p>Flight is paused while this guide is open.</p><div class="flight-key-groups"></div>';
 const host=dialog.querySelector('.flight-key-groups');
 for(const [title,rows] of controlGroups){const section=document.createElement('section'),heading=document.createElement('h3'),list=document.createElement('dl');heading.textContent=title;for(const [key,description] of rows){const dt=document.createElement('dt'),dd=document.createElement('dd'),kbd=document.createElement('kbd');kbd.textContent=key;dt.append(kbd);dd.textContent=description;list.append(dt,dd);}section.append(heading,list);host.append(section);}
 let resume=null;const open=()=>{if(dialog.open)return;resume=pause();dialog.showModal();};button.onclick=open;dialog.querySelector('header button').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{resume?.();resume=null;button.focus();});
 for(const type of ['keydown','keyup','pointerdown','pointerup','wheel'])dialog.addEventListener(type,event=>event.stopPropagation());
 const keydown=event=>{if(!isInformationShortcut(event))return;event.preventDefault();event.stopImmediatePropagation();if(dialog.open)dialog.close();else open();};document.addEventListener('keydown',keydown,true);document.body.append(button,dialog);
 return {dispose(){document.removeEventListener('keydown',keydown,true);if(dialog.open)dialog.close();button.remove();dialog.remove();}};
}
