import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group,Mesh,BoxGeometry,MeshPhysicalMaterial,MeshStandardMaterial,Texture,DirectionalLight} from 'three';
import {as33MePanelLighting,configureAS33MePanelShadow} from '../aircraft/as33-me/panel-lighting.js';
import {applyAS33MeDiscusFinish} from '../aircraft/as33-me/discus-finish.js';
import {configureAS33Shadows} from '../aircraft/as33/shadows.js';

test('AS33 Me shares Discus optics while retaining authored PBR maps and live screen textures',()=>{
 const model=new Group(),texture=new Texture(),normal=new Texture(),ao=new Texture(),reflection=new Texture();
 const add=(name,material)=>{const mesh=new Mesh(new BoxGeometry(),material);mesh.name=name;model.add(mesh);return mesh;};
 const panel=add('Instrument_panel_and_coaming',new MeshStandardMaterial({map:texture,normalMap:normal,aoMap:ao,roughness:.64}));
 const canopy=add('Canopy',new MeshPhysicalMaterial({name:'Cast acrylic.001',transmission:1}));
 const nav=add('LX9070_colour_display',new MeshStandardMaterial({emissiveMap:texture}));
 const vario=add('Electronic_vario_dial',new MeshStandardMaterial({map:texture}));
 const radio=add('VHF_radio_readout',new MeshStandardMaterial({map:texture}));
 const motor=add('Sustainer_controller_readout',new MeshStandardMaterial({map:texture,emissiveMap:texture}));
 const covers=['LX9070_bonded_cover_glass','Electronic_vario_curved_cover_glass','VHF_radio_cover_glass','Winter_ASI_curved_cover_glass'].map(name=>add(name,new MeshPhysicalMaterial({transparent:true,opacity:.068})));
 const wing=add('Port_Inner_panel',new MeshStandardMaterial());
 const stats=applyAS33MeDiscusFinish(model,{reflection,anisotropy:8});configureAS33Shadows(model,true);
 assert.deepEqual(stats,{canopies:1,covers:4,displays:4});
 assert.equal(panel.material.map,texture);assert.equal(panel.material.normalMap,normal);assert.equal(panel.material.aoMap,ao);assert.equal(panel.material.roughness,.64);
 assert.equal(panel.material.envMap,reflection);assert.equal(texture.anisotropy,8);
 assert.equal(canopy.material.userData.discusCanopy,true);assert.equal(canopy.material.transmission,1);assert.equal(canopy.castShadow,false);
 for(const [mesh,profile]of [[nav,'nav'],[vario,'vario'],[radio,'radio'],[motor,'nav']]){
  assert.equal(mesh.material.userData.displayBacklight,profile);assert.equal(mesh.material.map,texture);assert.equal(mesh.material.toneMapped,false);
 }
 for(const cover of covers){assert.equal(cover.userData.instrumentGlass,true);assert.equal(cover.material.depthWrite,false);assert.equal(cover.material.transparent,true);assert.equal(cover.userData.foregroundCastsShadow,false);}
 for(const cover of covers){
  const shader={uniforms:{},fragmentShader:'#include <roughnessmap_fragment>\n#include <opaque_fragment>'};
  cover.material.onBeforeCompile(shader);
  assert.ok(cover.material.roughness<.1,'polished lens retains sharp reflected detail');
  assert.ok(!shader.fragmentShader.includes('roughnessFactor=clamp(.12'),'screen lenses must not regain the old broad reflection blur');
  assert.ok(shader.fragmentShader.includes('lensFresnel'),'grazing reflection remains view dependent');
 }
 assert.equal(panel.userData.foregroundCastsShadow,true);assert.equal(panel.receiveShadow,true);
 assert.equal(panel.userData.as33MeReflectionSurface,true);assert.equal(wing.userData.as33MeReflectionSurface,false);
 model.traverse(mesh=>{if(mesh.isMesh){mesh.geometry.dispose();mesh.material.dispose();}});for(const t of [texture,normal,ao,reflection])t.dispose();
});

test('AS33 panel shadow map resolves small controls without detached shadows or exterior relighting',()=>{
 const light=new DirectionalLight();configureAS33MePanelShadow(light);
 const camera=light.shadow.camera;
 assert.ok((camera.right-camera.left)/light.shadow.mapSize.x<.0007,'submillimetre shadow texels resolve knobs and bezel edges');
 assert.ok(light.shadow.normalBias<.0002,'receiver offset stays below the lens-seat detail');
 const base={fill:1,ambient:1,sky:1},profile=as33MePanelLighting(true,base);
 assert.equal(as33MePanelLighting(false,base),base);
 assert.ok(profile.fill+profile.ambient+profile.diffuse<profile.sky*.12,'unshadowed fill must not erase directional occlusion');
 light.dispose();
});


test('AS33 runtime retains the Discus satin-black shader and physical material profile',()=>{
 const bytes=readFileSync(new URL('../aircraft/discus2c-rebuild/discus2c-rebuilt.glb',import.meta.url));
 const doc=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12))),profile=doc.materials.find(m=>m.name==='RB | Satin black').pbrMetallicRoughness;
 const material=new MeshStandardMaterial({name:'RB | Satin black',roughness:profile.roughnessFactor,metalness:profile.metallicFactor});material.color.setRGB(...profile.baseColorFactor.slice(0,3));
 const model=new Group(),mesh=new Mesh(new BoxGeometry(),material);mesh.name='Instrument_panel_and_coaming';model.add(mesh);model.userData.as33QualityRevision=2;model.userData.as33InteriorRevision=45;
 const reflection=new Texture();applyAS33MeDiscusFinish(model,{reflection});
 assert.equal(mesh.material,material);assert.equal(material.isMeshStandardMaterial,true);
 assert.deepEqual(material.color.toArray(),profile.baseColorFactor.slice(0,3));assert.equal(material.roughness,profile.roughnessFactor);assert.equal(material.metalness,profile.metallicFactor);assert.equal(material.envMapIntensity,1);
 assert.equal(material.normalMap,null);assert.equal(material.aoMap,null);
 mesh.geometry.dispose();material.dispose();reflection.dispose();
});
