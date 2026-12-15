import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {isOriginalLs8Interior,createOriginalLs8Interior,applyLs8BakedAo,isAircraftCanopyGlass} from '../src/aircraft/flightgear-interior.js';

test('hatch panes remain glass after GLTFLoader sanitizes their names',()=>{
 for(const name of ['canopy.glass','canopy.glass.int','canopy.window','canopy.window.int','canopy.window.small_window','canopy.window.small_window.int']){
  assert.ok(isAircraftCanopyGlass(name));assert.ok(isAircraftCanopyGlass(name.replaceAll('.','')));
 }
 for(const name of ['canopy.window.screws','canopy.frame','canopy.frame.int','panel.1','gear.lever']){
  assert.equal(isAircraftCanopyGlass(name),false);assert.equal(isAircraftCanopyGlass(name.replaceAll('.','')),false);
 }
});

test('restores baked AO only on mapped bake targets without altering colours',()=>{
 const maps={panel:new THREE.Texture(),interior:new THREE.Texture()};
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('uv1',new THREE.Float32BufferAttribute([0,0],2));
 const source=new THREE.MeshStandardMaterial({color:0x3388aa,map:new THREE.Texture()});
 for(const [name,map,strength] of [['panel1',maps.panel,.56],['panel.2',maps.panel,.56],['interior',maps.interior,.7],['canopyframeint',maps.interior,.42],['gearlever',maps.interior,.66],['seatcushion',maps.interior,.62]]){
  const material=createOriginalLs8Interior(source,name),color=material.color.clone(),diffuse=material.map;
  applyLs8BakedAo(material,name,geometry,maps);
  assert.equal(material.aoMap,map);assert.equal(material.aoMapIntensity,strength);
  assert.ok(material.color.equals(color));assert.equal(material.map,diffuse);material.dispose();
 }
 for(const name of ['FGI_ALT','placardspanel','canopyglass']){
  const material=createOriginalLs8Interior(source,name);applyLs8BakedAo(material,name,geometry,maps);assert.equal(material.aoMap,null);material.dispose();
 }
 geometry.deleteAttribute('uv1');const material=createOriginalLs8Interior(source,'panel1');
 applyLs8BakedAo(material,'panel1',geometry,maps);assert.equal(material.aoMap,null);
 material.dispose();geometry.dispose();source.map.dispose();source.dispose();Object.values(maps).forEach(t=>t.dispose());
});

test('grey panel finish affects only the instrument face, not the dark coaming or controls',()=>{
 const texture=new THREE.Texture();
 const source=new THREE.MeshStandardMaterial({map:texture});source.name='LS8_interior_interior.png';
 for(const name of ['panel.1','panel1']){
  const panel=createOriginalLs8Interior(source,name);
  assert.equal(panel.color.getHex(),0x737970);
  assert.equal(panel.map,null);assert.equal(panel.roughness,.84);
  panel.dispose();
 }
 for(const name of ['panel.2','panel2','gear.lever','FGI_ALT']){
  const material=createOriginalLs8Interior(source,name);
  assert.equal(material.map,texture);assert.ok(material.color.equals(source.color));material.dispose();
 }
 assert.equal(source.map,texture);source.dispose();texture.dispose();
});

test('preserves source control colours and artwork without synthetic finishes',()=>{
 const texture=new THREE.Texture();
 for(const color of [0xffffff,0x0000ff,0xffff00,0xff0000,0x00aa00]){
  const source=new THREE.MeshStandardMaterial({color,map:texture});source.name='LS8_interior_interior.png';
  const material=createOriginalLs8Interior(source);
  assert.ok(material.color.equals(source.color));assert.equal(material.map,texture);
  assert.equal(material.normalMap,null);assert.equal(material.aoMap,null);
  assert.equal(material.emissive.getHex(),0);assert.equal(material.shininess,64);
  assert.ok(material.specular.equals(new THREE.Color(.5,.5,.5)));
  material.dispose();source.dispose();
 }
 texture.dispose();
});
test('restores interior and placards without changing exterior or avionics',()=>{
 assert.ok(isOriginalLs8Interior({name:'LS8_interior_interior.png'},'STICK_stick_MESH'));
 assert.ok(isOriginalLs8Interior({name:'LS8_placards_placards.png'},'placardspanel'));
 assert.ok(isOriginalLs8Interior({name:'LS8_LS8_Liveries/D-8454.png'},'noseint'));
 assert.equal(isOriginalLs8Interior({name:'LS8_LS8_Liveries/D-8454.png'},'wings'),false);
 assert.equal(isOriginalLs8Interior({name:'LS8_S3_S3.png'},'FGI_S3_S3main'),false);
});
