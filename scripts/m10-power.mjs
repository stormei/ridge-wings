// Sample macOS state in Node, outside the page. No power settings are changed.
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export function parsePower(lid,battery,state){
 const closed=/"AppleClamshellState"\s*=\s*(Yes|No)\b/.exec(lid)?.[1];
 return {
  lid:closed==='No'?'open':closed==='Yes'?'closed':'unknown',
  source:/drawing from 'AC Power'/.test(battery)?'ac':/drawing from 'Battery Power'/.test(battery)?'battery':'unknown',
  thermal:({__proto__:null,0:'nominal',1:'fair',2:'serious',3:'critical'})[state.trim()]??'unknown'
 };
}

export function powerSample(){
 const run=(cmd,args)=>{
  try{return execFileSync(cmd,args,{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:1200});}
  catch{return '';}
 };
 const at=Date.now();
 return {at,...parsePower(run('/usr/sbin/ioreg',['-r','-k','AppleClamshellState','-d','1']),
  run('/usr/bin/pmset',['-g','batt']),
  run('/usr/bin/osascript',['-l','JavaScript','-e','ObjC.import("Foundation"); $.NSProcessInfo.processInfo.thermalState']))};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const sample=powerSample();
 console.log(JSON.stringify(sample));
 if(process.argv.includes('--ready')&&(sample.lid!=='open'||sample.source!=='ac'||sample.thermal!=='nominal'))process.exitCode=1;
}
