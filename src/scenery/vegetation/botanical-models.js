import {plantTemplate} from './plant-template.js';

// Fixed little-endian layout emitted by scripts/bake-botanical.mjs.
// Decode once before the first bank is populated. Each forest owns its
// templates so retiring a site cannot dispose another flight's geometry.
export function decodeBotanical(data){
 const bytes=new DataView(data.buffer,data.byteOffset,data.byteLength);
 if(bytes.getUint32(0,true)!==0x31425752)throw Error('Incompatible botanical tree pack');
 let cursor=4;
 const read=()=>{const n=bytes.getUint32(cursor,true);cursor+=4;return n;};
 function take(Type,length){
  const offset=cursor;
  cursor+=Type.BYTES_PER_ELEMENT*length;
  if(cursor>bytes.byteLength)throw Error('Truncated botanical tree pack');
  return new Type(data.buffer,data.byteOffset+offset,length);
 }
 const models=[];
 for(let kind=0;kind<5;kind++)for(let level=0;level<2;level++)for(let variant=0;variant<4;variant++){
  const count=read(),indices=read();
  if(!count||count>65535||!indices||indices%3||indices>60000)throw Error('Bad botanical geometry dimensions');
  const positions=take(Float32Array,3*count),normals=take(Float32Array,3*count);
  const uv=take(Float32Array,2*count),parts=take(Float32Array,count);
  const index=take(Uint16Array,indices);
  if(indices%2)cursor+=2;
  const mesh=plantTemplate(positions,uv,index,normals,parts);
  mesh.botanical=true;
  mesh.name='Botanical '+kind+' LOD '+level+' / '+variant;
  models.push(mesh);
 }
 if(cursor!==data.byteLength)throw Error('Bad botanical pack size');
 const geometry=(kind,level,variant)=>models[kind*8+level*4+variant];
 // Include templates not yet used by an instance page in resident stats.
 geometry.bytes=models.reduce((n,m)=>n+36*m.attributes.position.count+2*m.index.count,0);
 return geometry;
}

export async function loadBotanical(signal){
 const response=await fetch('/vegetation/botanical-models.bin',{signal});
 if(!response.ok)throw Error('Botanical tree pack HTTP '+response.status);
 const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
 signal.throwIfAborted();
 return decodeBotanical(new Uint8Array(bytes));
}
