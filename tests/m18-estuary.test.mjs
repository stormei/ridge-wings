import test from 'node:test';
import assert from 'node:assert/strict';
import {riverGeometry} from '../src/scenery/water/river-water.js';
import {trimChannel,fadeEstuary} from '../src/scenery/water/regional-hydro.js';

test('mapped sea takes over ELVIS current while dry rows and upstream trims survive',()=>{
 const g=riverGeometry({width:24,points:[[0,0],[96,0]]},()=>-581.5,{elvis:true});
 trimChannel(g,x=>x<7,true);
 const {position,reachEnd}=g.attributes;
 const upstream=position.getY(0);
 fadeEstuary(g,{isSea:x=>x>=36&&x<84},583);
 assert.equal(reachEnd.getX(0),0);
 assert.equal(position.getY(10),upstream);
 assert.equal(reachEnd.getX(12),1);
 assert.equal(reachEnd.getX(16),.5);
 assert.equal(reachEnd.getX(20),0);
 assert.ok(Math.abs(position.getY(20)+582.96)<.001);
 assert.equal(position.getY(30),upstream);
 assert.equal(reachEnd.getX(30),1);
 for(let i=0;i<position.count;i+=2)assert.equal(position.getY(i),position.getY(i+1));
});

test('a river crossing the coastline supplies a downstream plume only after a land sample',()=>{
 const river={width:30,points:[[0,0],[200,0]]};
 const build=()=>riverGeometry(river,()=>-581.5,{elvis:true});
 const mouth=fadeEstuary(build(),{isSea:x=>x>=48},583);
 assert.ok(mouth.x>=48&&mouth.x<54);
 assert.equal(mouth.dx,30);
 assert.equal(mouth.dz,0);
 assert.equal(fadeEstuary(build(),{isSea:()=>true},583),null);
});
