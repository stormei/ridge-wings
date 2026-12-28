import './simulator-interface.css';
import {addCockpitChecks,bindImmersion} from './immersion.js';
import {createControlsMenu} from './controller-menu.js';
import {createFlightInformation} from './flight-information.js';

import {developerInterface,displayLabels} from './simulator-presentation.js';
export {developerInterface} from './simulator-presentation.js';

// Reuse the live controls and their handlers; presentation never changes flight state.
export function createSimulatorInterface({pauseInformation,immersion,getSeat}={}){
 const body=document.body,developer=developerInterface(location.search);
 body.classList.add('simulator-ui');body.classList.toggle('developer-mode',developer);
 const q=selector=>document.querySelector(selector);
 const information=createFlightInformation({pause:pauseInformation});
 const settings=document.createElement('button');
 settings.id='flight-settings';settings.type='button';settings.textContent='⚙';
 settings.title='In-flight settings · P';
 settings.setAttribute('aria-label','In-flight settings');
 settings.setAttribute('aria-haspopup','dialog');
 settings.setAttribute('aria-controls','weather-panel');
 settings.onclick=()=>q('#weather-toggle').click();
 q('#flight-information').after(settings);
 const intro=q('#intro');const syncFlightMode=()=>body.classList.toggle('minimal-flight',!!intro?.classList.contains('hidden'));
 const flightModeObserver=new MutationObserver(syncFlightMode);if(intro)flightModeObserver.observe(intro,{attributes:true,attributeFilter:['class']});syncFlightMode();
 const menu=document.createElement('nav');
 menu.id='sim-flight-menu';menu.hidden=true;menu.setAttribute('aria-label','Flight menu');
 const heading=document.createElement('strong');heading.textContent='Flight';menu.append(heading);
 const toggle=document.createElement('button');toggle.id='sim-menu-toggle';toggle.type='button';toggle.textContent='Flight menu';toggle.setAttribute('aria-controls',menu.id);toggle.setAttribute('aria-expanded','false');
 function setOpen(open){menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));if(open)menu.querySelector('button')?.focus();}
 toggle.onclick=()=>setOpen(menu.hidden);
 const controls=[['#weather-toggle','Settings · P'],['#conditions-toggle','Weather · O'],['#assistant-toggle',null],['#location-menu-button','Flight setup · M'],['#end-flight-button','End flight']];
 for(const [selector,label] of controls){const control=q(selector);if(!control||selector==='#end-flight-button'&&q('#pilot-marker'))continue;if(label)control.textContent=label;menu.append(control);}
 const close=document.createElement('button');close.textContent='Close menu';close.type='button';close.onclick=()=>{setOpen(false);toggle.focus();};menu.append(close);
 const closeOnAction=event=>{if(event.target.closest('button')&&event.target.closest('button')!==close)setOpen(false);};menu.addEventListener('click',closeOnAction);
 menu.addEventListener('keydown',event=>{if(event.key!=='Escape')event.stopPropagation();});
 body.append(toggle,menu);
 const outside=event=>{if(!menu.hidden&&!menu.contains(event.target)&&event.target!==toggle)setOpen(false);};
 const escape=event=>{if(event.key==='Escape'&&!menu.hidden){event.preventDefault();event.stopImmediatePropagation();setOpen(false);toggle.focus();}};
 document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape,true);
 const card=q('#weather-panel .weather-card'),tabs=document.createElement('div');tabs.className='sim-settings-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Settings categories');
 const groups=new Map();let firstTab;
 for(const [id,title] of [['display','Display'],['sound','Sound'],...(immersion?[['immersion','Immersion']]:[]),['assistance','Assistance'],['controller','Controller']]){
  const panel=document.createElement('section');panel.id=`sim-settings-${id}`;panel.className='sim-settings-group';panel.setAttribute('role','tabpanel');panel.hidden=id!=='display';
  const button=document.createElement('button');button.type='button';button.id=`sim-tab-${id}`;button.textContent=title;button.setAttribute('role','tab');button.setAttribute('aria-controls',panel.id);button.setAttribute('aria-selected',String(id==='display'));button.tabIndex=id==='display'?0:-1;panel.setAttribute('aria-labelledby',button.id);
  button.onclick=()=>{for(const item of groups.values()){const active=item.panel===panel;item.panel.hidden=!active;item.button.setAttribute('aria-selected',String(active));item.button.tabIndex=active?0:-1;}button.focus();};
  tabs.append(button);groups.set(id,{panel,button});if(!firstTab)firstTab=button;
 }
 if(immersion){
  const group=groups.get('immersion');
  group.button.addEventListener('click',bindImmersion(group.panel,immersion,getSeat));
 }
 const disposeController=createControlsMenu(groups.get('controller').panel,{inFlight:true,immersion,immersionPanel:groups.get('immersion')?.panel});
 const audio=new Set(['vario-volume','vario-damping','airflow-volume','guide-volume']),aids=new Set(['lift-guide-setting','lift-brightness-setting','thermal-opacity']);
 for(const row of [...card.querySelectorAll(':scope > .weather-row')]){
  const id=row.querySelector('input,select,button')?.id;
  groups.get(audio.has(id)?'sound':aids.has(id)?'assistance':'display').panel.append(row);
 }
 const liftKey=card.querySelector('#lift-flow-key');
 if(liftKey)groups.get('assistance').panel.append(liftKey);
 for(const node of card.querySelectorAll(':scope > .weather-section'))node.hidden=true;
 for(const selector of ['a[href*="watereditor"]','#molde-traffic-status']){const node=card.querySelector(selector);if(node)node.dataset.developerUi='true';}
 card.querySelector('h2').after(tabs);for(const {panel} of groups.values())card.querySelector('.weather-actions').before(panel);
 tabs.onkeydown=event=>{const buttons=[...tabs.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].click();};
 for(const [id,copy] of Object.entries(displayLabels)){
  const control=q('#'+id);if(!control)continue;
  const label=control.closest('.weather-row')?.querySelector('label');if(label)label.textContent=copy.label;
  for(const option of control.options??[])if(copy.options[option.value])option.textContent=copy.options[option.value];
 }
 const cloudMode=q('#cloud-comparison')?.closest('.weather-row');if(cloudMode)cloudMode.dataset.developerUi='true';
 const debugWave=q('#water-sky-detail')?.closest('.weather-row');if(debugWave)debugWave.dataset.developerUi='true';
 const briefing=q('#intro');if(briefing){
  const title=briefing.querySelector('h1');if(title)title.textContent='Flight briefing';
  if(immersion)addCockpitChecks(briefing);
  const help=briefing.querySelector('.controls');if(help){const details=document.createElement('details');details.className='sim-briefing-controls';const summary=document.createElement('summary');summary.textContent='Keyboard & aircraft controls';details.append(summary,help);briefing.append(details);}
 }
 const dialogs=[q('#weather-panel'),q('#conditions-panel')].filter(Boolean);
 for(const dialog of dialogs){dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');const title=dialog.querySelector('h2');if(title){title.id||=`${dialog.id}-title`;dialog.setAttribute('aria-labelledby',title.id);}}
 let openDialog=null;
 const focusable=dialog=>[...dialog.querySelectorAll('button,input,select,a[href],[tabindex="0"]')].filter(node=>!node.matches(':disabled')&&node.tabIndex>=0&&node.getClientRects().length);
 const observer=new MutationObserver(()=>{const active=dialogs.find(dialog=>!dialog.classList.contains('hidden'));if(active===openDialog)return;const previous=openDialog;openDialog=active??null;if(active)focusable(active)[0]?.focus();else if(previous)(body.classList.contains('minimal-flight')?settings:toggle).focus();});
 for(const dialog of dialogs)observer.observe(dialog,{attributes:true,attributeFilter:['class']});
 const containFocus=event=>{if(event.key!=='Tab'||!openDialog||document.querySelector('dialog[open]'))return;const nodes=focusable(openDialog),first=nodes[0],last=nodes.at(-1);if(!first){event.preventDefault();return;}if(event.shiftKey&&(!openDialog.contains(document.activeElement)||document.activeElement===first)){event.preventDefault();last.focus();}else if(!event.shiftKey&&(!openDialog.contains(document.activeElement)||document.activeElement===last)){event.preventDefault();first.focus();}};
 document.addEventListener('keydown',containFocus,true);
 const dispose=()=>{disposeController();settings.remove();information.dispose();flightModeObserver.disconnect();observer.disconnect();document.removeEventListener('keydown',containFocus,true);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape,true);};
 addEventListener('pagehide',dispose,{once:true});if(import.meta.hot)import.meta.hot.dispose(dispose);
 return {dispose};
}
