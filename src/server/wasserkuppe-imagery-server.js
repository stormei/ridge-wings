import {readFile,access} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';

export function validWasserkuppeTile(z,x,y){
 if(![z,x,y].every(Number.isInteger)||z<10||z>19||x<0||y<0||x>=2**z||y>=2**z)return false;
 const n=2**z,lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/n)))*180/Math.PI,lon=(x+.5)/n*360-180;
 // 120 km region plus one overview tile of padding for visible LOD edges.
 return Math.abs(lat-50.498772)<1.35&&Math.abs(lon-9.954028)<2.05;
}
export function wasserkuppeImageryServer(){
 let root,worker,seq=0;const pending=new Map(),requests=new Map();
 function download(z,x,y){
  if(!worker){
   worker=spawn(process.env.FLIGHTSIM_TERRAIN_PYTHON||resolve(root,'.venv-terrain/bin/python'),[resolve(root,'scripts/wasserkuppe-imagery.py'),'serve'],{stdio:['pipe','pipe','pipe']});
   createInterface({input:worker.stdout}).on('line',line=>{try{const r=JSON.parse(line),task=requests.get(r.id);if(task){requests.delete(r.id);r.error?task.reject(new Error(r.error)):task.resolve(r.path);}}catch{}});
   worker.stderr.on('data',data=>console.warn(String(data).trim()));
   const fail=error=>{worker=null;for(const t of requests.values())t.reject(error);requests.clear();};
   worker.stdin.on('error',fail);worker.on('error',fail);worker.on('exit',()=>fail(new Error('German imagery worker stopped')));
  }
  return new Promise((resolve,reject)=>{const id=++seq;requests.set(id,{resolve,reject});worker.stdin.write(JSON.stringify({id,tile:[z,x,y]})+'\n');});
 }
 function install(server){server.httpServer?.once('close',()=>worker?.kill());server.middlewares.use(async(req,res,next)=>{
  const m=/^\/api\/wasserkuppe-imagery\/(\d+)\/(\d+)\/(\d+)\.png$/.exec((req.url||'').split('?')[0]);if(!m)return next();
  if(req.method!=='GET'&&req.method!=='HEAD'){res.statusCode=405;return res.end();}
  const [z,x,y]=m.slice(1).map(Number);if(!validWasserkuppeTile(z,x,y)){res.statusCode=400;return res.end('Outside scenery area');}
  const key=`${z}/${x}/${y}`,file=resolve(root,`public/scenery/wasserkuppe/imagery/${key}.png`);
  try{
   try{await access(file);}catch{
    if(!pending.has(key))pending.set(key,download(z,x,y).finally(()=>pending.delete(key)));
    await pending.get(key);
   }
   const data=await readFile(file);res.setHeader('Content-Type','image/png');res.setHeader('Cache-Control','public, max-age=86400');res.end(req.method==='HEAD'?undefined:data);
  }catch(error){console.warn('Wasserkuppe public imagery unavailable',key,error.message);res.statusCode=502;res.end('Public German imagery temporarily unavailable');}
 });}
 return {name:'wasserkuppe-public-imagery-cache',configResolved(config){root=config.root;},configureServer:install,configurePreviewServer:install};
}
