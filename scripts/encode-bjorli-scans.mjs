// Offline rebuild only. Basis Universal 1.16.3, see docs/bjorli-ktx2.md.
import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {bjorliScans, compressedScan} from '../src/scenery/bjorli/bjorli-scans.js';

const local = url => fileURLToPath(new URL('../public'+url, import.meta.url));
// The 1K JPEG fallbacks remain independent of the high resolution
// flight textures. Never silently overwrite the latter with an upscale.
const scans=new Map([
  ['/scenery/voss-ground-sample/grass-color.jpg','leafy'],
  ['/textures/terrain/bjorli/ground-color.jpg','forest'],
  ['/textures/terrain/bjorli/gravel-color.jpg','gravel'],
]);
const folder=process.env.GROUND_SCAN_DIR;
for(const name of scans.values()){
  for(const file of [name+'-2k.jpg',...(name==='gravel'?[]:[name+'-height.jpg'])]){
    if(!folder||!existsSync(join(folder,file)))throw Error('Set GROUND_SCAN_DIR with '+file+' (docs/bjorli-ktx2.md)');
  }
}
for (const [url, usage] of bjorliScans) {
  // Rebuild the 2K packed relief signal from source JPEGs with
  // encode-relief-detail.mjs. Its 1K fallback cannot supply this chain.
  if(url==='/textures/terrain/relief-detail.jpg')continue;
  const name=scans.get(url);
  if(process.argv.includes('--ground-only')&&!name)continue;
  let input=name?join(folder,name+'-2k.jpg'):local(url);
  if(name==='leafy'){
    // Match Grass Ground's mean linear RGB in the existing terrain,
    // airfield and yard shaders. Keep the measured height unscaled.
    const scaled=join(folder,'leafy-srgb.png');
    execFileSync(process.env.FFMPEG||'ffmpeg',['-loglevel','error','-y','-i',input,
      '-vf','format=rgb24,lutrgb=r=val*.72:g=val*.73:b=val*.68','-frames:v','1',scaled]);
    input=scaled;
  }
  const height=name&&name!=='gravel'?['-alpha_file',join(folder,name+'-height.jpg')]:[];
  // Compressed blocks cannot use the usual flip on GPU upload. The source
  // material expects V to start at the bottom, with repeat at each edge.
  const color = usage === 'srgb' ? ['-mip_srgb'] :
    usage === 'normal' ? ['-normal_map', '-mip_renorm'] : ['-linear'];
  execFileSync(process.env.BASISU || 'basisu', [
    '-ktx2', '-uastc', '-uastc_level', '3', '-ktx2_zstandard_level', '15',
    '-y_flip', '-mipmap', '-mip_slow', ...color,
    '-file', input, ...height, '-max_threads', '3', '-output_file', local(compressedScan(url)),
  ], {stdio: 'inherit'});
}
