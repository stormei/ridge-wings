// Poly Haven Fir Tree 01, CC0. Supply the original 2K twig PNGs as
// alpha.png, diff.png and nor_gl.png. No run-time extra normal sampler.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';

const size=2048*2048*3;
function rgb(name,checksum){
 const file=join(process.argv[2],name+'.png');
 assert.equal(createHash('md5').update(readFileSync(file)).digest('hex'),checksum);
 const data=execFileSync('ffmpeg',['-v','error','-i',file,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:size+1024});
 assert.equal(data.length,size);
 return data;
}
function save(name,input){
 const source=join(process.argv[2],name+'.rgb');
 writeFileSync(source,input);
 execFileSync('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','2048x2048','-i',source,
  '-frames:v','1','-pix_fmt','yuvj444p','-q:v','1','public/textures/m79/'+name+'.jpg']);
}
const packed=rgb('alpha','1d93929d869e5539ec245ae3eddb7243');
const normal=rgb('nor_gl','2db997b7951e2931cd05ded39e0e62c5');
for(let i=0;i<size;i+=3){
 packed[i+1]=normal[i];
 packed[i+2]=normal[i+1];
}
save('fir-relief',packed);
save('fir-detail',rgb('diff','bd7f5c680f105a4c78a64fe8722f3aba'));
