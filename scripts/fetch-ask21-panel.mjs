import fs from 'node:fs/promises';
import path from 'node:path';
const revision='353e7ce16b52bb7a9368b35e4293f422c6570857';
const root='assets/source/flightgear-ask21/panel';
const response=await fetch(`https://api.github.com/repos/FGMEMBERS/ASK21/git/trees/${revision}?recursive=1`);
if(!response.ok)throw Error(`Inventory: ${response.status}`);
const {tree}=await response.json();
const files=tree.filter(f=>f.type==='blob'&&f.path.startsWith('Models/Interior/Panel/')&&/\.(ac|xml|png|svg)$/.test(f.path));
for(const f of files){
 const target=path.join(root,f.path.slice('Models/Interior/Panel/'.length));
 const r=await fetch(`https://raw.githubusercontent.com/FGMEMBERS/ASK21/${revision}/${f.path}`);
 if(!r.ok)throw Error(`${f.path}: ${r.status}`);
 await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,Buffer.from(await r.arrayBuffer()));
}
console.log(`Retained ${files.length} original panel source files at ${revision}`);
