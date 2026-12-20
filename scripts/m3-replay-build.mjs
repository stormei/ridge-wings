// Build archived single-entry bundles with the same local tile endpoints.
// The preview in regional-endurance serves a single fixture per unique URL.
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,symlinkSync,readdirSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';

mkdirSync('tmp',{recursive:true});
const base=mkdtempSync('tmp/m3-replay-');
console.log(base);
const revisions={m0:'6643ec5',m1:'ff52a29',m2:'dbe41e0',m3:'0cf061e',m4:'2dca4e0',m5:'47449b1',m6:'83494d8',m7:'f1b2437',m8:'5279051',m9:'051ea82',m10:'HEAD'};
const capture=process.argv.includes('--capture');
const trace=process.argv.includes('--trace');
if(trace&&capture)throw Error('Keep budget capture separate from latency traces');
const requested=process.argv.slice(2).filter(arg=>arg!=='--capture'&&arg!=='--trace');
for(const name of requested.length?requested:Object.keys(revisions)){
 if(!Object.hasOwn(revisions,name))throw Error('Unknown milestone '+name);
 const revision=revisions[name];
 const root=resolve(base,name);
 mkdirSync(root);
 const sha=execFileSync('git',['rev-parse',revision],{encoding:'utf8'}).trim();
 const archive=root+'/source.tar';
 execFileSync('git',['archive','--output='+archive,sha,'src','index.html','package.json']);
 execFileSync('tar',['-xf',archive,'-C',root]);
 unlinkSync(archive);
 for(const d of ['node_modules','ATTRIBUTION.md','aircraft','assets','river-data','water','scenery-place-data','public'])symlinkSync(resolve(d),root+'/'+d);
 const endpoints={name:'local-test-tiles',transform(code,id){
  if(!id.startsWith(root+'/src/'))return;
  if(trace&&id.endsWith('/babylon/bind-group-budget.js')){
   if(code.split('resets++;').length!==2)throw Error('Missing bind reset marker');
   return code.replace('resets++;','resets++;globalThis.m9Trace?.bindReset();');
  }
  if(capture&&['m4','m5','m6','m7','m8','m9','m10'].includes(name)&&id.endsWith('/babylon/renderer.js')){
   const token='budget.finish();';
   if(code.split(token).length!==2)throw Error('Unexpected renderer source');
   return code.replace(token,token+`
    const record=globalThis.flightlineBudgetTrace?.at(-1);
    if(record){
     record.bind=this.bindGroupBudget.stats;
     record.bytes=JSON.parse(this.domElement.dataset.terrainAtlas||'{}').uploadedBytes??0;
    }`);
  }
  if(capture&&id.endsWith('/flight-frame-budget.js')){
   // Instrument only the isolated bundle. Record the exact pressure input
   // from finish(), preserving the production clock read and ordering.
   const pressure=['m7','m8','m9','m10'].includes(name)?'over=cpuMs>softLimit;':'over=now()-start>softLimit;';
   for(const token of ['const queue=[];','stats.terrain++;',pressure]){
    if(code.split(token).length!==2)throw Error('Unexpected budget source '+token);
   }
   return code.replace('const queue=[];',`const queue=[];
    const records=globalThis.flightlineBudgetTrace=[];
    let arrivals=[];`)
    .replace('stats.terrain++;','stats.terrain++;arrivals.push({zoom,force:!!force});')
    .replace(pressure,(['m7','m8','m9','m10'].includes(name)?'':'const cpuMs=now()-start;')+`
     over=cpuMs>softLimit;
     records.push({frame,cpuMs,arrivals,uploads});
     arrivals=[];`);
  }
  return code.replaceAll('https://server.arcgisonline.com/','/fixture/photo/')
   .replaceAll('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/','/fixture/height/');
 }};
 await build({root,configFile:false,plugins:[endpoints],build:{copyPublicDir:false},logLevel:'warn'});
 for(const f of readdirSync('public'))if(f!=='assets' && !existsSync(root+'/dist/'+f))symlinkSync(resolve('public',f),root+'/dist/'+f);
 for(const f of readdirSync('public/assets'))symlinkSync(resolve('public/assets',f),root+'/dist/assets/'+f);
 writeFileSync(root+'/dist/replay.json',JSON.stringify({name,sha,capture,trace}));
 console.log(name,sha);
}
