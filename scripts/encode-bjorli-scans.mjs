// Offline rebuild only. Basis Universal 1.16.3, see docs/bjorli-ktx2.md.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {bjorliScans, compressedScan} from '../src/scenery/bjorli/bjorli-scans.js';

const local = url => fileURLToPath(new URL('../public'+url, import.meta.url));
for (const [url, usage] of bjorliScans) {
  // Compressed blocks cannot use the usual flip on GPU upload. The source
  // material expects V to start at the bottom, with repeat at each edge.
  const color = usage === 'srgb' ? ['-mip_srgb'] :
    usage === 'normal' ? ['-normal_map', '-mip_renorm'] : ['-linear'];
  execFileSync(process.env.BASISU || 'basisu', [
    '-ktx2', '-uastc', '-uastc_level', '3', '-ktx2_zstandard_level', '15',
    '-y_flip', '-mipmap', '-mip_slow', ...color,
    '-file', local(url), '-output_file', local(compressedScan(url)),
  ], {stdio: 'inherit'});
}
