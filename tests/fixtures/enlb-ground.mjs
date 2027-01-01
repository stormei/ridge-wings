import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {surface} from './render-source.mjs';
import {installSurfaceEffects} from '../../src/rendering/babylon/flight-shaders.js';
import {groundMaps} from '../../src/rendering/babylon/bjorli-ground.js';

export function tile(t,name,survey,extra={},rocks){
 const engine=new NullEngine(),scene=new Scene(engine);
 t.after(()=>engine.dispose());
 const material=new PBRMaterial('ENLB',scene);
 Object.defineProperty(material,'shaderLanguage',{value:ShaderLanguage.WGSL});
 const groundTextures=Object.fromEntries(groundMaps.map(key=>[key,{value:{key}}]));
 Object.assign(groundTextures,{ready:{value:true},survey,rocks});
 const source=surface({userData:{clipMin:{},forestRelief:{sun:{x:0,y:1,z:0}},groundTextures,...extra}});
 installSurfaceEffects(material,source,null,x=>x);
 const plugin=material.pluginManager.getPlugin('FlightTerrain'+name);
 assert.ok(plugin,name);
 const samplers=[];
 plugin.getSamplers(samplers);
 return {plugin,scene,samplers,vertex:plugin.getCustomCode('vertex'),fragment:plugin.getCustomCode('fragment')};
}
