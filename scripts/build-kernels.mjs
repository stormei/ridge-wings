import {spawnSync} from 'node:child_process';
import {chmodSync} from 'node:fs';
const names=['grid','grid_parallel','vegetation','weather','water','visibility'];
for(const name of process.argv.length>2?process.argv.slice(2):names){
 if(!names.includes(name))throw Error('Unknown kernel '+name);
 const output='src/wasm/'+name+'.wasm';
 const result=spawnSync('rustc',['rust/'+name+'.rs','--edition=2021','--target','wasm32-unknown-unknown',
  '--crate-type','cdylib','-C','opt-level=3','-C','panic=abort','-C','strip=symbols','-C','lto=fat',
  ...name==='grid_parallel'?['-C','target-feature=+atomics,+bulk-memory,+mutable-globals',
   '-C','link-arg=--import-memory','-C','link-arg=--shared-memory','-C','link-arg=--max-memory=37748736',
   '-C','link-arg=--export=__stack_pointer']:[],
  '-o',output],{stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(1);
 chmodSync(output,0o644);
}
