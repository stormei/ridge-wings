// Run from the repository root. Report current worktree sources, including
// untracked work, independently from Vite's emitted production chunk graph.
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {build} from 'vite';
import {sourceGraph,threeImporters} from './flight-imports.mjs';

const read=file=>readFileSync(file,'utf8');
const family=/^(?:three|@types\/three|@takram\/three-[^/]+|@react-three\/[^/]+|postprocessing)(?:\/|$)/;
const files=execFileSync('git',['ls-files','-co','--exclude-standard','-z'],{encoding:'utf8',maxBuffer:32*1024*1024})
 .split('\0').filter(path=>/\.(?:[cm]?[jt]sx?|html)$/.test(path)&&existsSync(path)).sort();
const references={};
for(const file of files){
 const text=read(file);
 if(!/three|postprocessing/.test(text))continue;
 const imports=[...text.matchAll(/\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)['"]([^'"\n]+)['"]/g)].map(m=>m[1]).filter(s=>family.test(s));
 for(const match of text.matchAll(/node_modules\/(three|@takram\/three-[\w-]+|postprocessing)\b/g))imports.push('node_modules/'+match[1]);
 if(file==='vite.config.js')for(const match of text.matchAll(/['"]([^'"\n]+)['"]/g))if(family.test(match[1]))imports.push(match[1]);
 if(imports.length)references[file]=[...new Set(imports)].sort();
}
const countBy=keys=>Object.fromEntries(Object.entries(Object.groupBy(keys,k=>k)).sort().map(([name,values])=>[name,values.length]));
const area=file=>file.split('/').slice(0,file.startsWith('src/')?2:1).join('/');
const paths=Object.keys(references);
const lock=JSON.parse(read('package-lock.json')).packages;
const packages=Object.entries(lock).filter(([path])=>family.test(path.split('node_modules/').at(-1))).map(([path,p])=>({path,version:p.version}));
const manifest=JSON.parse(read('package.json'));
const declared=Object.keys({...manifest.dependencies,...manifest.devDependencies,...manifest.optionalDependencies,...manifest.peerDependencies}).filter(s=>family.test(s));
const edges=[];
for(const [path,p] of Object.entries(lock)){
 for(const kind of ['dependencies','devDependencies','optionalDependencies','peerDependencies']){
  for(const name of Object.keys(p[kind]??{}))if(family.test(name))edges.push([path||'root',kind,name]);
 }
}
const report={filesScanned:files.length,filesReferencing:paths.length,byArea:countBy(paths.map(area)),
 babylon:paths.filter(f=>f.startsWith('src/rendering/babylon/')).length,
 bySpecifier:countBy(Object.values(references).flat()),declared,packages,edges,references};

const source=sourceGraph();
report.source={game:threeImporters(source,'src/app/game.js'),bootstrap:threeImporters(source,'src/app/bootstrap.js'),all:threeImporters(source)};

if(!process.argv.includes('--source-only')){
 const result=await build({logLevel:'error',build:{write:false}});
 const chunks=[result].flat().flatMap(r=>r.output).filter(c=>c.type==='chunk');
 const graph=new Map(chunks.map(c=>[c.fileName,c]));
 const ids=c=>Object.keys(c.modules).map(m=>m.replaceAll('\\','/'));
 const member=m=>family.test(m.split('/node_modules/').at(-1));
 const selected=chunks.filter(c=>ids(c).some(member));
 const closure=(roots,dynamic=false)=>{
  const seen=new Set(roots);
  for(const c of seen){
   for(const path of dynamic?[...c.imports,...c.dynamicImports]:c.imports)if(graph.has(path))seen.add(graph.get(path));
  }
  return selected.filter(c=>seen.has(c)).map(c=>c.fileName);
 };
 const game=chunks.filter(c=>ids(c).some(m=>m.endsWith('/src/app/game.js')));
 if(!game.length)throw Error('Cannot locate the production game module');
 report.production={
  chunks:selected.map(c=>({file:c.fileName,bytes:Buffer.byteLength(c.code),gzip:gzipSync(c.code).length,
   modules:ids(c).filter(member).map(m=>m.split('/node_modules/').at(-1)),otherModules:ids(c).filter(m=>!member(m)).length})),
  gameStatic:closure(game),gameIncludingLazy:closure(game,true),
  entryIncludingLazy:Object.fromEntries(chunks.filter(c=>c.isEntry).map(c=>[c.name,closure([c],true)])),
  entryStatic:Object.fromEntries(chunks.filter(c=>c.isEntry).map(c=>[c.name,closure([c])]))
 };
}
console.log(JSON.stringify(report,null,2));
if(process.argv.includes('--require-zero')&&(paths.length||declared.length||packages.length||edges.length||report.production?.chunks.length))process.exitCode=1;
