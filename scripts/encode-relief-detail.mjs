// Offline rebuild of one linear material signal per colour channel.
// Download the 2K JPG Diffuse and Displacement files by their original
// names from https://api.polyhaven.com/files/<id>. See ATTRIBUTION.md.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const dir=process.env.GROUND_SCAN_DIR;
assert.ok(dir,'Set GROUND_SCAN_DIR to the directory containing the six source JPEGs');
const enlb=process.argv.includes('--enlb');
const work=enlb?process.env.ENLB_SCAN_DIR:dir;
assert.ok(work,'Set ENLB_SCAN_DIR to the directory with the six additional source JPEGs');
const name=enlb?'enlb-detail':'relief-detail';
const output=fileURLToPath(new URL('../public/textures/terrain/'+name,import.meta.url));
const scans=[
 // channel, ID, relative contribution from height, diffuse MD5, displacement MD5
 ['R','lichen_rock',.34,'5625c90a7b55058b7d89e180376a7cda','8feedb29e0fc7d10a29ed915bb571865'],
 ['G','withered_grass',.52,'503d5c7262c46351e5b0acdcc90dd30b','79a099429fb43c8557d223ba4fed887b'],
 ['B','forest_floor',.79,'a93f845fca105e6cabc82853161ff7b6','2882f21e8b3f3aad8b89a1ec26014e25']
];
if(enlb)scans.push(
 ['R','river_small_rocks',.61,'5e92928b04ca9484c3923d40f18777aa','00da281edec2f0b9fbfae61c261ff008'],
 ['G','sandy_gravel_02',.54,'0ae7373189752d85642f589c12093ec2','80a407836815156ed536f1ece7f042a1'],
 ['B','mossy_rock',.46,'8e55bbeeef1db0d2d0cae85515812c46','d22857010ae3d07e42c5548126cf386c']
);
const side=2048,count=side**2,width=enlb?2*side:side;
const packed=Buffer.allocUnsafe(3*count);
const pages=[];
const ffmpeg=args=>execFileSync(process.env.FFMPEG||'ffmpeg',
 ['-loglevel','error','-y',...args],{maxBuffer:count*4});

function centered(values){
 let sum=0,squared=0;
 for(const x of values){sum+=x;squared+=x*x;}
 const mean=sum/count,dev=Math.sqrt(squared/count-mean*mean);
 assert.ok(dev>0);
 for(let i=0;i<count;i++)values[i]=(values[i]-mean)/dev;
 return values;
}
function field(source,id,type,md5){
 const path=join(source,id+'_'+type+'_2k.jpg');
 assert.equal(createHash('md5').update(readFileSync(path)).digest('hex'),md5,path);
 const pixels=ffmpeg(['-i',path,'-frames:v','1','-f','rawvideo','-pix_fmt','gray','-']);
 assert.equal(pixels.length,count);
 return centered(new Float32Array(pixels));
}
for(const [index,[channel,id,relief,colorMD5,heightMD5]] of scans.entries()){
 const source=index<3?dir:work;
 const luma=field(source,id,'diff',colorMD5),height=field(source,id,'disp',heightMD5);
 // Retain the scan's full extent so that its opposite edges still tile.
 for(let i=0;i<count;i++)luma[i]+=relief*(height[i]-luma[i]);
 const signal=centered(luma);
 for(let i=0;i<count;i++)packed[i*3+index%3]=Math.min(255,Math.max(0,Math.round(127.5+38.25*signal[i])));
 console.log(channel,id);
 if(enlb&&index%3===2)pages.push(Buffer.from(packed));
}
// Keep each complete scan. Surround the horizontal repeat with 64 px
// of the opposite edge so trilinear and anisotropic reads stay periodic.
const png=join(work,name+'.png'),raw=join(work,name+'.rgb');
if(enlb){
 const atlas=Buffer.allocUnsafe(width*side*3);
 for(const [i,page] of pages.entries()){
  const intermediate=join(work,name+'-'+i+'.rgb');
  writeFileSync(intermediate,page);
  const plane=ffmpeg(['-f','rawvideo','-pix_fmt','rgb24','-s','2048x2048','-i',intermediate,
    '-vf','scale=1920:2048:flags=area','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','-']);
  assert.equal(plane.length,1920*side*3);
  for(let row=0;row<side;row++){
   const offset=(width*row+side*i)*3;
   const line=plane.subarray(1920*row*3,1920*(row+1)*3);
   line.copy(atlas,offset,(1920-64)*3);
   line.copy(atlas,offset+64*3);
   line.copy(atlas,offset+(64+1920)*3,0,64*3);
  }
 }
 writeFileSync(raw,atlas);
}else writeFileSync(raw,packed);
ffmpeg(['-f','rawvideo','-pix_fmt','rgb24','-s',width+'x2048','-i',raw,'-frames:v','1',png]);
// The three channels carry independent fields. Chroma subsampling would
// leak blade shapes into stone, and vice versa.
ffmpeg(['-i',png,'-vf','scale='+width/2+':1024:flags=area','-pix_fmt','yuvj444p','-q:v','1','-frames:v','1',output+'.jpg']);
execFileSync(process.env.BASISU||'basisu',[
 '-ktx2','-uastc','-uastc_level','3','-ktx2_zstandard_level','15',
 '-y_flip','-linear','-mipmap','-mip_slow','-file',png,'-max_threads','3',
 '-output_file',output+'.ktx2'
],{stdio:'inherit'});
