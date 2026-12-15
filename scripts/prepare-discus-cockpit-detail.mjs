import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Restore source-resolution dial legends and cockpit labels without loading
// the 8K shell atlases. Source and derivative assets stay reference-only.
const root=fileURLToPath(new URL('../reference-only/discus-msfs/full-import/',import.meta.url));
const file=path.join(root,'interior-web.gltf');
const web=JSON.parse(fs.readFileSync(file,'utf8'));
const source=JSON.parse(fs.readFileSync(path.join(root,'interior.gltf'),'utf8'));
const wanted=new Set(['DISCUS2C_GAUGES_METRIC_ALBD.PNG.png','DISCUS2C_GAUGES_METRIC_NORM.PNG.png','DISCUS2C_GAUGES_METRIC_COMP.PNG.png','DISCUS2C_INT_DETAILS_ALBD.PNG.png']);
const originals=new Map(source.images.map(image=>[path.basename(image.uri),image.uri]));
let changed=0;
for(const image of web.images){
 const name=path.basename(image.uri);if(!wanted.has(name))continue;
 const uri=originals.get(name);if(!uri)throw Error('Missing source cockpit atlas: '+name);
 const png=fs.readFileSync(path.join(root,uri));
 if(png.readUInt32BE(16)>4096||png.readUInt32BE(20)>4096)throw Error('Cockpit detail atlas exceeds 4K');
 if(image.uri!==uri){image.uri=uri;changed++;}
}
if(changed)fs.writeFileSync(file,JSON.stringify(web));
console.log(`${changed} cockpit label/dial surface atlases restored to source resolution.`);
