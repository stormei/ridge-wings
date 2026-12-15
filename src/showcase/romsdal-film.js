// Source seconds select a take from the technical showcase. Film seconds
// control the edit independently of those camera and weather cues.
import {MathUtils} from 'three';
import {trollPassSeconds} from '../scenery/trollveggen/trollveggen-pass.js';
import {landingShotAt,landingShotStart} from '../ui/landing/landing-camera.js';

export const reverseShotSeconds=6;
const cuts=[
 ['village-overview',8,0,8],
 ['arcus-model',14,0,21],
 ['arcus-cloud-cockpit',16,8,24],
 ['arcus-thermal',14,0,14],
 ['as33-model',21,0,21],
 ['as33-ridge',12,0,12],
 ['as33-electric',24,0,24],
 ['village-overview',trollPassSeconds,0,8,'romsdalen'],
 ['village-overview',reverseShotSeconds,0,0,'troll-reverse'],
 ['andalsnes-flyby',10,1,12],
 ['molde-fjord',12,0,8,'city'],
 ['weather-panorama',12,14,26],
 ['airfield',16,0,16]
].map(([name,duration,from,to,view])=>({name,duration,from,to,view,start:landingShotStart(name)}));

export const romsdalFilmDuration=cuts.reduce((sum,cut)=>sum+cut.duration,0);
const reverseCut=cuts.find(cut=>cut.view==='troll-reverse');

export function trollReverseShotAt(time){
 return filmShot(reverseCut,MathUtils.clamp(time,0,reverseShotSeconds));
}

export function romsdalFilmShotAt(time){
 let age=MathUtils.clamp(time,0,romsdalFilmDuration-.000001);
 for(const cut of cuts){
  if(age>=cut.duration){age-=cut.duration;continue;}
  return filmShot(cut,age);
 }
}

function filmShot(cut,age){
 const progress=age/cut.duration;
 const shot=landingShotAt(cut.start+MathUtils.lerp(cut.from,cut.to,progress)+.0000001);
 if(cut.view==='romsdalen'||cut===reverseCut){
  shot.name='romsdalen-valley';
  // Solar equivalent of the photographed crest shadows (165° azimuth, 50° elevation).
  shot.hour=12.75;
  shot.lightingInstant='2026-06-08T10:45:00Z';
  shot.visibility=82;
  shot.opening=false;
  shot.presenter=false;
 }
 if(cut.view==='city')shot.fjordView='city';
 shot.progress=progress;
 if(cut===reverseCut){
  shot.reverseAngle=true;
  shot.local=age;
  shot.seconds=cut.duration;
  shot.progress=1+age/trollPassSeconds;
 }
 shot.filmRemaining=cut.duration-age;
 shot.messageOpacity=0;
 shot.compactBrand=!shot.opening||age>=3;
 shot.title='';
 shot.captionVisible=false;
 shot.fade=0;
 shot.filmModel=cut.name==='arcus-model'||cut.name==='as33-model';
 if(shot.filmModel&&age>=2&&age<8){
  shot.title=(cut.name==='as33-model'?'AS33 Me':'Arcus S')+' · Modelled in Blender with MCP';
  shot.captionVisible=true;
  shot.details=[];
 }
 if(cut.name==='arcus-thermal'){
  shot.filmCockpit=age<7;
  shot.filmWingtip=!shot.filmCockpit;
 }
 if(cut.name==='airfield'){
  shot.hour=21.4;
  shot.towCockpit=false;
  shot.filmTow=true;
  shot.returnToPicture=age>14.8;
 }
 return shot;
}
