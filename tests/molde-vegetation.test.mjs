import test from 'node:test';import assert from 'node:assert/strict';
import {createMoldeVegetationMap} from '../src/scenery/molde/molde-vegetation.js';
import data from '../public/scenery/molde/vegetation.json' with {type:'json'};
const site={lat:62.745594,lon:7.267617,headingDeg:70.98,runwayM:2220};
test('multipolygon woodland preserves its clearings',()=>{
 const ring=(s)=>[[7.1-s,62.76-s],[7.1+s,62.76-s],[7.1+s,62.76+s],[7.1-s,62.76+s]];
 const map=createMoldeVegetationMap(site,{bounds:[7,62.7,7.4,62.9],areas:[{kind:'forest',p:ring(.01),holes:[ring(.002)]}],roads:[],buildings:[],trees:[]});
 const xy=(lon,lat)=>[(lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),(site.lat-lat)*111320];
 assert.equal(map.landClassAt(...xy(7.1,62.76)),0);
 assert.equal(map.landClassAt(...xy(7.105,62.76)),1);
});
test('Molde extract includes woodland, parks, mapped trees and safety masks',()=>{
 assert.ok(data.areas.some(a=>a.kind==='forest'));assert.ok(data.areas.some(a=>a.kind==='park'));
 assert.ok(data.trees.length>100);assert.ok(data.buildings.length>10000);assert.ok(data.roads.length>1000);
});
test('runway, mapped buildings and road centrelines cannot receive trees',()=>{
 const map=createMoldeVegetationMap(site),sx=111320*Math.cos(site.lat*Math.PI/180),xy=p=>[(p[0]-site.lon)*sx,(site.lat-p[1])*111320];
 assert.ok(map.isExcluded(0,0));assert.ok(map.isExcluded(0,100000));
 for(const p of data.buildings.slice(0,100))assert.ok(map.isExcluded(...xy(p[0])));
 for(const r of data.roads.slice(0,100))assert.ok(map.isExcluded(...xy(r.p[0])));
 assert.ok(map.treesNear(0,0,30000).length>100);
});
