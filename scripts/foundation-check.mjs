// Run from any directory. --webgpu includes a fresh production build.
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const {values} = parseArgs({options: {
  build: {type: 'boolean'},
  webgpu: {type: 'boolean'},
}});

function run(command, args, env = process.env) {
  console.log('\n>', command, ...args);
  const result = spawnSync(command, args, {cwd: root, env, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed (${result.signal ?? result.status})`);
  }
}

run(process.execPath, ['--test', 'tests/as33-flight.test.mjs', 'tests/as33me-flight.test.mjs',
  'tests/foundation-*.test.mjs', 'tests/m2-*.test.mjs', 'tests/m3-*.test.mjs', 'tests/m4-*.test.mjs', 'tests/m5-*.test.mjs', 'tests/m6-*.test.mjs', 'tests/m7-*.test.mjs', 'tests/m8-*.test.mjs', 'tests/m9-*.test.mjs', 'tests/m10-*.test.mjs', 'tests/m11-*.test.mjs', 'tests/m12-*.test.mjs', 'tests/m13-*.test.mjs', 'tests/m14-*.test.mjs', 'tests/m15-*.test.mjs', 'tests/m16-*.test.mjs', 'tests/m17-*.test.mjs', 'tests/m18-*.test.mjs', 'tests/m19-*.test.mjs', 'tests/m20-*.test.mjs', 'tests/m21-*.test.mjs', 'tests/m23-*.test.mjs', 'tests/m24-*.test.mjs', 'tests/m25-*.test.mjs', 'tests/m26-*.test.mjs', 'tests/m27-*.test.mjs', 'tests/m28-*.test.mjs', 'tests/m29-*.test.mjs', 'tests/m30-*.test.mjs', 'tests/m31-*.test.mjs', 'tests/m32-*.test.mjs', 'tests/m33-*.test.mjs', 'tests/m34-*.test.mjs',
  'tests/m35-*.test.mjs', 'tests/m36-*.test.mjs', 'tests/m37-*.test.mjs', 'tests/m38-*.test.mjs', 'tests/m39-*.test.mjs', 'tests/m40-*.test.mjs', 'tests/m41-*.test.mjs', 'tests/m42-*.test.mjs']);
for (const script of ['test:babylon', 'typecheck:water', 'test:water', 'test:ls8']) {
  run('npm', ['run', script]);
}

if (values.build || values.webgpu) {
  // Vite empties outDir. Never point it at an existing build or evidence.
  const tmp = join(root, 'tmp');
  mkdirSync(tmp, {recursive: true});
  const bundle = mkdtempSync(join(tmp, 'foundation-build-'));
  try {
    run('npm', ['run', 'build', '--', '--outDir', bundle]);
    if (values.webgpu) {
      const captures = mkdtempSync(join(tmp, 'foundation-smoke-'));
      console.log('Screenshots:', captures);
      run('npm', ['run', 'test:flight-webgpu'], {
        ...process.env,
        FLIGHTLINE_BUILD_DIR: bundle,
        FLIGHTLINE_SMOKE_DIR: captures,
      });
    }
  } finally {
    rmSync(bundle, {recursive: true, force: true});
  }
}

console.log('All requested foundation checks passed.');
