import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {buildMoldeMaterialRegister} from '../scripts/build-molde-material-register.mjs';
const register=buildMoldeMaterialRegister();
test('material register accounts for every runtime model and all research candidates',()=>{
 const records=register.buildings,byId=new Map(records.map(b=>[b.id,b]));assert.equal(byId.size,records.length);
 for(const file of ['urban-buildings','city-landmarks','landmarks']){
  const data=JSON.parse(fs.readFileSync(new URL(`../public/scenery/molde/${file}.json`,import.meta.url)));
  for(const b of data.buildings)assert.ok(byId.has(String(b.id)),String(b.id));
 }
 assert.equal(records.filter(b=>b.rank).length,50);
 for(const b of records)if(b.rendered.type==='generic'){
  for(const field of ['wall','roof']){assert.match(b.rendered[field].hex,/^#[a-f0-9]{6}$/);assert.ok(['OSM-tagged','estimated-default'].includes(b.rendered[field].basis));}
 }
});
test('observed descriptions and approximated render values remain distinct',()=>{
 const get=rank=>register.buildings.find(b=>b.rank===rank);
 assert.equal(get(1).id,'183284347');
 assert.equal(get(1).rendered.roof.basis,'authored-approximation');
 assert.equal(get(48).id,'938012281');
 assert.match(get(48).observed.roof.description,/Red\/orange/);
 assert.ok(get(48).followUp.some(x=>x.includes('reconcile')));
 assert.equal(get(7).id,'r13126943');
 assert.match(get(7).observed.facadeCorrection.description,/white/);
 for(const rank of [14,30,33])assert.equal(get(rank).observed.roof.status,'outdated-imagery-unverified');
});
