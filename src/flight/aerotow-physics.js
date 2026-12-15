import * as THREE from 'three';

// Simulation estimates, deliberately independent of the towplane asset.
export const TOW_CONFIG=Object.freeze({length:60,segments:20,massPerMetre:.045,stiffness:12000,breakForce:6000,diameter:.009});
const zero=()=>new THREE.Vector3();
export function flightQuaternion(get){return new THREE.Quaternion().setFromEuler(new THREE.Euler(-get('attitude/theta-rad'),Math.PI-get('attitude/psi-rad'),get('attitude/phi-rad'),'YXZ'));}
export function hookPosition(position,get,forward){return new THREE.Vector3(0,-.15,forward).applyQuaternion(flightQuaternion(get)).add(position);}
export function applyTowForce(set,get,force){
 const body=force.clone().applyQuaternion(flightQuaternion(get).invert()),m=body.length();
 set('external_reactions/flightline_tow/magnitude',m/4.4482216153);
 set('external_reactions/flightline_tow/x',m?body.z/m:1);
 set('external_reactions/flightline_tow/y',m?-body.x/m:0);
 set('external_reactions/flightline_tow/z',m?-body.y/m:0);
}
export function withTowHook(xml,{forward=3,cg=[0,0,0]}={}){
 const force=`<force name="flightline_tow" frame="BODY"><location unit="M"><x>${cg[0]-forward}</x><y>${cg[1]}</y><z>${cg[2]-.15}</z></location><direction><x>1</x><y>0</y><z>0</z></direction></force>`;
 if(xml.includes('</external_reactions>'))return xml.replace('</external_reactions>',force+'</external_reactions>');
 if(!/<external_reactions\b/.test(xml)&&xml.includes('</fdm_config>'))return xml.replace('</fdm_config>',`<external_reactions>${force}</external_reactions></fdm_config>`);
 return xml;
}
export function modelCg(xml){
 const mass=xml.match(/<mass_balance>[\s\S]*?<location name="CG" unit="(\w+)">([\s\S]*?)<\/location>/);
 if(!mass)return [0,0,0];const scale=mass[1]==='IN'?.0254:mass[1]==='FT'?.3048:1;
 return ['x','y','z'].map(axis=>Number(mass[2].match(new RegExp(`<${axis}>\\s*([^<]+)`))?.[1]||0)*scale);
}

// Unilateral XPBD distance constraints: rope can pull but cannot push. Node
// inertia, gravity, aerodynamic drag and ground friction remain active when slack.
export class TowRope{
 constructor(config={}){this.config={...TOW_CONFIG,...config};this.nodes=[];this.attached=false;this.broken=false;this.tension=0;}
 reset(a,b){const n=this.config.segments;this.nodes=Array.from({length:n+1},(_,i)=>({p:a.clone().lerp(b,i/n),v:zero()}));this.previousA=a.clone();this.previousB=b.clone();this.attached=true;this.broken=false;this.tension=0;}
 release(){this.attached=false;this.tension=0;}
 step(dt,a,b,{ground=()=>-Infinity,wind=zero()}={}){
 const fa=zero(),fb=zero();if(!this.nodes.length)return {a:fa,b:fb};
 const tangent=zero(),crossflow=zero(),delta=zero();
 const {segments:n,length,massPerMetre,stiffness,breakForce}=this.config,rest=length/n,mass=rest*massPerMetre,h=dt/4;
 for(let sub=0;sub<4;sub++){
  const anchorA=this.previousA.clone().lerp(a,(sub+1)/4),anchorB=this.previousB.clone().lerp(b,(sub+1)/4);
  const old=this.nodes.map(node=>node.p.clone()),lambda=new Float64Array(n);
  for(let i=0;i<=n;i++){
   const node=this.nodes[i];if(i===0&&this.attached){node.p.copy(anchorA);continue;}if(i===n){node.p.copy(anchorB);continue;}
   node.v.y-=9.80665*h;
   const air=node.v.clone().sub(wind);
   // Project out the velocity along the cable. Only crossflow sees its full side area.
   tangent.subVectors(old[Math.min(i+1,n)],old[Math.max(i-1,0)]).normalize();
   crossflow.copy(air).addScaledVector(tangent,-air.dot(tangent));
   const drag=.5*1.225*this.config.diameter*rest*h/mass;
   // Dampen stretch oscillations relative to the moving anchors, preserving
   // uniform rope translation rather than inventing speed-dependent tow drag.
   if(this.attached){const reference=a.clone().sub(this.previousA).lerp(b.clone().sub(this.previousB),i/n).divideScalar(dt);node.v.sub(reference).multiplyScalar(Math.exp(-4*h)).add(reference);}node.v.addScaledVector(crossflow,-Math.min(.5,1.1*crossflow.length()*drag)).addScaledVector(air,-Math.min(.5,.025*air.length()*drag));node.p.addScaledVector(node.v,h);
  }
  const alpha=1/(stiffness*n*h*h);
  for(let iteration=0;iteration<24;iteration++)for(let j=0;j<n;j++){
   const left=this.nodes[j],right=this.nodes[j+1],d=delta.subVectors(right.p,left.p).length();if(d<1e-9)continue;
   const w0=j===0&&this.attached?0:1/mass,w1=j+1===n?0:1/mass;
   const change=(-(d-rest)-alpha*lambda[j])/(w0+w1+alpha),next=Math.min(0,lambda[j]+change),dl=next-lambda[j];lambda[j]=next;
   delta.multiplyScalar(dl/d);left.p.addScaledVector(delta,-w0);right.p.addScaledVector(delta,w1);
  }
  for(let i=0;i<=n;i++){
   if((i===0&&this.attached)||i===n)continue;
   const node=this.nodes[i],floor=ground(node.p.x,node.p.z)+.015;
   node.p.y=Math.max(floor,node.p.y);node.v.copy(node.p).sub(old[i]).divideScalar(h);
   if(node.p.y<=floor+.001){node.v.y=Math.max(0,node.v.y);const friction=Math.max(0,1-.6*9.81*h/Math.max(.01,Math.hypot(node.v.x,node.v.z)));node.v.x*=friction;node.v.z*=friction;}
  }
  const tensionA=-lambda[0]/(h*h),tensionB=-lambda[n-1]/(h*h);
  if(this.attached)fa.addScaledVector(this.nodes[1].p.clone().sub(anchorA).normalize(),tensionA/4);
  fb.addScaledVector(this.nodes[n-1].p.clone().sub(anchorB).normalize(),tensionB/4);
  if(this.attached&&Math.max(tensionA,tensionB)>breakForce){this.release();this.broken=true;this.previousA.copy(a);this.previousB.copy(b);return {a:zero(),b:zero()};}
 }
 this.previousA.copy(a);this.previousB.copy(b);this.tension=this.attached?fa.length():0;
 return {a:this.attached?fa:zero(),b:fb};
 }
}
