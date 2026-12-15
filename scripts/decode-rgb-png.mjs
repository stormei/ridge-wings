import {inflateSync} from 'node:zlib';

export function decodeRgbPng(png){
 const width=png.readUInt32BE(16),height=png.readUInt32BE(20),type=png[25],channels=type===2?3:type===6?4:0;
 if(png[24]!==8||!channels||png[28]!==0)throw Error('Unsupported DEM PNG');
 const chunks=[];for(let i=8;i<png.length;){const n=png.readUInt32BE(i);if(png.toString('ascii',i+4,i+8)==='IDAT')chunks.push(png.subarray(i+8,i+8+n));i+=n+12;}
 const raw=inflateSync(Buffer.concat(chunks)),stride=width*channels,out=Buffer.alloc(height*stride);
 for(let y=0;y<height;y++)for(let x=0;x<stride;x++){
  const a=x>=channels?out[y*stride+x-channels]:0,b=y?out[(y-1)*stride+x]:0,c=y&&x>=channels?out[(y-1)*stride+x-channels]:0;
  const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
  const filter=raw[y*(stride+1)],predict=[0,a,b,Math.floor((a+b)/2),pa<=pb&&pa<=pc?a:pb<=pc?b:c][filter];
  if(predict===undefined)throw Error('Invalid PNG filter');
  out[y*stride+x]=(raw[y*(stride+1)+x+1]+predict)&255;
 }
 return {width,height,channels,out};
}
