import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
export function vossComparisonServer(){return {name:'voss-comparison-export',configureServer(server){
 server.middlewares.use('/__voss-ground-comparison',async(req,res,next)=>{
  if(req.method!=='POST')return next();
  try{
   const chunks=[];let length=0;for await(const chunk of req){length+=chunk.length;if(length>16000000)throw new Error('Comparison exceeds export limit');chunks.push(chunk);}
   const data=JSON.parse(Buffer.concat(chunks).toString()),root=resolve('reports');await mkdir(root,{recursive:true});
   const grass=data.kind==='current-grass'||data.kind==='pointcloud-rgb',prefix=data.kind==='pointcloud-rgb'?'voss-rgb':grass?'voss-grass':'voss';
   for(const name of ['side-by-side','gliding-current',grass?'gliding-detail':'gliding-free','ground-current',grass?'ground-detail':'ground-free']){
    const image=data[name];if(typeof image!=='string'||!image.startsWith('data:image/jpeg;base64,'))throw new Error('Missing comparison image');
    await writeFile(resolve(root,`${prefix}-${name}.jpg`),Buffer.from(image.split(',')[1],'base64'));
   }
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,path:`/reports/${prefix}-side-by-side.jpg`}));
  }catch(error){res.statusCode=400;res.end(error.message);}
 });
}};}
