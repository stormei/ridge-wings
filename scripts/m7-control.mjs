// Use the production Vite configuration with the M6 renderer. Supply
// unchanged public files via symlinks to avoid copying the entire scenery.
import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdirSync,mkdtempSync,readdirSync,existsSync,symlinkSync} from 'node:fs';
mkdirSync('tmp',{recursive:true});
const outDir=mkdtempSync('tmp/m7-control-');
console.log(outDir);
const rev='83494d8';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'});
const tracked=git('ls-tree','-r','--name-only',rev,'src').trim().split('\n');
const sources=new Map(tracked.filter(p=>/\.[jt]s$/.test(p)).map(p=>[resolve(p),p]));
const changed=new Set(git('diff','--name-only','--diff-filter=M',rev,'--','src').trim().split('\n').filter(Boolean));
await build({plugins:[{name:'m6-control',enforce:'pre',load(id){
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
