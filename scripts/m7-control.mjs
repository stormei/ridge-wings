// Use the production Vite configuration with the M6 or M7 renderer. Supply
// unchanged public files via symlinks to avoid copying the entire scenery.
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdirSync,mkdtempSync,readdirSync,existsSync,symlinkSync} from 'node:fs';
mkdirSync('tmp',{recursive:true});
const profile=process.argv.includes('--sync-profile');
const m7=profile||process.argv.includes('--m7');
const outDir=mkdtempSync(m7?'tmp/m8-control-':'tmp/m7-control-');
console.log(outDir);
const rev=m7?'f1b2437':'83494d8';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'});
const tracked=git('ls-tree','-r','--name-only',rev,'src').trim().split('\n');
const sources=new Map(tracked.filter(p=>/\.[jt]s$/.test(p)).map(p=>[resolve(p),p]));
const changed=new Set(git('diff','--name-only','--diff-filter=M',rev,'--','src').trim().split('\n').filter(Boolean));
// For diagnostics alone, give M7 the same per-object timestamps as M8.
// Only the two probe files differ from the ordinary M7 control.
if(profile)for(const file of ['renderer.js','flight-pass-profile.js'])
 changed.delete('src/rendering/babylon/'+file);
await build({plugins:[{name:'renderer-control',enforce:'pre',load(id){
 const file=sources.get(id);
 if(!changed.has(file))return;
 changed.delete(file);
 return git('show',rev+':'+file);
}}],build:{outDir,copyPublicDir:false},logLevel:'warn'});
if(changed.size)throw Error('Unresolved changes: '+[...changed]);
for(const root of ['public','public/assets'])for(const f of readdirSync(root)){
 const dest=outDir+root.slice(6)+'/'+f;
 if(!existsSync(dest))symlinkSync(resolve(root,f),dest);
}
