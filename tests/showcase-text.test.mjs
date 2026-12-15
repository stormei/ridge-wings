import test from 'node:test';
import assert from 'node:assert/strict';
import {SHOWCASE_SUBTITLE,SHOWCASE_STORY,SHOWCASE_CARDS,showcaseLocation,showcaseCardOpacity} from '../src/showcase/showcase-text.js';
test('scene credits are explicitly assigned and balloon credit is not on screen',()=>{
 assert.equal(SHOWCASE_SUBTITLE,'Eivind Stormyr · AI-assisted development portfolio');
 assert.deepEqual(SHOWCASE_CARDS[3],['RidgeWings']);
 assert.deepEqual(SHOWCASE_CARDS[4],['Climb together.']);
 assert.equal(SHOWCASE_CARDS[1].length,2);
 assert.ok(!Object.values(SHOWCASE_CARDS).flat().includes('Balloon models'));
 assert.ok(SHOWCASE_CARDS[2].includes('Music'));
 assert.equal(showcaseLocation(2),'Molde · Moldefjord');
 assert.equal(showcaseLocation(0),'Bjorli · Romsdalen');
});
test('story cards resolve and retain a concise technology explanation',()=>{
 const headings=new Set(SHOWCASE_STORY.map(([heading])=>heading));
 for(const heading of Object.values(SHOWCASE_CARDS).flat()){
  assert.ok(headings.has(heading)||['Music','RidgeWings'].includes(heading));
 }
 assert.ok(SHOWCASE_STORY.some(([,body])=>body.includes('JSBSim')&&body.includes('Volumetric clouds')));
});
test('cards have quiet lead-ins, readable holds and clear gaps',()=>{
 assert.equal(showcaseCardOpacity(0,24,2),0);
 assert.equal(showcaseCardOpacity(5,24,2),1);
 assert.equal(showcaseCardOpacity(11,24,2),0);
 assert.equal(showcaseCardOpacity(12,24,2),0);
 assert.equal(showcaseCardOpacity(17,24,2),1);
});
