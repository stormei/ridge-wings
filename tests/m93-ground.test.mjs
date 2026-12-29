import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
globalThis.location={search:'?location=bjorli&aircraft=as33me'};

const mod=file=>import('../src/'+file+'.js');
const {runwayPavement,runwayPaint}=await mod('flight/runway-pavement');
const {runwayShoulders}=await mod('flight/me-shoulders');
const {fieldBanks}=await mod('scenery/bjorli/m79-banks');
const {createApronEdge}=await mod('scenery/bjorli/bjorli-apron-edge');
const {createRockField}=await mod('scenery/bjorli/rock-field');
const {vergeTemplates}=await mod('flight/bjorli-verge');
delete globalThis.location;

test('M92 Bjorli positions, colours, UVs, indexed faces and lit bank and rock normals are preserved',()=>{
 const owner={};
 createRockField({scene:owner,textures:{rocks:{}}});
 const rocks=owner.airfieldParts[0].geometry;
 const bank=fieldBanks(()=>1),edge=createApronEdge();
 const work=vergeTemplates(true);
 let next;do{next=work.next();}while(!next.done);
 const {templates,detail,fill}=next.value;
 const hash=createHash('sha256');
 for(const g of [runwayPavement(12,850),runwayPaint(12,850),runwayShoulders(12,850).geometry,bank.geometry,bank.children[0].geometry,edge.geometry,edge.children[0].geometry,...templates,...detail,fill,rocks]){
  for(const key of ['position','uv','color'])if(g.attributes[key])hash.update(g.attributes[key].array);
  if([bank.geometry,rocks].includes(g))hash.update(g.attributes.normal.array);
  if(g.index&&g.index.count!==g.attributes.position.count)hash.update(g.index.array);
 }
 assert.equal(hash.digest('hex'),'d1d006c30e133a770ae69257f0e390b339d7593e1e5f40fefa481e75820fbc87');
});
