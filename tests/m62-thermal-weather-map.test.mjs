import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {field} from '../scripts/m28-field.mjs';
import {solarDirection} from '../src/atmosphere/solar-direction.js';
import {createFeederSampler,createThermalWeatherMap,weatherTexel,withThermalFeeders} from '../src/rendering/clouds/thermal-weather-map.js';

const wind={x:0,y:0},focus={x:0,z:0};
const cell=Object.freeze({x:0,z:0,cloudX:0,cloudZ:0,base:1550,cloudTop:2600,cloud:.7,
 cloudSupply:.7,cloudRadius:780,cloudLobe:.4,cloudAngle:0,cloudAspect:1.3});
// Approximate a requested texel centre near the origin. The cube face
// only departs from this tangent by a small fraction of a pixel here.
function offsetForTexel(i,j){
 const step=(6360000+583+cell.base)/(512*50*Math.SQRT2);
 return {x:(i+.5)*step,y:-(j+.5)*step};
}
function fixture(){
 const data=new Uint8Array(512*512*4);
 // Two independent asymmetric moisture patches and a tagged upper deck.
 for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){
  const k=4*((y+80)*512+x+90);
  data[k]=Math.max(0,245-9*x*x-12*y*y+4*x);
  data[k+101]=Math.max(0,240-7*x*x-6*y*y-3*y);
 }
 for(let i=0;i<data.length;i+=4){data[i+2]=123;data[i+3]=85;}
 const map=createThermalWeatherMap({width:512,height:512,data});
 const update=(sources,offset=wind,at=focus,cover=.48,fronts)=>map.update(sources,at,1250,583,offset,cover,fronts);
 const pixel=(x,z,c=0)=>map.data[4*((x&511)+(z&511)*512)+c];
 return {data,map,update,pixel};
}

test('native weather lattice follows east/south, datum and shader wind offset across the seam',()=>{
 const [x,y]=weatherTexel(0,0,0,wind);
 assert.deepEqual([x,y],[-.5,-.5]);
 const [u,v]=weatherTexel(500,-500,2000,wind);
 assert.ok(u<x&&v<y);
 const [a,b]=weatherTexel(500,-500,2000,{x:900,y:-600});
 assert.deepEqual([a,b],weatherTexel(-400,100,2000,wind));
 const {pixel,update}=fixture();
 update([cell]);
 for(const i of [-1,0])for(const j of [-1,0])assert.ok(pixel(i,j)>210);
 update([cell],{x:2000,y:-2000});
 assert.ok(pixel(11,11)>210);
 assert.equal(pixel(0,0),0);
});

test('only replenished condensation strengthens native lower channels, with wind shear aloft',()=>{
 const {data,map,update,pixel}=fixture();
 const original=data.slice();
 assert.equal(update([cell]).count,1);
 const strong=pixel(0,0);
 assert.ok(strong>200&&pixel(0,0,1)>200);
 update([{...cell,cloudSupply:0}]);
 assert.ok(pixel(0,0)>0&&pixel(0,0)<strong);
 update([{...cell,cloudTop:1630}]);
 assert.equal(pixel(0,0,1),0);
 update([{...cell,cloudShear:{x:1500,z:0}}]);
 assert.ok(pixel(-7,0,1)>pixel(0,0,1));
 assert.ok(pixel(-1,0)>pixel(-7,0));
 for(let i=2;i<data.length;i+=4)assert.ok(map.data[i]===123&&map.data[i+1]===85);
 assert.deepEqual(data,original);
 assert.deepEqual(update([]),{dirty:true,count:0});
 assert.deepEqual(map.data,original);
 assert.equal(update([]).dirty,false);
});

test('dry, distant and overcast columns keep Vanilla, including regional fronts',()=>{
 const {data,map,update}=fixture();
 for(const source of [{...cell,cloud:0},{...cell,cloudTop:1550},{...cell,cloudSupply:undefined},{...cell,cloudX:9100}]){
  assert.equal(update([source]).count,0);
 }
 for(const cover of [0,1])assert.equal(update([cell],wind,focus,cover).count,0);
 const fronts={x:0,z:0,spacing:1000,points:Array.from({length:25},()=>({depth:1250,low:1}))};
 assert.equal(update([cell],wind,focus,.48,fronts).count,0);
 assert.deepEqual(map.data,data);
 fronts.points[0].low=.48;
 assert.equal(update([cell],wind,focus,0,fronts).count,1);
 assert.notDeepEqual(map.data,data);
});

