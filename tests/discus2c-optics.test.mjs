import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Object3D,MeshStandardMaterial,ShaderLib,Vector3,Texture} from 'three';
import {createDiscusDisplayBacklight,createDiscusNavigationBacklight,createDiscusInstrumentGlass,createDiscusPanelLamp,discusPanelEmission,discusCockpitLighting} from '../aircraft/discus2c-rebuild/cockpit-optics.js';

test('source gauge and screen roughness/mask survive the thin glass adaptation',()=>{
 for(const [roughness,mask] of [[.13,1],[.35,.35]]){
  const source=new MeshStandardMaterial({color:0xbedfff});
  const lens=createDiscusInstrumentGlass(source,{name:'GF_GLASS_INT',pbrMetallicRoughness:{roughnessFactor:roughness},extensions:{ASOBO_material_kitty_glass:{glassReflectionMaskFactor:mask}}});
  assert.equal(lens.roughness,roughness);assert.equal(lens.specularIntensity,mask);
  assert.equal(lens.ior,1.52);assert.equal(lens.transmission,0);assert.equal(lens.depthWrite,false);
  assert.deepEqual(lens.specularColor,source.color);
  const shader={uniforms:{},fragmentShader:ShaderLib.physical.fragmentShader};lens.onBeforeCompile(shader);
  assert.equal(shader.uniforms.discusLensMask.value,mask);
  assert.match(shader.fragmentShader,/reflectedLight.directSpecular\+reflectedLight.indirectSpecular/);
  assert.match(shader.fragmentShader,/diffuseColor.a=lensAlpha/);
  assert.doesNotMatch(shader.fragmentShader,/vWorldPosition/);
 }
});

test('printed instrument backlighting follows the panel switch and electrical bus',()=>{
 const cockpit={intensity:1,role:'cockpit'},exterior={intensity:2,role:'exterior'};
 assert.equal(discusPanelEmission(cockpit,{panelLight:false},true),0);
 assert.equal(discusPanelEmission(cockpit,{panelLight:true},true),1);
 assert.equal(discusPanelEmission(cockpit,{panelLight:true},false),0);
 assert.equal(discusPanelEmission(exterior,{panelLight:true,navLights:false},true),0);
 assert.equal(discusPanelEmission(exterior,{navLights:true},true),2);
 const base={sky:0};assert.equal(discusCockpitLighting(false,base),base);
 assert.ok(discusCockpitLighting(true,base).sky>0);
});

test('glareshield lamp follows the source fixture and loses power with the bus',()=>{
 const root=new Group(),fixture=new Object3D();fixture.name='Glare_Light_On';fixture.position.set(.001,.164,.924);root.add(fixture);
 const lamp=createDiscusPanelLamp(root);assert.equal(lamp.spot.intensity,0);
 lamp.update(1,{panelLight:true},true);assert.ok(lamp.spot.intensity>.07);
 assert.ok(lamp.bounce.intensity>0);assert.equal(lamp.spot.castShadow,false);
 root.position.set(1000,500,2000);root.updateMatrixWorld(true);
 assert.ok(lamp.spot.getWorldPosition(new Vector3()).distanceTo(fixture.getWorldPosition(new Vector3()))<.01);
 lamp.update(2,{panelLight:true},false);assert.ok(lamp.spot.intensity<1e-6);
 lamp.dispose();assert.equal(root.children.length,1);
});


test('navigation cover glass sharpens reflections independently of other instrument lenses',()=>{
 const source=new MeshStandardMaterial(),definition={name:'screen',pbrMetallicRoughness:{roughnessFactor:.35},extensions:{ASOBO_material_kitty_glass:{glassReflectionMaskFactor:.35}}};
 const lens=createDiscusInstrumentGlass(source,definition,{navigation:true});
 const other=createDiscusInstrumentGlass(source,definition);
 assert.equal(lens.roughness,.22);assert.equal(lens.specularIntensity,.5);
 assert.equal(other.roughness,.35);assert.equal(other.specularIntensity,.35);
 assert.equal(lens.depthWrite,false);assert.equal(lens.transmission,0);
 assert.notEqual(lens.customProgramCacheKey(),other.customProgramCacheKey());
});

test('navigation backlight remains unlit and uses camera-space facing with a recessed edge',()=>{
 const texture=new Texture(),lcd=createDiscusNavigationBacklight(texture);
 assert.equal(lcd.map,texture);assert.equal(lcd.isMeshBasicMaterial,true);assert.equal(lcd.toneMapped,false);
 const shader={uniforms:{},vertexShader:ShaderLib.basic.vertexShader,fragmentShader:ShaderLib.basic.fragmentShader};lcd.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/normalMatrix\*normal/);assert.match(shader.vertexShader,/vLcdEye=-mvPosition.xyz/);
 assert.match(shader.fragmentShader,/lcdEdge=min\(vMapUv/);assert.match(shader.fragmentShader,/outgoingLight\*=.*lcdBacklight/);
 // No additive light: black pixels and electrically blanked screens stay dark.
 assert.doesNotMatch(shader.fragmentShader,/outgoingLight\+=/);
 lcd.dispose();texture.dispose();
});


test('vario and radio use separate backlight and glass profiles without relighting black LCD pixels',()=>{
 const texture=new Texture(),source=new MeshStandardMaterial();
 for(const profile of ['vario','radio']){
  const lcd=createDiscusDisplayBacklight(texture,profile),shader={uniforms:{},vertexShader:ShaderLib.basic.vertexShader,fragmentShader:ShaderLib.basic.fragmentShader};lcd.onBeforeCompile(shader);
  assert.equal(lcd.userData.displayBacklight,profile);assert.equal(lcd.toneMapped,false);
  assert.ok(shader.uniforms.lcdEdgeLevel.value>0&&shader.uniforms.lcdEdgeLevel.value<1);
  assert.ok(shader.uniforms.lcdOffAxis.value<1);
  assert.doesNotMatch(shader.fragmentShader,/outgoingLight\+=/);
  const glass=createDiscusInstrumentGlass(source,{name:'LCD cover'},{display:profile});
  assert.equal(glass.userData.displayGlass,profile);assert.equal(glass.depthWrite,false);assert.equal(glass.transparent,true);
  assert.ok(glass.roughness<.3);assert.ok(glass.specularIntensity>=.5);
  lcd.dispose();glass.dispose();
 }
 texture.dispose();source.dispose();
});
