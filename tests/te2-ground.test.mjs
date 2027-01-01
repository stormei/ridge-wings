import test from 'node:test';
import assert from 'node:assert/strict';
import {tile} from './fixtures/enlb-ground.mjs';

test('disabled ground and cross-site arrival keep the original texture and varying layouts',t=>{
 const plain=tile(t,'Ground');
 const arrival=tile(t,'ArrivalGround',{value:{}},{siteFrame:{}});
 assert.deepEqual(arrival.samplers,plain.samplers);
 for(const {samplers,vertex,fragment} of [plain,arrival]){
  assert.ok(!samplers.includes('field_survey'));
  assert.doesNotMatch(Object.values({...vertex,...fragment}).join('\n'),/field_survey|surveyRelief|surveyDamp/);
  assert.match(fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS,/var naturalSurface=1\.;/);
 }
});

test('the survey adds one vertex lookup and preserves the detailed ground fragment slots',t=>{
 const extra={groundDetail:{ready:true,value:{}}};
 const rocks={value:{}};
 const control=tile(t,'SubstrateRockGround',null,extra,rocks);
 const {vertex,fragment,samplers}=tile(t,'SubstrateRockGroundSurvey',{value:{}},extra,rocks);
 assert.deepEqual(samplers.filter(k=>k!=='field_survey'),control.samplers);
 assert.equal(samplers.filter(k=>k==='field_survey').length,1);
 for(const stage of [vertex.CUSTOM_VERTEX_DEFINITIONS,fragment.CUSTOM_FRAGMENT_DEFINITIONS])
  assert.equal(stage.match(/varying surveyRelief: vec4f;/g)?.length,1);
 assert.doesNotMatch(Object.values(fragment).join('\n'),/field_survey/);
 const sample=vertex.CUSTOM_VERTEX_UPDATE_WORLDPOS;
 assert.ok(sample.includes(control.vertex.CUSTOM_VERTEX_UPDATE_WORLDPOS));
 assert.equal(sample.match(/textureSampleLevel\(field_survey,/g)?.length,1);
 assert.match(sample,/abs\(worldPos.xz\)<vec2f\(500\.\)/);
 assert.match(sample,/worldPos.xz\*\.001\+\.5/);
 const material=fragment.CUSTOM_FRAGMENT_BEFORE_LIGHTS;
 assert.match(material,/var naturalSurface=1\.;\s*var surveyDamp=0\.;/);
 assert.match(material,/survey\.a>\.001 && uniforms.airfieldPhoto<\.5/);
 assert.match(material,/survey\.a\*coverageM\*naturalSurface\*\(1\.-useMask.y\)/);
 assert.match(material,/vec3f\(-profile.x,1\.,-profile.y\)/);
 assert.match(material,/surveyDamp=valid[\s\S]*normalW=normalize\(normalW\+vec3f\(bump.x/);
 assert.ok(Object.values(fragment).some(code=>code.includes('roughness=mix(roughness,.61,surveyDamp)')));
});

test('resident materials see the new survey texture without rebuilding the ground scans',t=>{
 const survey={value:{name:'empty'}};
 const {plugin,scene}=tile(t,'GroundSurvey',survey);
 const buffer={updateFloat(){},updateFloat2(){},updateFloat4(){},setTexture(name,value){this[name]=value;}};
 plugin.bindForSubMesh(buffer,scene);
 assert.equal(buffer.field_survey,survey.value);
 const grass=buffer.field_grass;
 survey.value={name:'loaded'};
 plugin.bindForSubMesh(buffer,scene);
 assert.equal(buffer.field_survey,survey.value);
 assert.equal(buffer.field_grass,grass);
});
