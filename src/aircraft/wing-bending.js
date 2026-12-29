import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
// Conservative visual elastic response, not a certified LS8 structural model.
// State is in metres at the tip. Gust response comes from measured load, not
// a periodic animation. Fixed substeps keep the damped spring frame-rate stable.
export class WingFlexState {
 constructor(){this.reset();}
 reset(){this.left=this.right=-.04;this.lv=this.rv=0;}
 update(dt,{load=1,speed=25,roll=0,ground=false}={}){
  dt=Math.min(Math.max(dt,0),.1);const airborne=ground?0:Clamp(speed/18,0,1);
  const mean=Clamp(.18*Clamp(load,-1,5)*airborne-.04,-.18,.70);
  const difference=Clamp(roll,-1,1)*.025*airborne;
  const steps=Math.max(1,Math.ceil(dt/(1/240))),h=dt/steps,w=2*Math.PI*2.2;
  for(let i=0;i<steps;i++)for(const [side,velocity,target] of [['left','lv',mean+difference],['right','rv',mean-difference]]){
   this[velocity]+=(w*w*(target-this[side])-2*.65*w*this[velocity])*h;this[side]+=this[velocity]*h;
  }
  return this;
 }
}
export function bendAt(x,left,right,span=7.49442){
 const root=.32,t=Clamp((Math.abs(x)-root)/(span-root),0,1),tip=x<0?left:right;
 // Cantilever profile: zero root displacement/slope, smooth tip curvature.
 return {height:tip*t*t*(3-t)/2,slope:Math.sign(x)*tip*(3*t-1.5*t*t)/(span-root)};
}
