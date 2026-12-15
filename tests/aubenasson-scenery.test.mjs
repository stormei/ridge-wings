import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
 assert.match(runtime,/aubenasson:\{icao:'LFJF'/);assert.match(runtime,/if\(AIRPORT.surface==='grass'\)runway.visible=false/);
});
test('the complete 120 km circle has public 20 cm RGB department archives',()=>{
 const report=JSON.parse(readFileSync(new URL('../reports/aubenasson-imagery-coverage.json',import.meta.url)));
 assert.equal(report.radiusKm,120);assert.equal(report.outsideFranceKm2,0);assert.ok(report.nearestFrenchBoundaryKm>120);
 assert.equal(report.departments.length,15);
 for(const d of report.departments){assert.equal(d.pixelM,.2);assert.equal(d.directArchiveHeadStatus,200);assert.ok(d.files.length>0);assert.ok(d.files.every(f=>f.url.startsWith('https://data.geopf.fr/telechargement/download/BDORTHO/')));}
});
test('downloaded overview covers the region and all 25 detail checks succeeded',()=>{
 const audit=JSON.parse(readFileSync(new URL('../reports/aubenasson-imagery-tile-audit.json',import.meta.url)));
 assert.equal(audit.radiusKm,120);assert.equal(audit.highDetailChecks,25);assert.deepEqual(audit.flatTiles,[]);
 const b=audit.rectangle;assert.equal(audit.tileCount,(b.right-b.left+1)*(b.bottom-b.top+1)+25);
 for(let x=b.left;x<=b.right;x++)for(let y=b.top;y<=b.bottom;y++){
  const u=imageryUrl('aubenasson',12,x,y);assert.ok(u.startsWith('/scenery/aubenasson/'));
  const bytes=readFileSync(new URL('../public'+u,import.meta.url));assert.equal(bytes.readUInt16BE(0),0xffd8);
 }
});
test('the local imagery cache serves downloaded tiles and rejects out-of-region requests',async()=>{
 const {ignImageryServer}=await import('../src/server/ign-imagery-server.js');
 const plugin=ignImageryServer();plugin.configResolved({root:new URL('..',import.meta.url).pathname});let handler;
 plugin.configureServer({middlewares:{use(fn){handler=fn;}}});
 const call=url=>new Promise((resolve,reject)=>{const headers={};const res={statusCode:200,setHeader(k,v){headers[k]=v;},end(data){resolve({status:this.statusCode,headers,data});}};Promise.resolve(handler({url,method:'GET'},res,()=>resolve({next:true}))).catch(reject);});
 const cached=await call('/api/ign-imagery/12/2100/1480.jpg');assert.equal(cached.status,200);assert.equal(cached.headers['Content-Type'],'image/jpeg');assert.equal(cached.data.readUInt16BE(0),0xffd8);
 assert.equal((await call('/api/ign-imagery/19/1/1.jpg')).status,400);
 assert.equal((await call('/api/ign-imagery/25/1/1.jpg')).status,400);
 assert.equal((await call('/unrelated')).next,true);
});
