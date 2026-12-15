import {readFile,mkdir,writeFile,rename} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {ignImageryUrl} from '../scenery/swiss-scenery.js';
const run=promisify(execFile);
// Fixed public IGN source, bounded to the Aubenasson scenery region.
export function ignImageryServer(){
 let root;const pending=new Map(),queue=[];let active=0;
 const schedule=job=>new Promise((resolve,reject)=>{queue.push({job,resolve,reject});drain();});
 function drain(){while(active<4&&queue.length){const task=queue.shift();active++;task.job().then(task.resolve,task.reject).finally(()=>{active--;drain();});}}
 function install(server){server.middlewares.use(async(req,res,next)=>{
  const match=/^\/api\/ign-imagery\/(\d+)\/(\d+)\/(\d+)\.jpg$/.exec((req.url||'').split('?')[0]);if(!match)return next();
  if(req.method!=='GET'&&req.method!=='HEAD'){res.statusCode=405;return res.end();}
  const [z,x,y]=match.slice(1).map(Number),n=2**z,lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/n)))*180/Math.PI,lon=(x+.5)/n*360-180;
  if(z<10||z>19||x>=n||y>=n||Math.abs(lat-44.69531)>1.9||Math.abs(lon-5.15479)>2.7){res.statusCode=400;return res.end('Outside scenery area');}
  const key=`${z}/${x}/${y}`,file=resolve(root,`public/scenery/aubenasson/imagery/${key}.jpg`);
  try{
   let data;try{data=await readFile(file);}catch(error){if(error.code!=='ENOENT')throw error;}
   if(!data){
    if(!pending.has(key))pending.set(key,schedule(async()=>{
     const url=ignImageryUrl(z,x,y);
     const {stdout}=await run('curl',['--fail','--silent','--show-error','--retry','2','--retry-delay','1','--max-time','25',url],{encoding:'buffer',maxBuffer:1048576});
     if(stdout.length<4||stdout[0]!==255||stdout[1]!==216)throw new Error('IGN did not return JPEG imagery');
     await mkdir(dirname(file),{recursive:true});const temp=`${file}.${process.pid}.tmp`;await writeFile(temp,stdout);await rename(temp,file);return stdout;
    }).finally(()=>pending.delete(key)));
    data=await pending.get(key);
   }
   res.setHeader('Content-Type','image/jpeg');res.setHeader('Cache-Control','public, max-age=86400');res.end(req.method==='HEAD'?undefined:data);
  }catch(error){console.warn('IGN imagery download failed',key,error.message);res.statusCode=502;res.end('IGN imagery temporarily unavailable');}
 });}
 return {name:'ign-public-imagery-cache',configResolved(config){root=config.root;},configureServer:install,configurePreviewServer:install};
}
