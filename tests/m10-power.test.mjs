import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePower} from '../scripts/m10-power.mjs';

test('macOS power samples distinguish open AC from closed battery',()=>{
 assert.deepEqual(parsePower(' "AppleClamshellState" = No',"Now drawing from 'AC Power'",'0\n'),
  {lid:'open',source:'ac',thermal:'nominal'});
 assert.deepEqual(parsePower('"AppleClamshellState" = Yes',"Now drawing from 'Battery Power'",'2'),
  {lid:'closed',source:'battery',thermal:'serious'});
});
test('unavailable readings never imply nominal conditions',()=>{
 for(const value of ['','error','4','toString']){
  assert.deepEqual(parsePower('','',value),{lid:'unknown',source:'unknown',thermal:'unknown'});
 }
});
