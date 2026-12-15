import test from 'node:test';import assert from 'node:assert/strict';
import {createSoaringWeather} from '../src/atmosphere/soaring-weather.js';
const calm=f=>f.configure({windMps:0,turbulence:0,sun:{x:0,y:1,z:0},cover:0});
test('thermal field is deterministic and independent of observer/camera movement',()=>{
 const f=createSoaringWeather({height:()=>0});calm(f);f.setTime(230);
 const p={x:0,y:700,z:0},before=f.thermal(p);f.sources({x:9000,y:700,z:8000});assert.equal(f.thermal(p),before);
 const g=createSoaringWeather({height:()=>0});calm(g);g.setTime(230);assert.deepEqual(g.sample(p),f.sample(p));
});
test('solar thermals stop at night and do not originate over mapped water',()=>{
 const f=createSoaringWeather({height:()=>0});calm(f);assert.ok(f.sources({x:0,y:700,z:0}).length>0);
 f.configure({sun:{x:0,y:-.1,z:1}});assert.equal(f.sources({x:0,y:700,z:0}).length,0);
 const w=createSoaringWeather({height:()=>0,isWater:()=>true});calm(w);assert.equal(w.sources({x:0,y:700,z:0}).length,0);
});
test('core lifts, surrounding air sinks, and thermals stop above the mixing cap',()=>{
 const f=createSoaringWeather({height:()=>0});calm(f);const t=f.sources({x:0,y:700,z:0})[0];
 assert.ok(f.thermal({x:t.x,y:700,z:t.z})>0);
 assert.ok(f.thermal({x:t.x+t.radius*3,y:700,z:t.z})<0);
 assert.equal(f.thermal({x:t.x,y:2200,z:t.z}),0);
});
test('convective gusts concentrate at a thermal edge and share a coherent field across the wings',()=>{
 const field=createSoaringWeather({height:()=>0});
 calm(field);field.configure({atmosphere:'fair',turbulence:.6});field.setTime(900);
 const y=700,source=field.sources({x:0,y,z:0}).find(s=>s.id==='0:0');
 const core=field.convectiveAir({x:source.x,y,z:source.z},false);
 const edge={x:source.x+source.radius,y,z:source.z};
 const a=field.convectiveAir(edge,false),b=field.convectiveAir({...edge,x:edge.x+1},false);
 assert.ok(a.amplitude>core.amplitude*2);
 assert.ok(Math.abs((a.up-a.thermal)-(b.up-b.thermal))<.1);
 assert.equal(field.sample(edge,false).convectiveGust,a.up-a.thermal);
 field.configure({turbulence:0});
 const still=field.convectiveAir(edge,false);
 assert.equal(still.up,still.thermal);
});
test('windward slope rises, wind reversal sinks, and ridge influence decays with height',()=>{
 const f=createSoaringWeather({height:x=>x*.2});f.configure({sun:{x:0,y:-1,z:0},windFrom:270,windMps:8,turbulence:0});
 const low=f.sample({x:0,y:150,z:0}),high=f.sample({x:0,y:1500,z:0});assert.ok(low.ridge>0);assert.ok(high.ridge<low.ridge*.2);
 f.configure({windFrom:90});assert.ok(f.sample({x:0,y:150,z:0}).ridge<0);
});
test('sun-facing slopes generate stronger sources than shaded aspects',()=>{
 const a=createSoaringWeather({height:x=>-.2*x}),b=createSoaringWeather({height:x=>.2*x});
 for(const f of [a,b])f.configure({windMps:0,cloudBase:5000,sun:{x:.9,y:.4,z:0}});
 const total=f=>f.sources({x:0,y:700,z:0}).reduce((s,t)=>s+t.strength,0);assert.ok(total(a)>total(b));
});
test('lee shelter increases mechanical turbulence and wind tilts rising columns',()=>{
 const f=createSoaringWeather({height:x=>400*Math.exp(-(((x+650)/250)**2))});f.configure({windFrom:270,windMps:8});
 assert.ok(f.sample({x:0,y:80,z:0}).shelter>.5);
 const g=createSoaringWeather({height:()=>0});g.configure({windFrom:270,windMps:8});
 const low=g.sources({x:0,y:200,z:0})[0],high=g.sources({x:0,y:900,z:0}).find(t=>t.id===low.id);assert.ok(high.x>low.x);
});
test('afternoon ground heat and dry surfaces strengthen otherwise equal thermals',()=>{
 const morning=createSoaringWeather({height:()=>0,landClass:()=>1}),afternoon=createSoaringWeather({height:()=>0,landClass:()=>6});
 for(const f of [morning,afternoon]){f.setTime(210);f.configure({windMps:0,cover:0,sun:{x:0,y:.75,z:.3}});}
 morning.configure({hourOfDay:9});afternoon.configure({hourOfDay:14});
 const total=f=>f.sources({x:0,y:700,z:0}).reduce((sum,t)=>sum+t.strength,0);
 assert.ok(total(afternoon)>total(morning)*1.35);
});
test('rising ground ahead starts a windward lift band before the slope',()=>{
 const terrain=x=>Math.max(0,Math.min(360,(x+200)*.6));
 const f=createSoaringWeather({height:terrain});f.configure({sun:{x:0,y:-1,z:0},windFrom:270,windMps:9,turbulence:0});
 const before=f.sample({x:-500,y:100,z:0});
 assert.ok(before.ridge>.2);
});
test('terrain cache remains bounded across a long cross-country flight',()=>{
 const f=createSoaringWeather({height:(x,z)=>Math.sin(x/300)*20+Math.cos(z/500)*15});calm(f);
 for(let x=0;x<100000;x+=2000){f.setTime(x/30);f.cloudSources({x,y:900,z:x*.25});f.sample({x,y:900,z:x*.25});}
 assert.ok(f.stats().cachedTerrainCells<=1024);
});
test('moderate cloud cover creates both capped and blue thermals',()=>{
 const f=createSoaringWeather({height:()=>0});f.setTime(230);f.configure({windMps:0,cover:.38,sun:{x:0,y:1,z:0}});
 const sources=f.sources({x:0,y:1500,z:0}),capped=sources.filter(source=>source.cloud>0);
 assert.ok(capped.length>0&&capped.length<sources.length);
 assert.ok(capped.every(source=>source.cloudRadius>source.radius&&source.cloudDevelopment>0));
});
test('clear skies retain lift but create no thermal cloud caps',()=>{
 const f=createSoaringWeather({height:()=>0});calm(f);f.setTime(230);
 const sources=f.sources({x:0,y:1500,z:0});
 assert.ok(sources.length>0);assert.ok(sources.every(t=>t.cloud===0));
});
test('a distant ridge shades otherwise level trigger ground from low sun',()=>{
 const flat=createSoaringWeather({height:()=>0});
 const shaded=createSoaringWeather({height:x=>x>3600?2600:0});
 for(const f of [flat,shaded]){f.configure({windMps:0,cover:0,cloudBase:1800,sun:{x:1,y:.25,z:0}});f.setTime(230);}
 const exposed=flat.sources({x:0,y:700,z:0}).filter(t=>t.sourceX>500&&t.sourceX<1300);
 const dark=shaded.sources({x:0,y:700,z:0});
 assert.ok(exposed.length>0);
 for(const t of exposed){const other=dark.find(s=>s.id===t.id);assert.ok(!other||other.strength<t.strength*.3);}
});
test('strong wind retains lift beneath an advected cloud beyond the old search radius',()=>{
 const f=createSoaringWeather({height:()=>0});f.configure({windFrom:270,windMps:20,turbulence:0,cloudBase:2000,sun:{x:0,y:1,z:0}});f.setTime(230);
 const source=f.sources({x:0,y:1500,z:0}).find(t=>t.strength>1&&t.x-t.sourceX>2600);
 assert.ok(source);assert.ok(f.thermal({x:source.x,y:1500,z:source.z})>.3);
});
