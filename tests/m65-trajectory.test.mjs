import test from 'node:test';
import assert from 'node:assert/strict';
import {arrive,riseHistory,cloudGrowth} from '../src/simulation/thermal-trajectory.js';
import {createAdvectedColumns} from '../src/simulation/advected-moisture.js';
import {createMoistVolume} from '../src/rendering/clouds/moist-volume.js';
import {createThermalWeatherMap} from '../src/rendering/clouds/thermal-weather-map.js';

test('transport follows accumulated ascent through speed changes and ring wrap',()=>{
 const history=riseHistory(400,0);
 history.push(0,1);
 for(let t=0;t<100;t++)history.push(1,1);
 assert.equal(history.at(80),1);
 assert.equal(history.at(120),0);
 for(let t=0;t<70;t++)history.push(4,1);
 assert.equal(history.at(400),0);
 for(let t=0;t<20;t++)history.push(2,1);
 assert.equal(history.at(400),1);
 for(let i=0;i<500;i++)history.push(1,0);
 assert.equal(history.at(400),0);
});

test('a pulse takes three ascent intervals to reach base and cannot cross a missing section',()=>{
 const levels=[1750,1350,950,550].map(y=>({y,lift:5,rise:1}));
 levels[3].rise=0;
 const segments=[];
 const step=()=>arrive(segments,levels,1,0);
 assert.equal(step(),0);
 levels[3].rise=1;
 for(let i=0;i<295;i++)assert.equal(step(),0);
 for(let i=0;i<15;i++)step();
 assert.equal(step(),1);
 const stem=levels[1];
 levels[1]=null;
 assert.equal(step(),0);
 levels[1]=stem;
 assert.equal(step(),0);
});

const cap={id:'site',ground:0,sourceX:0,sourceZ:0,cloudX:0,cloudZ:0,cloud:.65,
 cloudTop:3000,base:1750,radius:180,storedHeat:.85,cloudRadius:720,cloudSupply:.7};
const focus={x:0,y:1750,z:0};
function fixture(){
 const read=createAdvectedColumns();
 const air={net:0,sources({y},evolve){
  assert.equal(evolve,false);
  return [{id:'site',x:(y-1750)*.5,z:Math.max(0,y-2150)*.7,strength:5,radius:180,top:3000}];
 },thermal(){return this.net}};
 return {air,read:t=>read([cap],air,focus,t,'strong')[0]};
}

test('growth travels up the bent core before reaching the crown in both Takram inputs',()=>{
 const {air,read}=fixture();
 const grid=createMoistVolume();
 const data=new Uint8Array(512*512*4);
 for(let j=-4;j<=4;j++)for(let i=-4;i<=4;i++){
  const k=4*((80+j)*512+90+i);
  data[k]=data[k+1]=255-6*(i*i+j*j);
 }
 const map=createThermalWeatherMap({width:512,height:512,data});
 function draw(s){
  const c=s.moistColumn;
  grid.update([s],focus,1250,.44,null,{set(){}});
  map.update([s],focus,1250,583,{x:0,y:0},.44,null,true);
  const peak=channel=>{
   let n=0;
   for(let i=channel;i<data.length;i+=4)if(!data[i])n=Math.max(n,map.data[i]);
   return n;
  };
  const layer=k=>grid.bytes.subarray(2*128*128*k,2*128*128*(k+1)).filter((_,i)=>i%2===0);
  return {foot:peak(0),head:peak(1),bottom:Math.max(...layer(5)),top:Math.max(...layer(11)),
   aloft:cloudGrowth(c,s,800),middle:cloudGrowth(c,s,400)};
 }
 let s=read(0);
 const initial=draw(s);
 air.net=3;
 for(let i=1;i<=125;i++)s=read(i);
 const early=draw(s);
 assert.ok(early.foot>initial.foot&&early.bottom>initial.bottom);
 assert.equal(early.head,initial.head);
 assert.equal(early.top,initial.top);
 assert.ok(early.middle.x>100&&early.aloft.z>100);
 for(let i=126;i<=300;i++)s=read(i);
 const mature=draw(s);
 assert.ok(mature.aloft.rising>.9&&mature.head>early.head&&mature.top>early.top);
 air.net=-2;
 for(let i=301;i<=430;i++)s=read(i);
 const fading=draw(s);
 assert.ok(fading.foot<mature.foot&&fading.aloft.rising>.9);
 assert.equal(read(0).moistColumn.path.water.at(800),0);
});
