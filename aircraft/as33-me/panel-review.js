const frames=['before','after'].map(id=>document.querySelector('#'+id)),keys=['yaw','pitch','fov','head'];
const presets={panel:{yaw:0,pitch:-19,fov:42,head:0},vario:{yaw:7,pitch:-16.4,fov:12,head:0},radio:{yaw:-8,pitch:-12,fov:14,head:0}};
let current='panel';const ready=new Set();
function send(){const data={type:'discus-reflection-camera'};for(const key of keys){data[key]=Number(document.querySelector('#'+key).value);document.querySelector('#'+key+'-value').textContent=data[key]+(key==='head'?' m':'°');}for(const frame of frames)frame.contentWindow.postMessage(data,location.origin);}
function preset(name){current=name;for(const key of keys)document.querySelector('#'+key).value=presets[name][key];send();}
for(const key of keys)document.querySelector('#'+key).oninput=send;
for(const name of ['panel','vario','radio'])document.querySelector('#'+name).onclick=()=>preset(name);
document.querySelector('#reset').onclick=()=>preset(current);
let retry=setInterval(send,1000);
addEventListener('message',event=>{if(event.origin!==location.origin||event.data?.type!=='discus-reflection-camera-ready')return;const frame=frames.find(f=>f.contentWindow===event.source);if(!frame)return;ready.add(frame.id);document.querySelector('#status').textContent=ready.size===2?'Both cockpits ready · flight held steady · matching camera and weather':'One cockpit ready · loading the other…';if(ready.size===2)clearInterval(retry);});
for(const frame of frames)frame.onload=()=>{ready.delete(frame.id);clearInterval(retry);retry=setInterval(send,1000);send();};preset(current);

