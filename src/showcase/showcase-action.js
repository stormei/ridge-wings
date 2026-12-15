// Separate, fixed edit for the 119.832 s Alex recording. The media clock owns
// every cut; these are first-edit cues, not claims of sample-exact beat sync.
export const ACTION_MUSIC={src:'/audio/alex-morgan-advertising.mp3',title:'Advertising Music With Bright Confident Tone — Alex Morgan',duration:119.832};
export const ACTION_AIRFIELD={lat:62.235,lon:8.245278,elevation:583,heading:120*Math.PI/180,length:850,width:12};
export const ACTION_SHOTS=Object.freeze([
 {start:0,end:7,index:0,label:'RidgeWings'},
 {start:7,end:27,index:8,label:'Arcus & AS33 in flight'},
 {start:27,end:62,index:11,label:'AS33 Me · electric flight'},
 {start:62,end:78,index:10,label:'Slope flyby'},
 {start:78,end:100,index:2,label:'Moldefjord'},
 {start:100,end:113,index:7,label:'Final cloud pass'},
 {start:113,end:119.832,index:3,label:'Your turn'}
]);
export function actionChapter(seconds){
 const t=Math.max(0,Math.min(seconds,ACTION_MUSIC.duration-.0001));
 const shot=ACTION_SHOTS.find(s=>t<s.end),local=t-shot.start,duration=shot.end-shot.start;
 return {...shot,local,duration,action:true,fade:1-Math.min(1,local/(shot.index===0?1:.22),shot.index===3?1:(duration-local)/.22)};
}
