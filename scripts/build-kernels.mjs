import {spawnSync} from 'node:child_process';
import {chmodSync} from 'node:fs';
const names=['grid','vegetation','weather','water','visibility'];
for(const name of process.argv.length>2?process.argv.slice(2):names){
 if(!names.includes(name))throw Error('Unknown kernel '+name);
 const output='src/wasm/'+name+'.wasm';
 const result=spawnSync('rustc',['rust/'+name+'.rs','--edition=2021','--target','wasm32-unknown-unknown',
  '--crate-type','cdylib','-C','opt-level=3','-C','panic=abort','-C','strip=symbols','-C','lto=fat','-o',output],{stdio:'inherit'});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(1);
 chmodSync(output,0o644);
}
