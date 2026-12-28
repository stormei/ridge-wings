import {labels} from './mouse-keys.mjs';
export function createFlightPanel(device,enabled){
 const host=document.createElement('div');
 host.dataset.lxPanel='9070';
 host.style.cssText='position:fixed;right:12px;bottom:12px;z-index:95;pointer-events:auto';
 const ui=host.attachShadow({mode:'open'});
 ui.innerHTML=`<style>
 :host{font:12px system-ui;color:white}*{box-sizing:border-box}
 [hidden]{display:none!important}button{font:600 12px system-ui;color:white;cursor:pointer;background:#253542;border:1px solid #647783;border-radius:7px;padding:7px}
 button:hover,button:focus-visible{border-color:#83f1db;color:#b5ffef;outline:1px solid #83f1db}
 button:active{transform:translateY(1px);background:#126f69}
 section{width:min(386px,calc(100vw - 24px),calc(60vh + 14px));max-height:calc(100vh - 24px);overflow:auto;background:linear-gradient(100deg,#1e272c,#0d151b);border:1px solid #59656e;border-radius:15px;box-shadow:0 8px 30px #0007;padding:9px}
 header,footer{display:flex;align-items:center;justify-content:space-between;padding:0 4px;gap:5px}
 header b{letter-spacing:.1em}header button{border:none;background:none;font-size:17px;padding:1px 8px}
 canvas{display:block;width:76%;margin:auto;background:#000;box-shadow:0 0 0 3px #060c10;border-radius:3px}
 .row{display:grid;grid-template-columns:12% repeat(4,19%) 12%;align-items:center;padding:7px 0}
 .row button{height:34px;min-width:0;margin:0 3px;padding:0;font-size:clamp(8px,1.6vh,11px);background:linear-gradient(#323b41,#1a2229);box-shadow:0 2px 2px #000}
 .row .dial{border-radius:50%;width:min(100%,40px);height:auto;aspect-ratio:1;margin:0;background:radial-gradient(#2a363e 48%,#131d24 54%,#48535a);font-size:10px}
 .row .lit{color:#baffec;border-color:#65ccba}
 footer{color:#bfced4;font-size:11px;line-height:1.4}
 #open{background:#102533ed;padding:10px 15px;border-color:#8ba9b7;letter-spacing:.06em}
 </style><button id="open" aria-expanded="false">LX9070 ↗</button>
 <section hidden aria-label="LX9070 flight controls"><header><b>LX9070</b><span>RidgeWings</span><button aria-label="Close LX9070">×</button></header>
 <div class="row"></div><canvas width="480" height="800" aria-label="LX9070 navigation display"></canvas><div class="row"></div>
 <footer>Press once for labels. Click or scroll a dial to turn it. Shift reverses.</footer></section>`;
 const openButton=ui.querySelector('#open'),panel=ui.querySelector('section'),exit=ui.querySelector('header button');
 const footer=ui.querySelector('footer'),normalHelp=footer.textContent;
 const ctx=ui.querySelector('canvas').getContext('2d'),buttons=[];
 function act(cmd,dir){
  if(!enabled())return;
  device.action(cmd,dir);refresh();
 }
 function row(node,left,right,start){
  for(const cmd of [left,...Array.from({length:4},(_,n)=>'key'+(start+n)),right]){
   const b=document.createElement('button');node.append(b);b.dataset.lx=cmd;
   if(cmd.startsWith('key'))buttons.push(b);
   else{
    b.textContent=cmd==='volume'?'VOL':cmd.toUpperCase();b.className='dial';b.title='Click or scroll · Shift reverses';
    b.onwheel=e=>{e.preventDefault();const d=e.deltaY||e.deltaX;if(d)act(cmd,(d<0?1:-1)*(e.shiftKey?-1:1))};
   }
   let down=null;
   if(cmd==='key4'){
    b.onpointerdown=e=>{down=e.timeStamp};
    b.onpointercancel=()=>{down=null};
   }
   b.onclick=e=>{
    const hold=down!=null&&e.detail>0&&e.timeStamp-down>=4000;
    down=null;act(hold?'powerHold':cmd,e.shiftKey?-1:1);b.blur();
   };
  }
 }
 const rows=ui.querySelectorAll('.row');row(rows[0],'volume','mode',1);row(rows[1],'zoom','page',5);
 function refresh(){
  if(panel.hidden||host.hidden)return;
  device.draw(ctx,480,800);
  const help=!device.powered?'No instrument power. Check the flight instrument selector and supply in Switches.':
   device.stage==='off'?'LX9070 off. Press key 4 (⏻) to start.':
   device.stage==='run'?normalHelp:
   device.stage==='profile'||device.stage==='elevation'?'Turn PAGE to adjust. Press key 1 to confirm.':'Starting LX9070…';
  if(footer.textContent!==help)footer.textContent=help;
  const keys=device.stage==='run'?labels(device):[];
  buttons.forEach((b,i)=>{
   const label=keys[i]||(i===3?'⏻':String(i+1));
   if(b.textContent!==label)b.textContent=label;
   b.title=i===3?(device.stage==='off'?'Press to start':'Hold four seconds and release to switch off'):label;
   b.classList.toggle('lit',!!keys[i]);
  });
 }
 function set(open){
  openButton.hidden=open;panel.hidden=!open;openButton.setAttribute('aria-expanded',String(open));refresh();
 }
 const escape=e=>{if(e.key==='Escape'&&!panel.hidden&&!host.hidden){e.preventDefault();e.stopImmediatePropagation();set(false)}};
 document.addEventListener('keydown',escape,true);
 for(const type of ['pointerdown','pointermove','pointerup','wheel','click','dblclick'])host.addEventListener(type,e=>e.stopPropagation());
 openButton.onclick=()=>set(true);exit.onclick=()=>set(false);host.hidden=true;document.body.append(host);
 return {element:host,open:()=>set(true),close:()=>set(false),update(visible){host.hidden=!visible||!enabled();refresh()},
  dispose(){document.removeEventListener('keydown',escape,true);host.remove()}};
}
