import {groundStyle} from '../src/scenery/airfield/ground.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {installSurfaceEffects} from '../src/rendering/babylon/flight-shaders.js';

test('close Bjorli scans share warped gradients and fade all PBR channels before cutoff',t=>{
 const engine=new NullEngine();
 t.after(()=>engine.dispose());
 const tile=new PBRMaterial('ground',new Scene(engine));
 Object.defineProperty(tile,'shaderLanguage',{value:ShaderLanguage.WGSL});
 const source=groundStyle({userData:{clipMin:{},groundTextures:{},forestRelief:{}}});
 installSurfaceEffects(tile,source,null,x=>x);
 const code=tile.pluginManager.getPlugin('FlightTerrainGround').getCustomCode('fragment');
 const surface=code.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.match(surface,/uv\+=\(phase-.5\)\*\.46;[\s\S]*let dx=dpdx\(uv\)/);
 assert.match(surface,/scanFade=1\.-smoothstep\(45\.,75\.,dist\)/);
 assert.match(surface,/field_normalSampler,uv,dx,dy\).*scanFade/);
 assert.match(surface,/arm\.r\),scan\*scanFade/);
 assert.match(Object.values(code).join('\n'),/arm\.g,scan\*\.6\*scanFade/);
});
