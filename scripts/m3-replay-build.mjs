// Build archived single-entry bundles with the same local tile endpoints.
// The preview in regional-endurance serves a single fixture per unique URL.
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,symlinkSync,readdirSync,mkdtempSync,writeFileSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';

mkdirSync('tmp',{recursive:true});
const base=mkdtempSync('tmp/m3-replay-');
console.log(base);
const revisions={m0:'6643ec5',m1:'ff52a29',m2:'dbe41e0',m3:'0cf061e',m4:'HEAD'};
const requested=process.argv.slice(2);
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
  return code.replaceAll('https://server.arcgisonline.com/','/fixture/photo/')
   .replaceAll('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/','/fixture/height/');
 }};
 await build({root,configFile:false,plugins:[endpoints],build:{copyPublicDir:false},logLevel:'warn'});
 for(const f of readdirSync('public'))if(f!=='assets' && !existsSync(root+'/dist/'+f))symlinkSync(resolve('public',f),root+'/dist/'+f);
 for(const f of readdirSync('public/assets'))symlinkSync(resolve('public/assets',f),root+'/dist/assets/'+f);
 writeFileSync(root+'/dist/replay.json',JSON.stringify({name,sha}));
 console.log(name,sha);
}
