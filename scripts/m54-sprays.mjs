// Offline bake. Use the existing 256² two-channel, linearly filtered format.
import {writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
import {sprayMask} from '../src/scenery/vegetation/species.js';

writeFileSync(new URL('../public/vegetation/sprays-m54.bin',import.meta.url),deflateSync(sprayMask(true)));
