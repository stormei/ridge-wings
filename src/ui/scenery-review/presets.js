import {Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

// Coordinates use the simulator's Bjorli frame, metres east and south.
// Look toward the mapped forest on the valley floor, the steep face above
// it, and the bare/sparse WorldCover cell at (-900, 5200) respectively.
export const presets={
 north50:{label:'50 km N',x:0,z:-50000,agl:1100,heading:155,pitch:-23},
 east50:{label:'50 km E',x:50000,z:0,agl:1100,heading:250,pitch:-23},
 south50:{label:'50 km S',x:0,z:50000,agl:1100,heading:335,pitch:-23},
 west50:{label:'50 km W',x:-50000,z:0,agl:1100,heading:65,pitch:-23},
 crest:{label:'Bruraskaret',x:-26618,z:-28164,agl:620,heading:226,pitch:1},
 trollveggen:{label:'Trollveggen',x:-25167,z:-29500,agl:1240,heading:226,pitch:-6},
 romsdalen:{label:'Romsdalen',x:-24648,z:-26160,agl:1150,heading:331,pitch:-13},
 andalsnes:{label:'Åndalsnes',x:-29885,z:-37070,agl:380,heading:128,pitch:-23},
 romsdal:{label:'Romsdalsfjord',x:-37093,z:-42079,agl:580,heading:304,pitch:-18},
 moldefjord:{label:'Moldefjord',x:-54725,z:-54102,agl:210,heading:188,pitch:-16},
 offshore:{label:'Open sea',x:-116436,z:-71801,agl:130,heading:288,pitch:-11},
 eikesdal:{label:'Eikesdal',x:-5080,z:-39950,agl:1600,heading:108,pitch:-45},
 mirror:{label:'Lake',x:8970,z:1450,agl:7,heading:25,pitch:-6},
 upland:{label:'Upland',x:197370,z:18430,agl:690,heading:321,pitch:-47},
 tarn:{label:'Tarn',x:1740,z:4970,agl:240,heading:0,pitch:-44},
 basin:{label:'Basin',x:-2826,z:-6400,agl:460,heading:0,pitch:-32},
 farm:{label:'Farm',x:-431,z:-709,agl:39,heading:207,pitch:-21},
 rapids:{label:'Rapids',x:-6842,z:-7522,agl:25,heading:108,pitch:-18},
 chute:{label:'Chute',x:-6392,z:-6591,agl:14,heading:158,pitch:-12},
 current:{label:'Current',x:-152,z:-263,agl:4,heading:129,pitch:-8},
 bend:{label:'Bend',x:-136,z:-217,agl:14,heading:111,pitch:-16},
 pass:{label:'Pass',x:-2640,z:840,agl:560,heading:116,pitch:-16},
 cabins:{label:"Cabins",x:-2046,z:-3231,agl:26,heading:31,pitch:-21},
 eastfarm:{label:"East farm",x:3886,z:-278,agl:24,heading:24,pitch:-19},
 westfarm:{label:"West farm",x:-4102,z:-205,agl:34,heading:24,pitch:-20},
 station:{label:'Station',x:-2270,z:-2593,agl:8,heading:356,pitch:-7},
 hotel:{label:'Hotel',x:-1571,z:-1856,agl:11,heading:54,pitch:-8},
 village:{label:'Village',x:-36,z:-435,agl:22,heading:37,pitch:-21},
 shore:{label:'Shore',x:6800,z:839,agl:22,heading:77,pitch:-17},
 river:{label:'River',x:-155,z:-258,agl:54,heading:114,pitch:-26},
 westwoods:{label:'West woods',x:-4700,z:-1850,agl:180,heading:112,pitch:-22},
 eastwoods:{label:'East woods',x:4650,z:1320,agl:130,heading:315,pitch:-20},
 northwoods:{label:'North slope',x:1100,z:-4650,agl:250,heading:182,pitch:-27},
 southwoods:{label:'South slope',x:-1250,z:4630,agl:280,heading:355,pitch:-28},
 grove:{label:'Grove',x:-1556,z:-126,agl:3,heading:30,pitch:-12},
 verge:{label:'Verge',x:-306,z:-178,agl:3,heading:123,pitch:-18},
 marsh:{label:'Marsh',x:-339,z:-207,agl:54,heading:309,pitch:-30},
 valley:{label:'Valley',x:-620,z:-265,agl:213,heading:122,pitch:-10},
 runway:{label:'Runway',x:-338,z:-211,agl:4,heading:122,pitch:-5},
 forest:{label:'Forest',x:-1500,z:-100,agl:70,heading:180,pitch:-11},
 canopy:{label:'Canopy',x:-1150,z:164,agl:37,heading:60,pitch:-15},
 ridge:{label:'Ridge',x:-3200,z:1050,agl:269,heading:201,pitch:-13},
 alpine:{label:'Alpine',x:-650,z:5050,agl:130,heading:240,pitch:-9}
};
export const ranges={
 agl:{label:'Height AGL',min:2,max:1600,step:1},
 heading:{label:'Heading',min:0,max:359,step:1},
 pitch:{label:'Pitch',min:-65,max:25,step:1},
 wind:{label:'Wind',min:0,max:30,step:1},
 time:{label:'Local time',min:0,max:23.75,step:.25}
};

export function reviewState(params){
 const id=params.get('sceneryreview');
 const preset=Object.hasOwn(presets,id)?id:'valley';
 const state={preset,view:params.get('view')==='cockpit'?'cockpit':'landscape',time:14,wind:12,
  trees:params.get('trees')!=='off',...presets[preset]};
 for(const [key,{min,max,step}] of Object.entries(ranges)){
  const input=params.get(key);
  if(input?.trim()&&Number.isFinite(+input))
   state[key]=Clamp(Math.round(+input/step)*step,min,max);
 }
 return state;
}

export function viewURL(current,state){
 const url=new URL(current);
 const p=url.searchParams;
 p.set('sceneryreview',state.preset);
 p.set('view',state.view);
 p.set('trees',state.trees?'high':'off');
 for(const key of Object.keys(ranges))p.set(key,state[key]);
 return url;
}

export function reviewPose(state,terrain){
 const {x,z,agl,pitch,heading,view}=state;
 const ground=terrain.elevationMsl(x,z);
 if(!Number.isFinite(ground))return null;
 const eye=new Vector3(x,terrain.frame.toSceneY(ground)+agl,z);
 const yaw=-heading*Math.PI/180;
 const rotation=Quaternion.RotationYawPitchRoll(yaw,pitch*Math.PI/180,0);
 // Match the replay pilot eye. In landscape view the entire aircraft
 // stays behind the eye plane without changing its geometry or materials.
 const aircraft=view==='cockpit'?Quaternion.RotationYawPitchRoll(Math.PI+yaw,0,0)
  :rotation.multiply(Quaternion.RotationYawPitchRoll(Math.PI,0,0));
 const offset=view==='cockpit'?new Vector3(0,.27008,.47849):new Vector3(0,0,5);
 const origin=eye.subtract(offset.applyRotationQuaternion(aircraft));
 return [...origin.asArray(),...aircraft.asArray(),...eye.asArray(),...rotation.asArray()];
}
