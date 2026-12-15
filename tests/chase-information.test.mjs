import test from 'node:test';
import assert from 'node:assert/strict';
import {isInformationShortcut} from '../src/ui/chase-information.js';

test('I toggles information, including uppercase',()=>{
  assert.equal(isInformationShortcut({key:'i'}),true);
  assert.equal(isInformationShortcut({key:'I'}),true);
  assert.equal(isInformationShortcut({key:'p'}),false);
});
test('ignore repeats, browser shortcuts, composition and editing',()=>{
  for(const flag of ['repeat','ctrlKey','metaKey','altKey','isComposing'])
    assert.equal(isInformationShortcut({key:'i',[flag]:true}),false);
  assert.equal(isInformationShortcut({key:'i',target:{closest:()=>({})}}),false);
});