test('overlap is order independent, linked to parcels and stable as the camera moves',()=>{
 const {map,update}=fixture();
 const second={...cell,cloudX:320,cloudZ:250};
 update([cell,second]);
 const first=map.data.slice();
 update([second,cell,cell],wind,{x:400,z:100});
 assert.deepEqual(map.data,first);
});

test('background peaks recede locally and an active neighbour wins over a dying cap',()=>{
 const {map,data,update,pixel}=fixture();
 // Put the lower native peak under a patch of evaporating moisture.
 const offset=offsetForTexel(90,80);
 const remnant={...cell,cloudSupply:0};
 update([remnant],offset);
 const faded=pixel(90,80);
 assert.ok(faded>0&&faded<data[4*(90+80*512)]);
 assert.equal(pixel(115,80,1),240);
 update([cell,remnant],offset);
 assert.ok(pixel(90,80)>faded);
 const first=map.data.slice();
 update([remnant,remnant,cell],offset);
 assert.deepEqual(map.data,first);
 update([],offset);
 assert.deepEqual(map.data,data);
});

// Score map peaks separately from the screenshot pilot. Use a fixed
// 3 m/s ascent estimate across revisions, independent of pilot tuning.
function scorePeaks(bytes,air,position,offset,results,gap,speed=4,rise=3,veer=0){
 const {x,z,y}=position;
 const [u,v]=weatherTexel(x,z,y+583,offset);
 const metres=(6360000+y+583)/(512*50*Math.SQRT2);
 const at=(i,j)=>bytes[4*((i&511)+512*(j&511))];
 for(let j=Math.ceil(v-22);j<=v+22;j++)for(let i=Math.ceil(u-22);i<=u+22;i++){
  const peak=at(i,j);
  if(peak<220||peak<at(i-1,j)||peak<=at(i+1,j)||peak<at(i,j-1)||peak<=at(i,j+1))continue;
  const dx=(u-i)*metres,dz=(j-v)*metres;
  if(dx*dx+dz*dz>3800**2)continue;
  const riseTime=gap/rise,bearing=140*Math.PI/180+veer;
  const sample={x:x+dx+speed*riseTime*Math.sin(bearing),z:z+dz-speed*riseTime*Math.cos(bearing),y:y-gap};
  results.push(air.thermal(sample,false));
 }
}

// Prior M62 hit counts on the same preset, before selecting dominant
// patches. Offset the deeper samples to check different parcel phases.
for(const [gap,start,previousHits,previousPeaks] of [[100,0,477,965],[250,17,441,936],[500,17,388,936]]){
test('fed caps improve peak precision '+gap+' m below base without changing the lift sample',t=>{
 // Independent diagnostic. The cockpit pilot never receives this information.
 const sun=solarDirection(new Date('2026-06-21T12:00Z'),62.235,8.245278);
 const air=field({atmosphere:'strong',cloudBase:1750,windFrom:140,windMps:4,cover:.48,sun});
 const data=new Uint8Array(readFileSync('src/rendering/babylon/fields/weather.bin'));
 const map=createThermalWeatherMap({width:512,height:512,data});
 const route=[[0,0],[-14000,-21800],[-26000,-32000],[-39200,-47000],[-50289,-56554]];
 const weak=[],fed=[],vanilla=[],coupled=[];
 for(let time=start;time<2400;time+=30){
  const n=Math.floor(time/600),f=time/600-n;
  const [x,z]=route[n].map((v,i)=>v+(route[n+1][i]-v)*f);
  const bearing=(140+180)*Math.PI/180;
  const p={x,y:1750,z},offset={x:time*4*Math.sin(bearing),y:-time*4*Math.cos(bearing)};
  air.setTime(time);
  const cells=air.cloudSources(p,[]);
  const lift=air.thermal(p,false);
  map.update(withThermalFeeders(cells,air,p),p,1250,583,offset,.48);
  assert.equal(air.thermal(p,false),lift);
  scorePeaks(data,air,p,offset,vanilla,gap);
  scorePeaks(map.data,air,p,offset,coupled,gap);
  for(const c of cells){
   if(Math.hypot(c.x-x,c.z-z)>5000||c.cloud<.05)continue;
   const [i,j]=weatherTexel(c.cloudX,c.cloudZ,c.base+583,offset).map(Math.round);
   const k=4*((i&511)+512*(j&511));
   if(c.cloudSupply>.4)fed.push(map.data[k]-data[k]);
   if(c.cloudSupply<.2)weak.push(map.data[k]-data[k]);
  }
 }
 const mean=a=>a.reduce((sum,v)=>sum+v,0)/a.length;
 t.diagnostic('Mean change in low weather bytes for fed and weak caps '+[fed,weak].map(a=>mean(a).toFixed(1)+' (n='+a.length+')').join(' and '));
 assert.ok(fed.length>50&&weak.length>50);
 assert.ok(mean(fed)>mean(weak));
 const hits=rows=>rows.filter(w=>w>1).length;
 for(const [name,rows] of [['Vanilla',vanilla],['M62',coupled]]){
  t.diagnostic(name+' map peaks over 1 m/s thermal lift '+hits(rows)+'/'+rows.length);
  assert.ok(rows.length>100);
 }
 // Guard against improving the fraction just by erasing useful cues.
 assert.ok(hits(coupled)>previousHits*(gap===100?1:.9));
 assert.ok(hits(coupled)/coupled.length>previousHits/previousPeaks);
 assert.ok(hits(coupled)>hits(vanilla));
 assert.ok(hits(coupled)/coupled.length>hits(vanilla)/vanilla.length);
});
}

