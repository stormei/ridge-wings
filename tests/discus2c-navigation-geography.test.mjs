import test from 'node:test';
import assert from 'node:assert/strict';
import {createDiscusMapGeography,addDiscusMapPlaces,projectNavigationPoint,navigationFlightData} from '../aircraft/discus2c-rebuild/map-geography.js';
const airport={icao:'ENLB',shortName:'Bjorli',lat:62.235,lon:8.245278,elevationM:583,headingDeg:120,runwayM:850};

test('navigation cartography retains scenery coordinates and projects actual place names',()=>{
 const map=createDiscusMapGeography(airport,{roads:[[10,20,100,200,6,false]],landCover:{forest:[[[0,0],[100,0],[100,100],[0,0]]]}});
 assert.deepEqual(map.roads[0].bounds,[10,20,100,200]);assert.equal(map.roads[0].width,6);assert.equal(map.land[0].type,'forest');
 assert.equal(map.airport.code,'ENLB');assert.equal(map.airport.heading,120);assert.equal(map.elevationM,583);
 const rows=[['Bjorli village',62.25799,8.20583,14],['Far away',10,10,10]];addDiscusMapPlaces(map,airport,rows);addDiscusMapPlaces(map,airport,rows);
 assert.equal(map.places.length,1);assert.equal(map.places[0].name,'Bjorli village');assert.ok(map.places[0].east<0);assert.ok(map.places[0].north>0);
});
test('track-up and zoom reproject labels and geography together',()=>{
 const state={east:100,north:200,heading:90,navNorthUp:true};
 assert.deepEqual(projectNavigationPoint(state,200,200,1,300,400),[400,400]);
 state.navNorthUp=false;const [x,y]=projectNavigationPoint(state,200,200,1,300,400);
 assert.ok(Math.abs(x-300)<1e-10);assert.ok(Math.abs(y-300)<1e-10);
 const zoomed=projectNavigationPoint(state,200,200,2,300,400);assert.ok(Math.abs(zoomed[1]-200)<1e-10);
});
test('compact navboxes use live IAS, altitude, climb, bearing and distance',()=>{
 const data=navigationFlightData({east:0,north:0,heading:123,speed:185.2,altitude:1500,verticalSpeed:2.3,mc:1.4},{east:3000,north:4000});
 assert.ok(Math.abs(data.iasKt-100)<1e-9);assert.equal(data.altitudeM,1500);assert.equal(data.varioMps,2.3);assert.equal(data.mc,1.4);
 assert.equal(data.distanceKm,5);assert.ok(Math.abs(data.bearing-36.869897645844)<1e-9);
 assert.equal(navigationFlightData({east:0,north:0,heading:123,speed:0,altitude:0,verticalSpeed:0,mc:0},{east:0,north:0}).bearing,123);
});
