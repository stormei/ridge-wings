import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';

// Evaluate on the final world position, independently of the 25 m draw
// sections. Keep the roots embedded even on the last visible blades.
export class VergeFade extends MaterialPluginBase {
 constructor(material,band){
  super(material,'BjorliVergeFade',203,{},true,true);
  this.band=band;
 }
 getClassName(){return 'BjorliVergeFade';}
 isCompatible(language){return language===ShaderLanguage.WGSL;}
 getCustomCode(stage){
  if(stage!=='vertex')return null;
  // Babylon queries injection points once during super(), before binding.
  const [start,end]=this.band??[0,1];
  return {CUSTOM_VERTEX_UPDATE_WORLDPOS:`
   let vergeDelta=worldPos.xyz-scene.vEyePosition.xyz;
   let vergeDistance=length(vergeDelta*vec3f(1.,1.65,1.));
   let vergePatch=.5+.25*sin(dot(worldPos.xz,vec2f(.63,.41)))+.25*sin(dot(worldPos.xz,vec2f(-.27,.84)));
   // Attenuate successively smaller groups at different distances.
   // Avoid collapsing the entire band to the same height at once.
   let vergeGrove=.5+.25*sin(dot(worldPos.xz,vec2f(.137,.059)))+.25*sin(dot(worldPos.xz,vec2f(.081,-.173)));
   let vergeEnd=${end}.*(.59+.24*vergePatch+.17*vergeGrove);
   let vergeSide=smoothstep(12.8,17.45,positionUpdated.x+1.8*(vergePatch-.5));
   let startDistance=${start}.*(.45+.6*vergeGrove);
   let phase=smoothstep(startDistance,vergeEnd,vergeDistance);
   let vergeFade=1.-(1.-vergeSide)*(1.-phase);
   worldPos.y-=vergeFade*(max(0.,positionUpdated.y)+.085*vergeFade);
   vertexOutputs.vPositionW=worldPos.xyz;
  `};
 }
}
