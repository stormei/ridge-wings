const bounded=(v,limit)=>Math.max(-limit,Math.min(limit,Number.isFinite(v)?v:0));
// A restrained damped head/neck response, driven only by flight-dynamics data.
// No elapsed-time sine waves, random shake, breathing or turbulence-slider input.
export function createCockpitHeadMotion(){
 const state={sway:0,heave:0,fore:0,yaw:0,pitch:0,roll:0};
 const velocity={...state};
 const limits={sway:.022,heave:.020,fore:.015,yaw:.018,pitch:.018,roll:.022};
 return {state,
  reset(){for(const k in state)state[k]=velocity[k]=0},
  update(dt,{nx=0,ny=0,nz=1,headLoad=0,p=0,q=0,r=0}={}){
   if(!Number.isFinite(dt)||dt<=0)return state;
   // JSBSim body X forward, Y right, Nz upward-positive. Extra upward G
   // presses the head down; acceleration right/forward makes it lag left/back.
   const target={sway:-bounded(ny,2)*.014,heave:-bounded(nz-1,2)*.012-bounded(headLoad,1)*.006,fore:-bounded(nx,2)*.010,
    yaw:-bounded(r,2)*.010,pitch:-bounded(q,2)*.012-bounded(nx,2)*.004-bounded(headLoad,1)*.003,roll:-bounded(p,2)*.013+bounded(ny,2)*.006};
   const steps=Math.ceil(Math.min(dt,.1)*240),h=Math.min(dt,.1)/steps;
   for(let i=0;i<steps;i++)for(const k in state){
    const omega=(k==='heave'?17:14),damping=.92;
    velocity[k]+=(omega*omega*(bounded(target[k],limits[k])-state[k])-2*damping*omega*velocity[k])*h;
    state[k]+=velocity[k]*h;
    if(Math.abs(state[k])>limits[k]){state[k]=bounded(state[k],limits[k]);velocity[k]=0}
   }
   return state;
  }
 };
}
