import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,stat,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {EventEmitter} from 'node:events';
import {waterPresetServer} from '../src/server/water-preset-server.js';

test('startup migration does not rewrite presets or cause a reload loop',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'water-store-test-')),file=join(dir,'water-presets.json');
 try{
  let handler;waterPresetServer({file}).configureServer({middlewares:{use(path,fn){handler=fn;}}});
  const post=input=>new Promise(resolve=>{
   const req=new EventEmitter();req.method='POST';req.headers={'content-type':'application/json',host:'localhost'};
   const res={setHeader(){},end(body){resolve({code:this.statusCode,data:JSON.parse(body)});}};
   handler(req,res);req.emit('data',JSON.stringify(input));req.emit('end');
  });
  const preset={version:1,name:'My fjord water2',mode:'reference',tuning:{fine:.8}};
  assert.equal((await post({presets:[preset],default:preset})).code,200);
  const before=await stat(file,{bigint:true});
  for(let i=0;i<3;i++)assert.equal((await post({presets:[preset],default:preset,migrate:true})).code,200);
  const after=await stat(file,{bigint:true});
  assert.equal(after.mtimeNs,before.mtimeNs);assert.equal(after.ino,before.ino);
  const edited={...preset,tuning:{fine:1.2}};
  await post({presets:[edited]});
  assert.equal(JSON.parse(await readFile(file,'utf8')).presets[0].tuning.fine,1.2);
 }finally{await rm(dir,{recursive:true,force:true});}
});