test('a dominant native patch is centred on the feeder instead of its secondary peak',()=>{
 const data=new Uint8Array(512*512*4);
 data[4*(512*30+30)]=238;
 data[4*(512*30+32)]=255;
 const map=createThermalWeatherMap({width:512,height:512,data});
 const offset=offsetForTexel(0,0);
 map.update([{...cell,cloudLobe:0,cloudAspect:1}],focus,1250,583,offset,.48);
 assert.equal(map.data[0],255);
 assert.ok(map.data[4*3]<220);
});

test('a weakening cap loses its shelf before the sheared moisture above it',()=>{
 const {update,pixel}=fixture();
 const offset=offsetForTexel(0,0);
 const observe=(cloudSupply,cloud=.55)=>{
  update([{...cell,cloud,cloudSupply}],offset);
  return [pixel(0,0),pixel(0,0,1)];
 };
 const [base,crown]=observe(.74);
 const [shelf,remnant]=observe(.37);
 const [spent,haze]=observe(.06);
 assert.ok(base>220&&crown>220);
 assert.ok(shelf<base*.4&&remnant>crown*.7);
 assert.ok(spent<shelf&&haze<remnant&&haze>spent);
 // Without a deep reservoir, the same weak supply cannot sustain a high deck.
 assert.ok(observe(.06,.20)[1]<haze*.4);
 // A return to the same state must not depend on renderer history.
 assert.deepEqual(observe(.74),[base,crown]);
});

test('the same supply seeds a stronger shelf under increasing than declining water',()=>{
 const {update,pixel}=fixture();
 // Both amounts saturate the water mask. Only the direction of the
 // condensate balance changes. A shallow cap should stay shallow.
 const at=cloud=>{
  update([{...cell,cloud,cloudSupply:.50,cloudTop:1640}]);
  assert.equal(pixel(0,0,1),0);
  return pixel(0,0);
 };
 assert.ok(at(.4)>at(.5)&&at(.5)>at(.7));
});

test('interpolating supply does not brighten the crown again as the base breaks up',()=>{
 const {update,pixel}=fixture();
 let last;
 for(let i=85;i>=0;i--){
  update([{...cell,cloud:.55,cloudSupply:i/100}]);
  const current=[pixel(0,0),pixel(0,0,1)];
  if(last)for(let c=0;c<2;c++)assert.ok(current[c]<=last[c]&&last[c]-current[c]<18,
   `channel ${c} changed from ${last[c]} to ${current[c]} at supply ${i/100}`);
  last=current;
 }
});

test('a sharp feeder midway between texels survives resampling without filling its surroundings',()=>{
 const data=new Uint8Array(512*512*4);
 data[4*(512*30+30)]=255;
 const map=createThermalWeatherMap({width:512,height:512,data});
 const source={...cell,cloudRadius:530,cloudAspect:1};
 // The zero-wind origin straddles both wrap seams. A one-texel
 // native peak would contribute only about 64 to each neighbour.
 const read=(x,y)=>map.data[4*((x&511)+512*(y&511))];
 map.update([source],focus,1250,583,wind,.48);
 const peak=read(0,0);
 assert.ok(peak>170&&peak<255);
 for(const x of [-1,0])for(const y of [-1,0])assert.equal(read(x,y),peak);
 assert.equal(read(1,1),0);
 map.update([{...source,cloudSupply:0}],focus,1250,583,wind,.48);
 assert.ok(read(0,0)<peak*.2);
});

