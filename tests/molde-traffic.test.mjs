import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makePath,alongPath} from '../src/scenery/molde/molde-traffic-data.js';
import {buildTrafficRoutes,createMoldeTraffic} from '../src/scenery/molde/molde-traffic.js';
const site={lat:62.74,lon:7.17};
test('arc-length interpolation follows mapped road geometry',()=>{
 const path=makePath([{x:0,z:0},{x:100,z:0},{x:100,z:100}]);assert.deepEqual([alongPath(path,150).x,alongPath(path,150).z],[100,50]);
});
test('road routes remain bounded and one-way paths do not reverse',()=>{
 const roads=[{id:1,oneway:true,speed:40,points:[[7.17,62.74],[7.18,62.74]]},{id:2,oneway:true,speed:40,points:[[7.18,62.74],[7.19,62.74]]}];const routes=buildTrafficRoutes(roads,site);assert.ok(routes.length>0&&routes.length<=120);for(const route of routes)assert.ok(route.path.at(-1).x>route.path[0].x);
});
test('cars use only local road data: no buses, external requests or periodic polling',async()=>{
 const scene=new THREE.Scene(),requests=[];
 const traffic=createMoldeTraffic(scene,site,()=>10,{fetcher:async(url)=>{requests.push(url);return {ok:true,json:async()=>({roads:[{id:1,oneway:true,speed:40,points:[[7.17,62.74],[7.18,62.74]]}]})};}});
 await new Promise(setImmediate);traffic.update(10,{x:0,z:0});
 const root=scene.children[0];assert.equal(root.children.length,4);assert.ok(root.children.every(m=>m.name.startsWith('car-')&&m.isInstancedMesh&&!m.castShadow));assert.ok(root.children[0].count>0);
 traffic.update(1000,{x:0,z:0});assert.deepEqual(requests,['/scenery/molde/traffic-roads.json']);
 traffic.setEnabled(false);traffic.update(2000,{x:0,z:0});assert.equal(root.visible,false);
 traffic.dispose();assert.equal(scene.children.length,0);
});
