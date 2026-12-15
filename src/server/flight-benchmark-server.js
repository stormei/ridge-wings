import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
// Development-only, same-origin loopback capture. No remote telemetry.
export function flightBenchmarkServer(){return {name:'local-flight-benchmark',configureServer(server){
 server.middlewares.use('/__bjorli-flight-result',async(req,res)=>{
  const origin=req.headers.origin,host=req.headers.host;
  if(req.method!=='POST'||origin!==`http://${host}`||!/^127\.0\.0\.1:\d+$/.test(host||'')){res.statusCode=403;res.end('Local same-origin POST required');return;}
  try{let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1000000)throw new Error('Result too large');}
   const result=JSON.parse(raw);if(result.kind==='progress'&&(!['waiting','preparing','warming','measuring','complete','invalid'].includes(result.phase)||result.context?.width!==1920||result.context?.height!==1080))throw new Error('Invalid progress');if(!result.invalid&&result.kind!=='progress'&&(!Array.isArray(result.frameTimesMs)||!Array.isArray(result.flightTrack)||result.context?.width!==1920||result.context?.height!==1080))throw new Error('Invalid flight result');
   const folder=path.join(server.config.root,'reports','native-flight');await mkdir(folder,{recursive:true});const name=result.kind==='progress'?'bjorli-progress.json':`bjorli-${result.invalid?'invalid':'complete'}-${Date.now()}.json`;
   await writeFile(path.join(folder,name),JSON.stringify({...result,capturedBy:'same-origin local Vite server',receivedAt:new Date().toISOString()},null,2));res.setHeader('Content-Type','application/json');res.end(JSON.stringify({saved:`reports/native-flight/${name}`}));
  }catch(error){res.statusCode=400;res.end('Flight result rejected');}
 });
}};}
