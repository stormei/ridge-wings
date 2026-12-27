import {cumulusBrick} from './cumulus-volume.js';

let volume;
self.onmessage=({data:{size,owner,stamps,version}})=>{
 volume??=cumulusBrick(size);
 volume.reset();
 volume.owner.set(owner);
 for(const args of stamps){
  volume.next();
  if(args)volume.stamp(...args);
 }
 const bytes=volume.bytes.slice();
 self.postMessage({version,bytes},[bytes.buffer]);
};
