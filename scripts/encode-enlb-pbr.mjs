// Offline only. Put the 1K JPEGs listed in enlb-pbr.json in argv[2].
// The projected tile repeats over 896 samples. A 64 px wrap on all sides
// keeps the footprint away from neighbouring materials in the near pass.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,basename} from 'node:path';
import assert from 'node:assert/strict';
const dir=process.argv[2];
assert.ok(dir,'Supply the local source directory');
const inputs=JSON.parse(readFileSync(new URL('./enlb-pbr.json',import.meta.url)));
assert.equal(inputs.length,16);
const width=8192,atlas=Buffer.alloc(width*4096*4),means=[];
function decode({url,md5}){
 const file=join(dir,basename(url));
 assert.equal(createHash('md5').update(readFileSync(file)).digest('hex'),md5,file);
 const data=execFileSync(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-i',file,
  '-vf','scale=896:896:flags=area','-pix_fmt','rgb24','-frames:v','1','-f','rawvideo','-'],{maxBuffer:3<<20});
 assert.equal(data.length,896**2*3);
 return data;
}
const linear=Array.from({length:256},(_,x)=>Math.round(255*(x<=10?x/3294.6:((x+14.025)/269.025)**2.4)));
for(const [i,{id,maps}] of inputs.entries()){
 const [colour,height,normal,arm]=maps.map(decode);
 const sum=[0,0,0];
 for(let y=0;y<1024;y++)for(let x=0;x<1024;x++){
  const src=((895-(y+832)%896)*896+(x+832)%896)*3;
  const dst=(((i>>3)*1024+y)*width+(i%8)*1024+x)*4;
  const pair=dst+2048*width*4;
  for(let c=0;c<3;c++){
   atlas[dst+c]=linear[colour[src+c]];
   if(x>=64&&x<960&&y>=64&&y<960)sum[c]+=atlas[dst+c];
  }
  atlas[dst+3]=height[src];
  atlas[pair]=normal[src];
  atlas[pair+1]=normal[src+1];
  atlas[pair+2]=arm[src+1];
  atlas[pair+3]=arm[src];
 }
 means.push(sum.map(x=>+(x/(896**2*255)).toFixed(5)));
 console.log(id,means.at(-1));
}
writeFileSync(join(dir,'means.json'),JSON.stringify(means));
const png=join(dir,'enlb-pbr.png'),raw=join(dir,'enlb-pbr.rgba');
writeFileSync(raw,atlas);
execFileSync(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','8192x4096','-i',raw,'-frames:v','1',png]);
execFileSync(process.env.BASISU||'basisu',['-ktx2','-uastc','-uastc_level','2','-ktx2_zstandard_level','15',
 '-linear','-mipmap','-mip_slow','-file',png,'-max_threads','3','-output_file',
 fileURLToPath(new URL('../public/textures/terrain/enlb-pbr.ktx2',import.meta.url))],{stdio:'inherit'});