test('only the lower patch follows the feeder and strong tilt stays bounded',()=>{
 const {map,update,pixel}=fixture();
 const source={...cell,cloudShear:{x:300,z:-500}};
 update([source]);
 const original=map.data.slice();
 update([{...source,sourceX:0,sourceZ:0}]);
 assert.deepEqual(map.data,original);
 // Source east and south of the cap, across the tile seam.
 update([{...source,sourceX:2200,sourceZ:2200}]);
 assert.ok(pixel(-1,0)>pixel(0,-1));
 const tilted=map.data.slice();
 for(let i=1;i<original.length;i+=4)assert.ok(tilted[i]===original[i]);
 update([{...source,sourceX:9000,sourceZ:9000}]);
 assert.deepEqual(map.data,tilted);
 update([{...source,sourceX:-2200,sourceZ:-2200}]);
 assert.ok(pixel(-1,0)<pixel(0,-1));
});

// Keep the fixed 3 m/s check above. Separately use the screenshot
// pilot's briefing estimate on a different set of times and at the
// larger vertical gaps encountered during the real-time crossings.
test('shallow peaks track lift below cloud base across three low-cover settings',t=>{
 const speed=8*.514444,bearing=(140+180)*Math.PI/180;
 const sun=solarDirection(new Date('2026-06-21T12:00Z'),62.235,8.245278);
 const data=new Uint8Array(readFileSync('src/rendering/babylon/fields/weather.bin'));
 const route=[[0,0],[-14000,-21800],[-26000,-32000],[-39200,-47000],[-50289,-56554]];
 // Pooled hits before subtexel restoration and feeder tilt, 2,219 peaks per gap.
 const cases=[[250,1385],[500,1202],[750,979],[850],[1000,655],[1200],[1250,348]];
 const samples=cases.map(()=>[]);
 for(const cover of [.48,.44,.52]){
  const map=createThermalWeatherMap({width:512,height:512,data});
  const air=field({atmosphere:'strong',cloudBase:1750,windFrom:140,windMps:speed,cover,sun});
  for(let time=11;time<2400;time+=30){
   const n=Math.floor(time/600),f=time/600-n;
   const [x,z]=route[n].map((v,i)=>v+(route[n+1][i]-v)*f);
   const p={x,y:1750,z},offset={x:time*speed*Math.sin(bearing),y:-time*speed*Math.cos(bearing)};
   air.setTime(time);
   map.update(withThermalFeeders(air.cloudSources(p,[]),air,p),p,1250,583,offset,cover);
   for(const [i,[gap]] of cases.entries())
    scorePeaks(map.data,air,p,offset,samples[i],gap,speed,2.1+.0005*gap,.11);
  }
 }
 for(const [i,[gap,previous]] of cases.entries()){
  const total=samples[i].length,hits=samples[i].filter(w=>w>1).length;
  const strong=samples[i].filter(w=>w>2).length;
  t.diagnostic(gap+' m below base, '+hits+'/'+total+' peaks over 1 m/s, '+strong+' over 2 m/s');
  if(previous)assert.ok(hits>previous&&hits/total>previous/2219);
  assert.ok(strong>0&&strong<hits);
 }
});

test('an unrelated upper shelf recedes beside a fed base without erasing a real second feeder',()=>{
 const {map,update,pixel,data}=fixture();
 // The native G maximum falls four texels to the right of the first
 // base. Make the first cloud too shallow to build a crown of its own.
 const offset=offsetForTexel(111,80);
 const first={...cell,cloudTop:1650};
 update([first],offset);
 assert.ok(pixel(111,80)>230);
 assert.ok(pixel(115,80,1)>0&&pixel(115,80,1)<.5*240);
 const neighbour={...cell,cloudX:-703};
 update([first,neighbour],offset);
 assert.ok(pixel(115,80,1)>225&&pixel(115,80)>230);
 const together=map.data.slice();
 update([neighbour,first],offset);
 assert.deepEqual(map.data,together);
 update([],offset);
 assert.deepEqual(map.data,data);
});

