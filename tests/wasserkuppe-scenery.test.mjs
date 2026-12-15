import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {imageryUrl} from '../src/scenery/swiss-scenery.js';
import {validWasserkuppeTile,wasserkuppeImageryServer} from '../src/server/wasserkuppe-imagery-server.js';
import {CONDITION_SITES} from '../src/atmosphere/soaring-condition-data.js';
import {flightStartConfig} from '../src/flight/flight-start.js';
test('Wasserkuppe uses bounded public German imagery and local flight settings',()=>{
 assert.equal(imageryUrl('wasserkuppe',19,276640,176673),'/api/wasserkuppe-imagery/19/276640/176673.png');
 assert.deepEqual(CONDITION_SITES.wasserkuppe,[50.498772,9.954028,902,'Europe/Berlin']);
 assert.equal(flightStartConfig('wasserkuppe').headingDeg,60);
 assert.ok(validWasserkuppeTile(11,1080,690));
 for(const t of [[19,1,1],[20,1,1],[11,-1,690],[11,1080.5,690]])assert.equal(validWasserkuppeTile(...t),false);
});
test('Wasserkuppe is selectable and preserves photographic colours',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 assert.match(read('index.html'),/data-destination="wasserkuppe"/);
 assert.match(read('src/app/bootstrap.js'),/'wasserkuppe'/);
 assert.match(read('src/app/game.js'),/naturalPhotoTerrain=\['aubenasson','wasserkuppe'\]/);
 assert.match(read('src/app/game.js'),/photographicTerrain=naturalPhotoTerrain\?createPhotographicTerrain/);
});
test('120 km regional overview and six native detail checks download without ordering',()=>{
 const r=JSON.parse(readFileSync(new URL('../reports/wasserkuppe-imagery-tile-audit.json',import.meta.url)));
 assert.equal(r.radiusKm,120);assert.equal(r.overviewFullyMissingPixelsInsideCircle,0);assert.equal(r.nativeScaleChecks.length,6);assert.deepEqual(r.failed,[]);assert.ok(r.overviewCount>300);
 for(const t of r.tiles){const b=readFileSync(new URL(`../public/scenery/wasserkuppe/imagery/${t.z}/${t.x}/${t.y}.png`,import.meta.url));assert.equal(b.subarray(1,4).toString(),'PNG');}
});
test('local imagery handler serves cached PNG and rejects invalid requests',async()=>{
 const p=wasserkuppeImageryServer();p.configResolved({root:new URL('..',import.meta.url).pathname});let handler;
 p.configureServer({middlewares:{use(fn){handler=fn;}}});
 const call=url=>new Promise((resolve,reject)=>{const headers={};Promise.resolve(handler({url,method:'GET'},{setHeader(k,v){headers[k]=v;},end(data){resolve({status:this.statusCode||200,headers,data});}},()=>resolve({next:true}))).catch(reject);});
 const r=await call('/api/wasserkuppe-imagery/11/1080/690.png');assert.equal(r.status,200);assert.equal(r.headers['Content-Type'],'image/png');
 assert.equal((await call('/api/wasserkuppe-imagery/19/1/1.png')).status,400);assert.ok((await call('/other')).next);
});
