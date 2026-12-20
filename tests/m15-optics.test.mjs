import test from 'node:test';
import assert from 'node:assert/strict';
import {lakeBands,lakeAbsorption,lakeIOR,lakeOpticsWGSL} from '../src/rendering/babylon/lake-optics.js';

test('lake packets move downwind at distinct scales and lose short detail first',()=>{
 const p=lakeOpticsWGSL;
 assert.equal((p.match(/let band\d+=lakeNoise/g)||[]).length,lakeBands.length);
 let previousFrequency=0,previousSpeed=Infinity;
 for(const [i,[along,across,speed,angle]] of lakeBands.entries()){
  assert.ok(along>previousFrequency&&along>across&&across>0);
  assert.ok(speed>0&&speed<previousSpeed);
  assert.ok(Math.cos(angle)>0);
  assert.ok(p.includes('flow'+i+'-vec2f(clockS*'+speed+',0.)'));
  assert.ok(p.includes('smoothstep(.25,.96,footprint*'+along+')'));
  previousFrequency=along;previousSpeed=speed;
 }
 assert.match(p,/vec2f\(sin\(uniforms.waves.y\),cos\(uniforms.waves.y\)\)/);
 assert.match(p,/smoothstep\(0\.,45\.,shoreM\)/);
 assert.match(p,/uniforms.lakeControls.x\*smoothstep/);
 assert.doesNotMatch(p,/textureSample|discard|\bNaN\b|undefined/);
});

test('normal incidence reflection is near two percent and becomes dominant at grazing angles',()=>{
 const f0=((lakeIOR-1)/(lakeIOR+1))**2;
 assert.ok(f0>.02&&f0<.021);
 assert.ok(lakeOpticsWGSL.includes('let fresnel='+f0+'+(1.-'+f0+')*pow(1.-nv,5.)'));
 assert.ok(lakeOpticsWGSL.includes('refract(-view,n,'+(1/lakeIOR)+')'));
 assert.ok(f0+(1-f0)*.95**5>.75);
});

test('shallow path transmits gravel, deeper paths favour green-blue and hide the bed',()=>{
 assert.ok(lakeOpticsWGSL.includes('vec3f('+lakeAbsorption.join(',')+')*uniforms.lakeControls.y'));
 assert.match(lakeOpticsWGSL,/exp\(-extinction\*\(depth\+travel\)\)/);
 const path=d=>lakeAbsorption.map(k=>Math.exp(-k*2*d));
 assert.ok(path(.15).every(v=>v>.85&&v<1));
 const [r,g,b]=path(4);
 assert.ok(g>b&&b>r);
 assert.ok(path(13).every(v=>v<.005));
});