test('the shallow patch follows its own tilted plume even when ground wind points the other way',()=>{
 const {map,update,pixel}=fixture();
 const cap=Object.freeze({...cell,id:'site',ground:150,sourceX:-800,sourceZ:500});
 const level={...focus,y:cell.base};
 const observe=(x,z,strength)=>{
  const air={thermal:()=>strength,sources(p,evolve){
   assert.ok([1050,700,350].includes(p.y));
   assert.deepEqual(p,{...focus,y:p.y});
   assert.equal(evolve,false);
   // Keep the same imposed slope at every cross section.
   const scale=(level.y-p.y)/450;
   return [{id:'other',x:0,z:0,strength:4},{id:'site',x:x*scale,z:z*scale,strength,radius:120}];
  }};
  const cells=withThermalFeeders([cap],air,level);
  update(cells);
  return map.data.slice();
 };
 const east=observe(1300,-1000,3);
 assert.ok(pixel(-2,-1)>pixel(1,-1)&&pixel(-1,-2)>pixel(-1,1));
 const west=observe(-1300,1000,3);
 assert.ok(pixel(1,0)>pixel(-2,0)&&pixel(0,1)>pixel(0,-2));
 const weak=observe(-1300,1000,.2);
 for(let i=0;i<east.length;i+=4){
  for(let c=1;c<=3;c++)assert.ok(east[i+c]===west[i+c]&&east[i+c]===weak[i+c]);
 }
 const peak=bytes=>Math.max(...[-2,-1,0,1].flatMap(x=>[-2,-1,0,1].map(y=>bytes[4*((x&511)+512*(y&511))])));
 assert.ok(peak(weak)<.75*peak(west));
 assert.ok(peak(west)>230);
 assert.deepEqual(observe(-13000,10000,3),west);
 assert.deepEqual(observe(1300,-1000,3),east);
});

test('missing local lift weakens only connected low cloud candidates and fades to the original map at range',()=>{
 const air={sources:()=>[]};
 const cap={...cell,id:'lost',ground:0,sourceX:0,sourceZ:0};
 const ridge={...cap,cloudSupply:undefined};
 const at=x=>withThermalFeeders([cap,ridge],air,{x,z:0,y:1550});
 assert.equal(at(0)[1],ridge);
 assert.equal(at(0)[0].feeder.support,0);
 assert.equal(at(2600)[0].feeder.weight,1);
 assert.equal(at(3200)[0].feeder.weight,.5);
 assert.equal(at(3800)[0],cap);
 assert.equal(withThermalFeeders([cap],air,{...focus,y:400})[0],cap);
 assert.equal(withThermalFeeders([cap],air,{...focus,y:2200})[0],cap);
 const {map,update}=fixture();
 update([cap]);
 const old=map.data.slice();
 update(at(3800));
 assert.deepEqual(map.data,old);
});

test('a narrow updraft concentrates the lower shelf without narrowing the stored crown',()=>{
 const {map,update,pixel}=fixture();
 const cap={...cell,id:'plume',ground:0,sourceX:0,sourceZ:0,cloudRadius:1100,cloudAspect:1};
 const cells=radius=>withThermalFeeders([cap],{thermal:()=>3,sources:()=>[{id:cap.id,x:0,z:0,strength:3,radius}]},{...focus,y:1550});
 const offset=offsetForTexel(0,0);
 update(cells(500),offset);
 const broad=map.data.slice(),shoulder=pixel(3,0);
 update(cells(120),offset);
 assert.equal(pixel(0,0),255);
 assert.ok(pixel(3,0)<shoulder);
 for(let i=1;i<broad.length;i+=4)assert.equal(map.data[i],broad[i]);
});

test('reading feeder slices leaves the next thermal history and flight samples unchanged',()=>{
 const options={atmosphere:'strong',cloudBase:1750,windFrom:140,windMps:4,cover:.48};
 const a=field(options),b=field(options);
 let matched=0;
 for(const time of [0,5,10,17,20,240,900]){
  const p={x:-19000+time,y:1750,z:-21800};
  a.setTime(time);b.setTime(time);
  const caps=a.cloudSources(p,[]);
  assert.deepEqual(caps,b.cloudSources(p,[]));
  matched+=withThermalFeeders(caps,a,p).filter(c=>c.feeder?.support>0).length;
  for(const y of [750,1100,1450])assert.deepEqual(a.sample({...p,y},false),b.sample({...p,y},false));
 }
 assert.ok(matched>0);
});

