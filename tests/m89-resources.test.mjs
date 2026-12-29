import {Vector4 as SourceVector4} from '@babylonjs/core/Maths/math.vector.js';
import {Vector3 as SourceVector3} from '@babylonjs/core/Maths/math.vector.js';
import {FlightStream as Stream} from '../src/aircraft/flight-geometry.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {NullEngine} from '@babylonjs/core/Engines/nullEngine.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Scene} from '@babylonjs/core/scene.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {PBRMaterial} from '@babylonjs/core/Materials/PBR/pbrMaterial.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import * as sample from './fixtures/render-source.mjs';
import {createGeometryLibrary} from '../src/rendering/babylon/geometry.js';
import {createMaterialLibrary} from '../src/rendering/babylon/materials.js';
import {PixelField} from '../src/rendering/babylon/pixel-field.js';

function setup(t){
  const engine=new NullEngine({useHighPrecisionMatrix:true});
  const scene=new Scene(engine);
  const library=createMaterialLibrary(scene);
  t.after(()=>{library.dispose();engine.dispose();});
  return {scene,library};
}

test('native palette matches morph then skin for distant positions and normals',t=>{
  const {scene}=setup(t);
  const g=sample.panel();
  const a=sample.branch(),b=sample.branch();
  const target=g.clone().attributes.position;
  target.setXYZ(0,.12,.23,.34);
  g.morphAttributes.position=[target];
  const repeat=v=>Array(4).fill(v).flat();
  g.setAttribute('skinIndex',new Stream(new Uint16Array(repeat([0,1,0,0])),4));
  g.setAttribute('skinWeight',new Stream(new Uint16Array(repeat([16000,49535,0,0])),4,true));
  const colors={array:new Uint16Array(repeat([9,65535,32768,0,8])),stride:5,version:0};
  g.setAttribute('color',{isInterleavedBufferAttribute:true,data:colors,itemSize:3,offset:1,normalized:true,count:4,array:colors.array});
  const source=sample.part(g,sample.surface({vertexColors:true}));
  source.attach(a);source.attach(b);source.isSkinnedMesh=true;source.morphTargetInfluences=[0];
  source.position.set(197370,888,-42000);
  source.updateMatrixWorld();
  const bind=source.node.getWorldMatrix().clone(),inverse=sample.Matrix.Invert(bind);

  source.bindSkin({bones:[a,b],boneInverses:[{elements:inverse.m},{elements:inverse.m}]},bind);
  const mesh=new Mesh('skin',scene),geometry=createGeometryLibrary(scene);
  for(const blend of [.25,.75]){
    source.morphTargetInfluences[0]=blend;
    sample.xyz(a,blend,0,0);
    b.position.y=blend*.2;
    source.updateMatrixWorld(true);
    const base=SourceVector3.FromArray(g.attributes.position.array).add(SourceVector3.FromArray(target.array).scale(blend));
    const weighted=(v,offset)=>v.applyRotationQuaternion(a.quaternion).scale(16000/65535).add(v.add(offset).scale(49535/65535));
    const expected=weighted(base,b.position);
    const normal=weighted(SourceVector3.Forward(),SourceVector3.Zero());
    const original=source.applyBoneTransform;
    source.applyBoneTransform=()=>assert.fail('renderer delegated skinning to the source mesh');
    assert.ok(geometry.sync(mesh,source));
    source.applyBoneTransform=original;
    for(const [kind,v] of [['position',expected],['normal',normal]]){
      const actual=new SourceVector3().fromArray(mesh.getVerticesData(kind));
      assert.ok(SourceVector3.Distance(actual,v)<1e-6,kind);
    }
    assert.deepEqual([...mesh.getVerticesData('color').slice(0,4)],[1,Math.fround(32768/65535),0,1]);
  }
});

test('linear fields upload by revision and release each scene independently',t=>{
  const first=setup(t),second=setup(t);
  const field=new PixelField(new Uint8Array([2,5]),1,1,Constants.TEXTUREFORMAT_RG);
  const a=first.library.texture(field),b=second.library.texture(field);
  assert.notEqual(a,b);
  let updates=0;
  const update=a.update.bind(a);
  a.update=data=>{updates++;update(data);};
  field.image.data[0]=42;
  field.needsUpdate=true;
  assert.equal(first.library.texture(field),a);
  assert.equal(first.library.texture(field),a);
  assert.equal(updates,1);
  first.library.dispose();
  assert.ok(!first.scene.textures.includes(a));
  assert.ok(second.scene.textures.includes(b));
  field.dispose();
  assert.ok(!second.scene.textures.includes(b));
});

test('scenery keeps caller UVs and cancels a pending JPEG before publication',async t=>{
  const {library,scene}=setup(t);
  const loader=library.sceneryLoader;
  const cancelled=loader.load('cancelled.jpg',()=>assert.fail('disposed map published'));
  cancelled.dispose();
  const map=await new Promise(resolve=>{
    const handle=loader.load('runway.jpg',resolve);
    handle.wrapS=1000;
    handle.wrapT=1002;
    handle.colorSpace='srgb';
    handle.repeat.set(12,35);
    handle.anisotropy=8;
    assert.equal(library.texture(handle),null);
  });
  const texture=library.texture(map);
  assert.ok(texture instanceof Texture);
  assert.deepEqual([texture.wrapU,texture.wrapV],[Texture.WRAP_ADDRESSMODE,Texture.MIRROR_ADDRESSMODE]);
  assert.deepEqual([texture.uScale,texture.vScale],[12,35]);
  assert.equal(texture.anisotropicFilteringLevel,8);
  assert.equal(texture.invertY,true);
  assert.equal(texture.noMipmap,false);
  map.dispose();
  assert.equal(library.texture(map),null);
  assert.ok(!scene.textures.includes(texture));
});

test('the importer borrows native material and texture lifetimes',t=>{
  const {library,scene}=setup(t);
  const material=new PBRMaterial('native',scene),texture=new Texture(null,scene);
  assert.equal(library.get(material),material);
  assert.equal(library.texture(texture),texture);
  library.dispose();
  assert.ok(scene.materials.includes(material));
  assert.ok(scene.textures.includes(texture));
});
