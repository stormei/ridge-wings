import {SHOWCASE_MUSIC_DURATION} from '../audio/showcase-music.js';

// A separate edit of the original soundtrack, using the shared live renderer.
// Cuts follow the media clock. These are editorial cues, not beat detection.
export const TRAILER_SHOTS=Object.freeze([
 {start:0,end:40,index:0,label:'A world above'},
 {start:40,end:64,index:4,label:'Arcus & AS33 · climb together'},
 {start:64,end:88,index:9,label:'Ride the ridge'},
 {start:88,end:106,index:10,label:'Feel the speed'},
 {start:106,end:144,index:11,label:'AS33 Me · electric flight'},
 {start:144,end:160,index:2,label:'Explore Moldefjord'},
 {start:160,end:SHOWCASE_MUSIC_DURATION,index:3,label:'Your sky. Your journey.'}
]);
export function trailerChapter(seconds,total=SHOWCASE_MUSIC_DURATION){
 const scale=total/SHOWCASE_MUSIC_DURATION;
 const t=Math.max(0,Math.min(seconds,total-.0001));
 const shot=TRAILER_SHOTS.find(s=>t<s.end*scale)??TRAILER_SHOTS.at(-1);
 const local=t-shot.start*scale,duration=(shot.end-shot.start)*scale;
 return {...shot,local,duration,action:true,trailer:true,
  fade:1-Math.min(1,local/(shot.index===0?1.5:.45),(duration-local)/.6)};
}
