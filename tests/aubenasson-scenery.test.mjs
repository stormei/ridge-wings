import {createRunway} from '../src/flight/site-runway.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {imageryUrl,ignImageryUrl} from '../src/scenery/swiss-scenery.js';
import {flightStartConfig,flightStartPreview} from '../src/flight/flight-start.js';
import {CONDITION_SITES} from '../src/atmosphere/soaring-condition-data.js';
test('Aubenasson requests public IGN RGB tiles with correct Web Mercator addressing',()=>{
 assert.equal(imageryUrl('aubenasson',19,269651,189229),'/api/ign-imagery/19/269651/189229.jpg');
 const u=new URL(ignImageryUrl(19,269651,189229));
 assert.equal(u.origin,'https://data.geopf.fr');
 assert.equal(u.searchParams.get('LAYER'),'ORTHOIMAGERY.ORTHOPHOTOS');
 assert.equal(u.searchParams.get('TILEMATRIXSET'),'PM_0_19');
 assert.equal(u.searchParams.get('TILEMATRIX'),'19');
 assert.equal(u.searchParams.get('TILECOL'),'269651');assert.equal(u.searchParams.get('TILEROW'),'189229');
 assert.equal(u.searchParams.get('FORMAT'),'image/jpeg');
 assert.equal(u.username,'');assert.equal(u.searchParams.has('apikey'),false);
});
test('Aubenasson has local flight conditions and an eastbound launch above terrain',()=>{
 assert.deepEqual(CONDITION_SITES.aubenasson,[44.69531,5.15479,246,'Europe/Paris']);
 assert.equal(flightStartConfig('aubenasson').headingDeg,90);
 const p=flightStartPreview('aubenasson','free','ls8',()=>220,null,3000);
 assert.ok(Math.abs(p.y-1134.4)<.001);assert.equal(p.x,0);assert.equal(p.z,0);
});
test('Aubenasson is selectable and uses a photographic grass runway',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(html,/data-destination="aubenasson"/);
 const runtime=readFileSync(new URL('../src/app/game.js',import.meta.url),'utf8');
 assert.match(runtime,/aubenasson:\{icao:'LFJF'.*surface:'grass'/);
 const renderer={materials:{},capabilities:{getMaxAnisotropy:()=>1}};
 const strip=createRunway({},renderer,{headingDeg:90,widthM:80,runwayM:750,surface:'grass'},'aubenasson',false);
 assert.equal(strip.runwayGroup.children.length,1);
 assert.equal(strip.runwayGroup.children[0].visible,false);
 strip.dispose();
});

const source=new URL('../source-data/aubenasson/',import.meta.url);
const read=name=>readFileSync(new URL(name,source),'utf8');
const area=JSON.parse(read('flight-area.geojson'));

test('the 120 km Aubenasson region has 20 cm RGB archive links in every IGN catalogue',()=>{
 assert.equal(area.properties.radiusKm,120);
 const [lat,lon]=CONDITION_SITES.aubenasson;
 // The simplified boundaries have vertices well inside each overlapping
 // department. The full projection and HTTP checks live in imagery-audits.mjs.
 const nearby=([x,y])=>111.32*Math.hypot(y-lat,(x-lon)*Math.cos((lat+y)*Math.PI/360))<=area.properties.radiusKm;
 const zones=JSON.parse(read('departments.geojson')).features.filter(({geometry})=>{
  const rings=geometry.type==='Polygon'?geometry.coordinates:geometry.coordinates.flat();
  return rings.some(ring=>ring.some(nearby));
 }).map(({properties})=>'D'+properties.code.padStart(3,'0')).sort();
 assert.equal(zones.length,15);
 const feeds=readdirSync(source).filter(name=>name.endsWith('-download.xml'));
 assert.deepEqual(feeds.map(name=>name.slice(0,4).toUpperCase()).sort(),zones);
 for(const name of feeds){
  const feed=read(name),zone=name.slice(0,4).toUpperCase();
  const edition=feed.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(edition?.includes('_RVB-0M20_JP2-E080_LAMB93_'+zone+'_'),name);
  assert.ok(read(name.replace('-download','-catalog')).includes(edition),name);
  const links=[...feed.matchAll(/<link [^>]*rel="section"[^>]*>/g)];
  assert.ok(links.length>0,name);
  for(const [link] of links){
   assert.ok(link.includes('href="https://data.geopf.fr/telechargement/download/BDORTHO/'+edition+'/'),link);
   assert.match(link,/gpf_dl:length="[1-9]\d*"/);
  }
 }
});

test('Aubenasson routes the entire regional overview and all 25 native detail samples',()=>{
 const ring=area.geometry.coordinates[0];
 const xs=ring.map(([lon])=>Math.floor((lon+180)/360*4096));
 const ys=ring.map(([,lat])=>Math.floor((1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*2048));
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 assert.deepEqual([left,right,top,bottom],[2089,2123,1460,1495]);
 for(let x=left;x<=right;x++)for(let y=top;y<=bottom;y++){
  assert.equal(imageryUrl('aubenasson',12,x,y),`/scenery/aubenasson/imagery/12/${x}/${y}.jpg`);
 }
 // WGS84 z19 tile addresses from cache-aubenasson-imagery.py at the airfield
 // and at 45 degree bearings on the 40, 80 and 119.5 km rings.
 const samples=[
  [269651,189225],
  [269651,188485],[270173,188703],[270386,189227],[270168,189746],[269651,189960],[269133,189746],[268916,189227],[269129,188703],
  [269651,187741],[270699,188182],[271121,189234],[270681,190268],[269651,190691],[268620,190268],[268181,189234],[268602,188182],
  [269651,187001],[271224,187667],[271846,189245],[271183,190783],[269651,191408],[268118,190783],[267455,189245],[268078,187667],
 ];
 assert.equal(new Set(samples.map(String)).size,25);
 for(const [x,y] of samples){
  assert.equal(imageryUrl('aubenasson',19,x,y),`/api/ign-imagery/19/${x}/${y}.jpg`);
 }
});
