import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeRgbPng} from '../scripts/decode-rgb-png.mjs';
import {createHabitat,STRIDE,TILE} from '../src/scenery/vegetation/habitat.js';
import {SITE} from '../src/scenery/vegetation/viewer-terrain.js';
import {loadSR16} from '../src/scenery/vegetation/sr16.js';
import {loadWorldCover} from '../src/scenery/vegetation/worldcover.js';
import {createRegionalCover} from '../src/scenery/vegetation/regional-cover.js';
import {createRegionalForest} from '../src/scenery/vegetation/regional-forest.js';

const {regions}=JSON.parse(readFileSync(new URL('../benchmarks/m35-forest.json',import.meta.url)));
const read=url=>readFileSync(new URL('../public'+url,import.meta.url));
const fetchTile=async url=>new Response(read(url));

// Compare the same seeds using the installed forest and land-cover packs.
// This audit samples the nearest 10 m height post, independent of rendering.
function groundSampler(){
  const maps=new Map();
  return (x,z)=>{
    const a=Math.floor(x/8000),b=Math.floor(z/8000),id=a+'_'+b;
    if(!maps.has(id))maps.set(id,decodeRgbPng(read('/terrain/alpine/'+id+'.png')));
    const {channels,out}=maps.get(id);
    const u=Math.round(x/10)-a*800,v=Math.round(z/10)-b*800;
    return (out.readUInt16BE((v*801+u)*channels)-1000)/10-SITE.elevationM;
  };
}

test('M35 actual regional stands retain inventory and sample budget on both sides of Bjorli',async t=>{
  const ctrl=new AbortController(),source={signal:ctrl.signal,fetchTile};
  t.after(()=>ctrl.abort());
  const cover=createRegionalCover(SITE,await loadWorldCover(SITE,source),source);
  const forest=createRegionalForest(SITE,await loadSR16(SITE,source),source);
  let now=0;
  for(const [x,z] of [[0,0],[-29885,-37070],[-37093,-42079],[31750,13250],[67330,53500],[16140,-101080]]){
    cover.update(x,z);
    for(let n=0;n<300;n++){
      forest.update(x,z,now+=600);
      if(!forest.stats.pending&&!cover.stats.pending)break;
      await new Promise(resolve=>setTimeout(resolve,5));
    }
    assert.ok(!forest.stats.pending&&!cover.stats.pending&&!forest.stats.failed&&!cover.stats.failed);
    const options={location:SITE,worldCover:cover.sample,sr16:forest.sample,sampleHeight:groundSampler(),
      forestRealism:true,cinematicTrees:true,settings:{}};
    const old=createHabitat(options),current=createHabitat({...options,norwegian:true});
    const digest=createHash('sha256');
    let before=0,after=0,measured=0,changed=0;
    for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
      const generate=h=>{
        const tile={tx:Math.floor(x/TILE)+i,tz:Math.floor(z/TILE)+j,mappedRejected:0,classifierRejected:0};
        Array.from(h.generate(tile,512));
        return tile.data;
      };
      const a=generate(old),b=generate(current);
      digest.update(b);
      before+=a.length/STRIDE;
      after+=b.length/STRIDE;
      let k=0;
      for(let p=0;p<a.length;p+=STRIDE){
        if(a[p+11]===b[k+11]){
          assert.equal(a[p],b[k]);
          assert.equal(a[p+2],b[k+2]);
          if(a[p+4]!==b[k+4]||a[p+7]!==b[k+7])changed++;
          k+=STRIDE;
        }else assert.equal(forest.sample(a[p],a[p+2]),0);
        if(forest.sample(a[p],a[p+2]))measured++;
      }
      assert.equal(k,b.length);
    }
    assert.equal(digest.digest('hex'),regions[x+','+z],'M35 forest changed at '+x+','+z);
    t.diagnostic(JSON.stringify({x,z,before,after,measured,changed}));
    assert.ok(measured>0&&changed>0&&after<=before);
  }
});
