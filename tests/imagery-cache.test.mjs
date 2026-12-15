import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {ignImageryServer} from '../src/server/ign-imagery-server.js';
import {wasserkuppeImageryServer} from '../src/server/wasserkuppe-imagery-server.js';

// The Vite handlers must return the exact cached bytes. Use existing project
// images as payloads in isolated directories, independent of local downloads.
for(const {site,create,route,tile,fixture,type} of [
 {site:'aubenasson',create:ignImageryServer,route:'/api/ign-imagery/',tile:'12/2100/1480.jpg',
  fixture:'assets/locations/aubenasson.jpg',type:'image/jpeg'},
 {site:'wasserkuppe',create:wasserkuppeImageryServer,route:'/api/wasserkuppe-imagery/',tile:'11/1080/690.png',
  fixture:'scenery/molde-longflight/0-0.png',type:'image/png'},
]){
 test(`${site} imagery serves cached tiles and rejects out-of-region requests`,async t=>{
  const root=mkdtempSync(join(tmpdir(),'ridgewings-imagery-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const data=readFileSync(new URL('../public/'+fixture,import.meta.url));
  const file=join(root,'public','scenery',site,'imagery',tile);
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,data);

  const plugin=create();
  plugin.configResolved({root});
  let handler;
  plugin.configureServer({middlewares:{use(fn){handler=fn;}}});
  async function call(url,method='GET'){
   const res={statusCode:200,headers:{},setHeader(k,v){this.headers[k]=v;},end(body){this.data=body;}};
   await handler({url,method},res,()=>{res.next=true;});
   return res;
  }
  const cached=await call(route+tile);
  assert.equal(cached.statusCode,200);
  assert.equal(cached.headers['Content-Type'],type);
  assert.deepEqual(cached.data,data);
  const head=await call(route+tile,'HEAD');
  assert.equal(head.statusCode,200);
  assert.equal(head.headers['Content-Type'],type);
  assert.equal(head.data,undefined);
  const extension=tile.slice(-4);
  assert.equal((await call(route+'19/1/1'+extension)).statusCode,400);
  assert.equal((await call(route+'25/1/1'+extension)).statusCode,400);
  assert.equal((await call(route+tile,'POST')).statusCode,405);
  assert.equal((await call('/unrelated')).next,true);
 });
}
