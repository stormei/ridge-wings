import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';
import {loadPlantMaps} from '../src/scenery/vegetation/foliage.js';

test('M6 leaves preserve other mask channels and remain open between sprays',()=>{
 const unpack=name=>inflateSync(readFileSync('public/vegetation/'+name+'.bin'));
 const next=unpack('enlb-leaves'),old=unpack('sprays-m55');
 assert.equal(next.length,4*256*256);
 let visible=0;
 for(let i=0;i<next.length;i++){
  if(i%4!==1)assert.equal(next[i],old[i]);
  else if(next[i]>72)visible++;
 }
 assert.ok(visible>65536*.29&&visible<65536*.39);
});

test('the M6 tree mask only replaces the four-channel standard detail texture',async t=>{
 const paths=[];
 t.mock.method(globalThis,'fetch',async path=>{
  paths.push(path);
  return new Response(readFileSync('public'+path));
 });
 for(const [detail,summer,expected] of [[true,false,'enlb-leaves'],[false,false,'sprays-m55'],[true,true,'sprays-m56']]){
  paths.length=0;
  const maps=await loadPlantMaps(new AbortController().signal,false,true,true,summer,detail);
  assert.ok(paths.includes('/vegetation/'+expected+'.bin'));
  for(const map of maps)map.dispose();
 }
});
