import {gridLane} from './grid-lane.js';

self.onmessage=({data:{module,memory}})=>{
 const {rows,flag}=gridLane(module,memory,true);
 self.onmessage=({data})=>{
  let status=1;
  try{rows(...data);}catch{status=-1;}
  Atomics.store(flag,0,status);
  Atomics.notify(flag,0);
 };
 self.postMessage('ready');
};
