// Vite-only GPU diagnostic. Compile the other colour pipeline alongside
// the active one, using the same view, frame, wind, weather and shadow atlas.
// The extra textures are offscreen. Never use this run for frame pacing.
import assert from 'node:assert/strict';

export function pairedCloudPass(){
 return {name:'paired-cloud-pass',transform(source,id){
  function insert(marker,replacement){
   assert.equal(source.split(marker).length,2,marker);
   source=source.replace(marker,()=>replacement);
  }
  if(id.endsWith('/src/rendering/babylon/sky.js')){
   insert('import {cloudFieldWGSL,','import {cloudCrowns} from "./atmosphere-profile.js";\nimport {cloudMarchSources,cloudFieldWGSL,');
   insert("clouds=shell('Cumulus',cumulus,false);",`clouds=shell('Cumulus',cumulus,false);
    const alternate=cloudMarchSources(atmosphereTier,{crowns:!cloudCrowns});
    const other=clouds.other=shell('Alternate',common+cloudFieldWGSL+alternate.cloudMarchWGSL,false);
    for(const key of ['setTexture','setFloat','setVector2','setVector3','setVector4','setColor3','setMatrix','setDepthStencilTexture']){
     const m=clouds.material,original=m[key];
     m[key]=function(...args){
      other.material[key](...args);
      return original.apply(this,args);
     };
    }`);
   insert('reflected.isVisible=clouds.isVisible=', 'other.isVisible=reflected.isVisible=clouds.isVisible=');
   insert('for(const mesh of [sky,clouds,reflected])','for(const mesh of [sky,clouds,other,reflected])');
   return source;
  }
  if(id.endsWith('/src/rendering/babylon/cloud-resolve.js')){
   insert('temporalShader(atlas)', 'temporalShader(atlas,undefined,undefined,undefined,undefined,mesh===clouds.other?!cloudCrowns:cloudCrowns)');
   insert('color=pipeline(clouds,false,4,4);','color=pipeline(clouds,false,4,4),other=pipeline(clouds.other,false,4,4);');
   insert('const output=color.activate(size,valid,phase%16);','const output=color.activate(size,valid,phase%16);other.activate(size,valid,phase%16);');
   insert('color.dispose();shadows.dispose();','other.dispose();color.dispose();shadows.dispose();');
   return source;
  }
 }};
}
