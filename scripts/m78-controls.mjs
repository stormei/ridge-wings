// Live input through the normal gesture dispatcher, including occlusion
// from objects still picked by the original raycaster.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import plan from '../benchmarks/m74.json' with {type:'json'};

const browser=await chromium.launch({channel:'chrome'});
try{
 for(const port of process.argv.includes('--m81')?[4281,4282]:process.argv.includes('--m80')?[4280,4281]:process.argv.includes('--m79')?[4279,4280]:[4278,4279]){
  const p=await browser.newPage({viewport:plan.viewport});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:'+port+'/'+plan.query+(port===4282?'&m81=1':'')+'&preview=cockpit&cockpitinspect=1',{waitUntil:'domcontentloaded'});
  const views=p.getByLabel('Cockpit views');
  await views.waitFor({timeout:150000});
  await views.selectOption('Switches');
  await p.waitForTimeout(2200);
  for(const [x,y,label,gesture] of [[560,280,'Main bus'],[870,280,'Reserve bus'],[205,315,'Flight instruments','wheel'],[1220,300,'Radio supply']]){
   await p.mouse.move(x,y);
   if(gesture==='wheel')await p.mouse.wheel(0,-100);
   else await p.mouse.click(x,y);
   await p.waitForFunction(label=>JSON.parse(document.querySelector('#game').dataset.as33Me).last===label,label,{timeout:5000});
   console.log(port,label,gesture??'click');
  }
  const count=await p.locator('#game').evaluate(c=>JSON.parse(c.dataset.meNativeDeck).parts);
  assert.equal(count,port>=4279?285:71);
  assert.deepEqual(errors,[]);
  await p.close();
 }
}finally{await browser.close();}
