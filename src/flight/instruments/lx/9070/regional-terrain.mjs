// Read the raw NHM posts from the shared regional pack. The weather model's
// edge blends and the simulator contact surface have different purposes.
const size=2240,step=100,half=size/2;
export function regionalGrid(bytes){
 if(bytes.byteLength!==size*size*2)throw Error('Invalid LX regional terrain');
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const node=i=>data.getUint16(i*2,true);
 function height(x,z){
  // Each post averages ten 10 m nodes along each axis, centred at +45 m.
  const u=x/step+half-.45,v=z/step+half-.45;
  if(!(u>=0&&v>=0&&u<size-1&&v<size-1))return null;
  const i=Math.floor(u),j=Math.floor(v),fx=u-i,fz=v-j,p=i+j*size;
  const a=node(p)&4095,b=node(p+1)&4095,c=node(p+size)&4095,d=node(p+size+1)&4095;
  if(Math.max(a,b,c,d)===4095)return null;
  return (a+(b-a)*fx)*(1-fz)+(c+(d-c)*fx)*fz;
 }
 function water(x,z){
  const i=Math.floor(x/step+half),j=Math.floor(z/step+half);
  return i>=0&&j>=0&&i<size&&j<size&&(node(i+j*size)>>12)===8;
 }
 return {height,water};
}

// The renderer owns the 10 m cache. The instrument never makes requests,
// updates recency, or keeps evicted tiles alive in its numerical sampler.
export function lxTerrain(bytes,detail){
 const grid=regionalGrid(bytes);
 function height(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))return null;
  const base=grid.height(x,z);
  if(base===null||!detail)return base;
  return detail.sample(x,z,base);
 }
 return {height,bytes,detail,water:grid.water};
}
