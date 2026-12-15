import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';

// Local development persistence, shared by browsers. The public snapshot also
// ships in production builds; editing a deployed site still needs a backend.
export function waterPresetServer({file=resolve('public/water-presets.json')}={}){
 let queue=Promise.resolve();
 const read=async()=>{try{return JSON.parse(await readFile(file,'utf8'));}catch{return {version:1,presets:[],default:null};}};
 const valid=p=>p&&typeof p.name==='string'&&p.name.length<=80&&['standard','realistic','advanced','reference','summer'].includes(p.mode)&&p.tuning&&typeof p.tuning==='object'&&Object.values(p.tuning).every(v=>typeof v==='number'&&Number.isFinite(v));
 return {name:'water-preset-store',configureServer(server){server.middlewares.use('/api/water-presets',(req,res)=>{
  const send=(code,data)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(data));};
  if(req.method==='GET'){read().then(x=>send(200,x));return;}
  if(req.method!=='POST'){send(405,{error:'Method not allowed'});return;}
  if((req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)||!String(req.headers['content-type']).startsWith('application/json')){send(403,{error:'Same-origin JSON required'});return;}
  let body='';req.on('data',chunk=>{body+=chunk;if(body.length>100000)req.destroy();});
  req.on('end',()=>{let input;try{input=JSON.parse(body);if(!Array.isArray(input.presets)||input.presets.length>100||!input.presets.every(valid)||('default' in input&&input.default!==null&&!valid(input.default)))throw Error();}catch{send(400,{error:'Invalid presets'});return;}
   queue=queue.catch(()=>{}).then(async()=>{const data=await read(),before=JSON.stringify(data);
    for(const p of input.presets){const i=data.presets.findIndex(x=>x.name===p.name);const clean={version:1,name:p.name,mode:p.mode,tuning:p.tuning};if(i<0)data.presets.push(clean);else if(!input.migrate)data.presets[i]=clean;}
    if('default' in input&&(!input.migrate||!data.default))data.default=input.default;
    // Startup migration is idempotent: writing unchanged data triggers Vite
    // reloads, which run this same migration again.
    if(JSON.stringify(data)!==before){await mkdir(dirname(file),{recursive:true});await writeFile(file+'.tmp',JSON.stringify(data,null,2)+'\n');await rename(file+'.tmp',file);}
    send(200,data);
   }).catch(()=>send(500,{error:'Unable to persist presets'}));
  });
 });}};
}
