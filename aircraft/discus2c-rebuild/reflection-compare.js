import {CONTROLS} from './cockpit-controls.js';
const ours=document.querySelector('#ours'),reference=document.querySelector('#reference');
const presets={vario:{yaw:-5,pitch:-14,fov:12,time:1459},radio:{yaw:6,pitch:-19.1,fov:12,time:1459},forward:{yaw:0,pitch:-6,fov:44,time:1505},screens:{yaw:-2,pitch:-18,fov:28,time:1459},navigation:{yaw:0,pitch:-19.4,fov:13,time:1459}};
const requestedView=new URLSearchParams(location.search).get('view');
let current=Object.hasOwn(presets,requestedView)?requestedView:'forward',retry;
let player,playerReady=false,referenceTime=presets[current].time,pendingPause=false,pauseTimer;
const stamp=time=>Math.floor(time/60)+':'+(time%60).toFixed(1).padStart(4,'0');
function send(){
 const values=Object.fromEntries(['yaw','pitch','fov','head'].map(key=>[key,Number(document.querySelector('#'+key).value)]));
 for(const [key,value]of Object.entries(values))document.querySelector('#'+key+'-value').textContent=value+(key==='head'?' m':'°');
 ours.contentWindow.postMessage({type:'discus-reflection-camera',...values},location.origin);
}
function showReferenceFrame(){
 document.querySelector('#reference-seek').value=stamp(referenceTime);
 if(!playerReady)return;
 clearTimeout(pauseTimer);pendingPause=true;player.pauseVideo();player.seekTo(referenceTime,true);player.playVideo();
}
function loadReference(time){
 referenceTime=time;document.querySelector('#reference-time').textContent='Frame '+stamp(time);
 if(playerReady){showReferenceFrame();return;}
 const url=new URL('https://www.youtube.com/embed/ft0ck3MR5Eo');
 for(const [key,value]of Object.entries({start:Math.floor(time),autoplay:1,mute:1,playsinline:1,rel:0,enablejsapi:1,origin:location.origin}))url.searchParams.set(key,value);
 reference.src=url;showReferenceFrame();
}
function setView(name,video=true){
 current=name;for(const view of ['navigation','vario','radio'])document.body.classList.toggle(view+'-detail',name===view);const url=new URL(location.href);url.searchParams.set('view',name);history.replaceState(null,'',url);const preset=presets[name];for(const key of ['yaw','pitch','fov','head'])document.querySelector('#'+key).value=preset[key]??0;
 document.querySelectorAll('[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===name)));
 send();clearInterval(retry);retry=setInterval(send,1000);if(video)loadReference(preset.time);
}
function mapAction(action){ours.contentWindow.postMessage({type:'discus-navigation-review',action},location.origin);}
addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==ours.contentWindow)return;
 if(event.data?.type==='discus-reflection-camera-ready'){
  clearInterval(retry);document.querySelector('#status').textContent='Our cockpit is ready · flight held steady · both panes use 16:9 framing';mapAction('read');
 }
 if(event.data?.type==='discus-navigation-review-state'){
  const {zoom,northUp,panelShadows}=event.data;
  const shadowButton=document.querySelector('[data-map="panel-shadows"]');shadowButton.textContent='Panel self-shadows: '+(panelShadows?'ON':'OFF');shadowButton.setAttribute('aria-pressed',String(panelShadows));document.querySelector('#nav-map-state').textContent=zoom.toFixed(2)+' km · '+(northUp?'NORTH UP':'TRACK UP');
  for(const mode of ['north-up','track-up'])document.querySelector(`[data-map="${mode}"]`).setAttribute('aria-pressed',String(northUp===(mode==='north-up')));
 }
});
for(const button of document.querySelectorAll('[data-map]'))button.onclick=()=>mapAction(button.dataset.map);
const instrumentSelect=document.querySelector('#instrument-control');
for(const control of CONTROLS.filter(control=>['radio','vario'].includes(control.device))){const option=document.createElement('option');option.value=control.id;option.textContent=control.label;instrumentSelect.append(option);}
for(const button of document.querySelectorAll('[data-instrument-gesture]'))button.onclick=()=>ours.contentWindow.postMessage({type:'discus-instrument-review',id:instrumentSelect.value,gesture:button.dataset.instrumentGesture,direction:Number(button.dataset.direction)},location.origin);
addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==ours.contentWindow||event.data?.type!=='discus-instrument-review-state')return;
 const s=event.data;document.querySelector('#instrument-state').textContent=s.message+' · COM '+s.active.toFixed(3)+' / '+s.standby.toFixed(3)+' · VOL '+Math.round(s.radioVolume*100)+'% · '+(s.monitor?'DUAL':'COM')+' · MEM '+(s.memory+1)+' · Vario '+s.varioMode+' · MC '+s.mc.toFixed(1)+' · VOL '+Math.round(s.varioVolume*100)+'% · Page '+s.varioPage+' · '+(s.varioLinear?'LIN':'EXP')+' · Sink tone '+(s.negativeTone?'on':'off');
});


window.onYouTubeIframeAPIReady=()=>{
 player=new window.YT.Player('reference',{events:{
  onReady(){playerReady=true;player.mute();showReferenceFrame();},
  onStateChange(event){
   if(event.data===1&&pendingPause){pendingPause=false;pauseTimer=setTimeout(()=>player.pauseVideo(),120);}
   if(event.data===2){const actual=player.getCurrentTime();document.querySelector('#reference-time').textContent='Paused '+stamp(actual);}
  }
 }});
};
const api=document.createElement('script');api.src='https://www.youtube.com/iframe_api';document.head.append(api);
for(const button of document.querySelectorAll('[data-view]'))button.onclick=()=>setView(button.dataset.view);
for(const key of ['yaw','pitch','fov','head'])document.querySelector('#'+key).oninput=send;
document.querySelector('#reset').onclick=()=>setView(current,false);
document.querySelector('#show-frame').onclick=()=>{const parts=document.querySelector('#reference-seek').value.trim().split(':').map(Number);const time=parts.length===2?parts[0]*60+parts[1]:parts[0];if(Number.isFinite(time)&&time>=0&&time<4816){referenceTime=time;showReferenceFrame();}};
for(const button of document.querySelectorAll('[data-step]'))button.onclick=()=>{referenceTime=Math.max(0,referenceTime+Number(button.dataset.step));showReferenceFrame();};
ours.onload=()=>setView(current,false);setView(current);
