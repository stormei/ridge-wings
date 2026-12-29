// The original local Weather, Turbulence and volume generator exports at
// e33ba1fc are immutable inputs. See ATTRIBUTION.md and takram-notices.txt.
// Default: verify the checked-in bake. To restore it from an archived bundle
// pass the directory containing all four original .bin files as argument 1.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const sha256={
  "weather": "59a4eb95d55cb6c1c44536dc0e04188eb6bac894cebf9b978e4d3181cffde958",
  "turbulence": "473734f223b450a2454c5a9461cbbdad694628391618d0ed9667d0e61db02234",
  "shape": "c1b325729e75642a197cf44b78a02e89bab2a22b490e7f57194361365278a909",
  "detail": "e1d9df3fbd16885e1cf3fe0e6c883241e0fdc5476914b66586c823df60706f5f"
};
const destination=fileURLToPath(new URL('../src/rendering/babylon/fields/',import.meta.url));
const source=process.argv[2]?resolve(process.argv[2]):destination;
const sizes={weather:512*512*4,turbulence:128*128*4,shape:128**3,detail:32**3};
const fields=await Promise.all(Object.entries(sizes).map(async([name,size])=>{
 const bytes=await readFile(join(source,name+'.bin'));
 assert.equal(bytes.length,size,name);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),sha256[name],name);
 return {name,bytes};
}));
// Validate every field before replacing any file.
if(process.argv[2])await mkdir(destination,{recursive:true});
for(const {name,bytes} of fields){
 if(process.argv[2])await writeFile(join(destination,name+'.bin'),bytes);
 console.log(name,bytes.length,sha256[name]);
}
