// Usage: node scripts/m3-verify-visual.mjs M0_DIR M1_DIR M2_DIR M3_DIR [M4_DIR [M5_DIR [M6_DIR [M7_DIR [M8_DIR [M9_DIR [M10_DIR]]]]]]]
// Each directory is a 1920x1080 foundation run with paired PNG and JSON files.
// Fixed rectangles chosen on the M2 cockpit views. Screen-space luma contrast
// can also change with imagery residency, trees, shadows and camera movement.
// It does not establish geographic accuracy or absence of shimmer.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {decodeRgbPng} from './decode-rgb-png.mjs';

const dirs=process.argv.slice(2);
assert.ok([4,5,6,7,8,9,10,11].includes(dirs.length),'Supply M0 through M3, M4, M5, M6, M7, M8, M9 or M10 run directories in order');
assert.equal(new Set(dirs.map(dir=>realpathSync(dir))).size,dirs.length,'Use distinct capture runs');
const rectangles={
 valley:[96,552,336,164],
 ridge:[132,540,308,236],
 high:[1460,600,380,128]
};

function measure({width,height,out,channels},[left,top,w,h]){
 assert.equal(width,1920);
 assert.equal(height,1080);
 function luma(x,y){
  const i=(y*width+x)*channels;
  return .2126*out[i]+.7152*out[i+1]+.0722*out[i+2];
 }
 let sum=0,squares=0;
 for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++){
  const value=luma(x,y);
  sum+=value;
  let local=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)local+=luma(x+i,y+j);
  squares+=(value-local/9)**2;
 }
 return {mean:sum/(w*h),rms:Math.sqrt(squares/(w*h))};
}

const report={};
for(const [name,crop] of Object.entries(rectangles)){
 let expected;
 const measurements=dirs.map((dir,i)=>{
  const {scenario,plan,sample,errors}=JSON.parse(readFileSync(join(dir,name+'.json'),'utf8'));
  assert.equal(scenario.id,name);
  assert.equal(plan.location,'bjorli');
  assert.equal(errors.length,0,dir+'/'+name);
  const conditions={scenario,plan,settings:sample.settings};
  expected??=conditions;
  assert.deepEqual(conditions,expected,'capture settings mismatch '+dir+'/'+name);
  const image=decodeRgbPng(readFileSync(join(dir,name+'.png')));
  const {active,fallbackTiles,decoded,evictions,closed}=JSON.parse(sample.end.terrainStream);
  assert.equal(active,0,'terrain still streaming '+dir+'/'+name);
  assert.equal(fallbackTiles,0,'fallback imagery '+dir+'/'+name);
  return {run:'M'+i,...measure(image,crop),decoded,evictions,closed:closed??null};
 });
 const last=measurements.at(-1);
 report[name]={crop,measurements,changeFrom:measurements.slice(0,-1).map(({run,mean,rms})=>({
  run,meanDelta:last.mean-mean,rmsPercent:100*(last.rms/rms-1)
 }))};
}
console.log(JSON.stringify(report,null,2));
