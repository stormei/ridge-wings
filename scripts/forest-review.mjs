// Produce a local-only slider next to an existing ignored Vite preview.
import {readFile,writeFile,copyFile,mkdir,realpath} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';

const [original,revised]=process.argv.slice(2);
async function capture(label){
 assert.match(label,/^[\w-]+$/);
 const path=join('tmp/bjorli10',label);
 const report=JSON.parse(await readFile(join(path,'lowpass.json'),'utf8'));
 assert.deepEqual(report.errors,[]);
 assert.equal(report.route,'forest');
 assert.equal(report.renderer,'webgpu');
 assert.equal(report.timingOnly,false);
 assert.equal(report.flight.terrainM4,'bound');
 assert.ok(report.frames.length>=20&&report.frames.every(row=>row[4]==='1280x800 / 1280x800'));
 return {path,report};
}
const before=await capture(original),after=await capture(revised);
for(const key of ['browser','seconds','takram'])assert.equal(before.report[key],after.report[key]);
assert.equal(new URL(before.report.url).search,new URL(after.report.url).search);
const parent=await realpath(after.report.outDir);
assert.ok(parent.startsWith(resolve('tmp/p1')+'/'));
const dest=join(parent,'review');
await mkdir(dest);
let html=await readFile(new URL('./forest-review.html',import.meta.url),'utf8');
if(process.argv.includes('--geometry')){
 const {build}=await import('vite');
 const outDir=join(dest,'geometry');
 await build({configFile:false,root:resolve('scripts/forest-geometry'),base:'./',publicDir:false,
  build:{outDir,emptyOutDir:false}});
 for(const [name,{report}] of [['old',before],['new',after]]){
  await copyFile(join(report.outDir,'vegetation/botanical-models.bin'),join(outDir,name+'.bin'));
 }
 html=html.replace('</nav>','</nav><p><a href="./geometry/">Inspect 3D branches ↗</a></p>');
}
await writeFile(join(dest,'index.html'),html);
for(const [name,{path}] of [['old',before],['new',after]]){
 for(const frame of [0,195,300,450,585]){
  await copyFile(join(path,frame+'.png'),join(dest,name+frame+'.png'));
 }
 await copyFile(join(path,'pass.webm'),join(dest,name+'.webm'));
}
console.log(dest);
