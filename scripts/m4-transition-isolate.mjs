// Use the pinned M3 build recipe and route. Only the temporary bundle
// permits pane suppression. No application flag or aircraft files change.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';

const source=file=>execFileSync('git',['show','0cf061e:scripts/'+file+'.mjs'],{encoding:'utf8'});
const build=source('m3-replay-build')
 .replace("mkdtempSync('tmp/m3-replay-')",'process.argv[2]')
 .replace("{m0:'6643ec5',m1:'ff52a29',m2:'dbe41e0',m3:'HEAD'}","{m3:'0cf061e'}")
 .replace(/return code\.replaceAll[^;]+;/,`
  if(id.endsWith('/as33-temporal.js')){
   const draw='for(const mesh of panes)mesh.layerMask|=front;';
   if(!code.includes(draw))throw Error('Missing pane draw');
   return code.replace(draw,'if(!globalThis.hidePanes)'+draw);
  }`);
const replay=source('regional-endurance')
 .replaceAll("from '../","from '../../")
 .replace('framesPerLeg,laps,settleMs}=route;', 'framesPerLeg,settleMs}=route,laps=1;')
 .replace('  assert.ok(results.at(-1).stream.evictions',`
  for(const hide of [true,false]){
   await page.evaluate(hide=>globalThis.hidePanes=hide,hide);
   await page.waitForTimeout(400);
   await page.screenshot({path:dir+'/'+(hide?'bare':'glass')+'.png'});
  }
  assert.deepEqual(errors,[]);
  assert.ok(results.at(-1).stream.evictions`);
assert.ok(build.includes('globalThis.hidePanes')&&replay.includes('globalThis.hidePanes'));
mkdirSync('tmp',{recursive:true});
const temp=mkdtempSync('tmp/m4-transition-');
try{
 for(const [name,script,args] of [['build',build,[temp]],['capture',replay,[resolve(temp,'m3/dist')]]]){
  const file=temp+'/'+name+'.mjs';
  writeFileSync(file,script);
  if(process.argv.includes('--check'))execFileSync(process.execPath,['--check',file]);
  else execFileSync(process.execPath,[file,...args],{stdio:'inherit'});
 }
}finally{rmSync(temp,{recursive:true,force:true});}
