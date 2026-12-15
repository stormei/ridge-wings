import test from 'node:test';import assert from 'node:assert/strict';
import {flightBenchmarkServer} from '../src/server/flight-benchmark-server.js';
test('native result endpoint rejects cross-origin writes and unexpected methods',async()=>{
 let handler;flightBenchmarkServer().configureServer({middlewares:{use(path,fn){assert.equal(path,'/__bjorli-flight-result');handler=fn;}},config:{root:'/tmp'}});
 for(const headers of [{host:'127.0.0.1:4175',origin:'https://outside.example'},{host:'evil.example',origin:'http://evil.example'}]){
  let ended=false;const res={end(){ended=true;}};await handler({method:'POST',headers},res);assert.equal(res.statusCode,403);assert.ok(ended);
 }
 const res={end(){}};await handler({method:'GET',headers:{host:'127.0.0.1:4175',origin:'http://127.0.0.1:4175'}},res);assert.equal(res.statusCode,403);
});

test('valid same-origin flight capture writes a local report with raw frame times',async()=>{
 const {mkdtemp,readFile,readdir,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const path=await import('node:path');
 const root=await mkdtemp(path.join(tmpdir(),'bjorli-capture-test-'));
 try{let handler;flightBenchmarkServer().configureServer({middlewares:{use(route,fn){handler=fn;}},config:{root}});
 const result={context:{width:1920,height:1080},frameTimesMs:[16,17,18],flightTrack:[{position:{x:1,y:200,z:3}}]};
 const req={method:'POST',headers:{host:'127.0.0.1:4175',origin:'http://127.0.0.1:4175'},async *[Symbol.asyncIterator](){yield JSON.stringify(result);}};
 let body='';await handler(req,{setHeader(){},end(value){body=value;}});const response=JSON.parse(body);assert.match(response.saved,/reports\/native-flight\/bjorli-complete-/);
 const saved=JSON.parse(await readFile(path.join(root,response.saved),'utf8'));assert.deepEqual(saved.frameTimesMs,result.frameTimesMs);assert.ok(saved.receivedAt);
 }finally{await rm(root,{recursive:true,force:true});}
});