test('strong lift at depth shapes the incoming edge even with identical cap supply',()=>{
 const level={...focus,y:1750};
 const cap=Object.freeze({...cell,id:'local',base:1750,ground:0,sourceX:0,sourceZ:0});
 const {map,update}=fixture();
 const views=[];
 for(const lift of [[3,0,0],[0,0,3],[3,3,3],[-1,-1,-1]]){
  const sampled=[];
  const air={
   sources({y},evolve){
    assert.equal(evolve,false);
    // Wind reverses in the lowest layer. The neighbouring plume
    // must never be substituted for the plume supplying the cap.
    return [{id:'other',x:0,z:0,strength:5},{id:'local',x:y===550?-900:900,z:0,strength:3,radius:130}];
   },
   thermal({x,y},evolve){
    assert.equal(evolve,false);
    assert.equal(x,y===550?-900:900);
    sampled.push(y);
    return lift[[1250,900,550].indexOf(y)];
   }
  };
  const [adjusted]=withThermalFeeders([cap],air,level);
  assert.deepEqual(sampled,[1250,900,550]);
  update([adjusted]);
  views.push({f:adjusted.feeder,data:map.data.slice()});
 }
 const [upper,lower,through,sink]=views;
 assert.ok(upper.f.dx>0&&lower.f.dx<0);
 assert.ok(through.f.support>lower.f.support&&lower.f.support>sink.f.support);
 assert.equal(sink.f.support,0);
 assert.notDeepEqual(upper.data,lower.data);
 for(let k=1;k<map.data.length;k+=4)assert.equal(through.data[k],sink.data[k]);
});

test('terrain under the drifted core excludes buried slices without counting them as sink',()=>{
 const cap={...cell,id:'a',sourceX:0,sourceZ:0,ground:0,base:1750};
 const sampled=[];
 const air={
  airSurface:()=>({atmosphereMsl:()=>1600,frame:{toSceneY:msl=>msl-583}}),
  sources:()=>[{id:'a',x:950,z:0,strength:3,radius:150}],
  thermal(p){sampled.push(p.y);return 3;}
 };
 const [adjusted]=withThermalFeeders([cap],air,{...focus,y:1750});
 assert.deepEqual(sampled,[1250]);
 assert.equal(adjusted.feeder.support,1);
});

test('the live sampler reuses only recent readings from the same core and clock',()=>{
 const sample=createFeederSampler();
 const caps=[{...cell,id:'site',sourceX:0,sourceZ:0,ground:0,base:1750}];
 let probes=0,x=100;
 const air={
  sources:()=>[{id:'site',x,z:0,strength:3,radius:120,sourceX:0,sourceZ:0}],
  thermal(p,evolve){assert.equal(evolve,false);probes++;return 2.5;}
 };
 const read=(time,y=1750)=>sample(caps,air,{...focus,y},time)[0].feeder;
 const first=read(0);
 x+=12;
 assert.notEqual(read(.5).dx,first.dx);
 assert.equal(probes,3);
 x+=60;
 read(1);
 assert.equal(probes,6);
 read(1.5,1760);
 assert.equal(probes,9);
 read(8,1760);
 assert.equal(probes,12);
 read(0,1760);
 assert.equal(probes,15);
});

test('regional sections stagger sounding work and refresh on a jump or weather change',()=>{
 const sample=createFeederSampler(),heights=[];
 const cap={...cell,id:'local',base:1750,sourceX:0,sourceZ:0,ground:0};
 const air={
  sources({y},evolve){
   assert.equal(evolve,false);
   heights.push(y);
   return [{id:cap.id,x:0,z:0,strength:3,radius:140}];
  },
  thermal:()=>3
 };
 const read=(time,x=0,y=1750,imported=true)=>{
  heights.length=0;
  const [s]=sample([cap],air,{x,y,z:0},time,imported);
  assert.equal(s.feeder.support,1);
  return heights.slice();
 };
 const p={...focus,y:1750};
 sample([{...cap,cloud:.015}],air,p,0,true);
 assert.deepEqual(heights,[]);
 assert.deepEqual(read(0),[1250,900,550]);
 assert.deepEqual(read(.5),[]);
 assert.deepEqual(read(1),[550]);
 assert.deepEqual(read(2),[900]);
 assert.deepEqual(read(3),[1250]);
 assert.deepEqual(read(3.5,150),[1250,900,550]);
 assert.deepEqual(read(3.6,150,1800),[1300,950,600]);
 assert.deepEqual(read(1,150,1800),[1300,950,600]);
 assert.deepEqual(read(1.1,150,1800,false),[1300,950,600]);
 assert.deepEqual(read(1.2,150,1800),[1300,950,600]);
});
