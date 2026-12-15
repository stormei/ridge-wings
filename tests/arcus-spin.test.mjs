import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {runArcusSpinSuite} from '../scripts/arcus-spin-suite.mjs';

test('Arcus estimated spin entry and arrest across CG, direction and flap settings',async()=>{
 const report=await runArcusSpinSuite();assert.equal(report.cases.length,12);
 for(const c of report.cases){
  assert(Object.values(c).filter(v=>typeof v==='number').every(Number.isFinite));
  assert(c.recovered,`Rotation arrest at CG ${c.cgMm}`);
  assert(c.recoverySeconds<6,'Test-pilot recovery remains bounded');
  assert(c.recoveryTurns<1,'Less than one further vertical-axis rotation');
  assert(c.heightLossToArrestM<200,'Height loss to arrest, not to level flight');
  assert(c.peakYawDegSec<150,'No runaway spin rate');
  if(c.cgMm===50){assert(c.entryAlphaDeg<14,'Forward CG exits stall without recovery input');assert(c.stallSeconds<4);}
  else{assert(c.entryAlphaDeg>14,'Middle/aft CG remains stalled before recovery');assert(c.stallSeconds>6);assert(Math.abs(c.entryYawDegSec)>30);}
 }
 for(const cgMm of [50,170,290])for(const flap of [0,2/3]){
  const [left,right]=report.cases.filter(c=>c.cgMm===cgMm&&c.flap===flap);
  assert(Math.abs(left.peakYawDegSec-right.peakYawDegSec)<1,'Left/right symmetry');
  assert(Math.abs(left.recoverySeconds-right.recoverySeconds)<.1);
 }
 fs.mkdirSync(new URL('../reports/',import.meta.url),{recursive:true});
 fs.writeFileSync(new URL('../reports/arcus-spin-handling.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
});
