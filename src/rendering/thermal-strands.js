import {Color,Vector3} from 'three';
import {airflowPalette} from '../flight/airflow-color.js';
import {continuous,visionFade} from '../atmosphere/thermal-vision.js';

const lift=new Color(airflowPalette.lift),strong=new Color(airflowPalette.strongLift);
const sink=new Color(airflowPalette.sink);
const unit=x=>Math.max(0,Math.min(1,x));
const tau=Math.PI*2;

// Draw only between neighbouring cross-sections with the same measured
// sign. Animation speed is exaggerated for legibility, as in Lift Flow.
export function drawThermalStrands(attributes,sites,focus,opacity,selected){
 const {start,end,tint,widthScale,trailProgress}=attributes;
 let n=0;
 const a=new Vector3(),b=new Vector3();
 function stroke(colour,alpha,width,p0,p1){
  if(n>=start.count||alpha<.025)return;
  start.setXYZ(n,a.x,a.y,a.z);
  end.setXYZ(n,b.x,b.y,b.z);
  tint.setXYZW(n,colour.r,colour.g,colour.b,alpha);
  widthScale.setX(n,width);
  trailProgress.setXY(n++,p0,p1);
 }
 function offset(v,p,q,t,angle,r){
  const y=p.y+t*(q.y-p.y);
  const phase=angle+y*.014;
  const radius=r*(p.radius+t*(q.radius-p.radius));
  v.set(p.x+t*(q.x-p.x)+radius*(Math.cos(angle)+.19*Math.sin(phase)),y,
   p.z+t*(q.z-p.z)+radius*(Math.sin(angle)+.17*Math.cos(phase*.78)));
 }
 function bundle(low,high,site,down){
  const speed=Math.min(Math.abs(low.up),Math.abs(high.up));
  if(low.up*high.up<=0||(low.up<0)!==down)return;
  const strength=unit((speed-.08)/(down ? .4 : 1.1));
  const highlighted=site===selected;
  const alpha=opacity*strength*visionFade(low,focus)*(highlighted?1:.68);
  if(alpha<.04)return;
  const amount=down?3:13;
  const from=down?high:low,to=down?low:high;
  const interval=high.y-low.y;
  for(let i=0;i<amount;i++){
   const angle=i*2.39996+site.angle;
   const r=down ? .13*i : Math.sqrt((i+.5)/amount)*.92;
   const colour=down?sink:i<3&&speed>=2?strong:lift;
   const spacing=380+i*9;
   const travel=site.travel*(down ? .55 : 1);
   const phase=(travel-(down?-from.y:from.y))/spacing+i*.618+site.angle;
   const t=(phase-Math.floor(phase))*spacing/interval;
   const shade=alpha*(down ? .86 : 1-.36*r);
   const steps=down?1:3;
   offset(a,from,to,0,angle,r);
   for(let k=1;k<=steps;k++){
    offset(b,from,to,k/steps,angle,r);
    const wave=.5+.5*Math.cos(tau*(phase-(k-.5)/steps*interval/spacing));
    const spine=highlighted&&i<3&&!down;
    stroke(colour,shade*(spine ? .62+.38*wave : .36+.56*wave),spine?2.25:down?1.6:1.28,.52,.76);
    a.copy(b);
   }
   if(t>=1)continue;
   offset(a,from,to,unit(t-.36),angle,r);
   offset(b,from,to,t,angle,r);
   const fade=unit(Math.min(t,1-t)*6);
   stroke(colour,alpha*fade,highlighted?2.45:1.84,0,1);
   // Sparse directional ticks also make the flow readable when paused.
   if(i%5===0){
    const dx=b.x-focus.x,dz=b.z-focus.z;
    const d=Math.max(1,Math.hypot(dx,dz));
    const size=Math.min(24,d*.011);
    for(const side of [-1,1]){
     offset(a,from,to,Math.max(0,t-size/interval),angle,r);
     a.x+=side*dz/d*size*.58;
     a.z-=side*dx/d*size*.58;
     stroke(colour,alpha*fade,highlighted?2.5:1.8,.5,1);
    }
   }
  }
 }
 for(const site of sites){
  const points=site.points;
  for(let i=1;i<points.length;i++){
   const high=points[i-1],low=points[i];
   if(!continuous(high,low))continue;
   bundle(low,high,site,false);
   for(let side=0;side<2;side++)bundle(low.sides[side],high.sides[side],site,true);
  }
  if(site===selected&&site.wing){
   const p=site.wing;
   for(let j=0;j<32;j++){
    const u=tau*j/32,v=u+tau*.64/32;
    a.set(p.x+p.radius*Math.cos(u),focus.y,p.z+p.radius*Math.sin(u));
    b.set(p.x+p.radius*Math.cos(v),focus.y,p.z+p.radius*Math.sin(v));
    stroke(lift,opacity,1.4,.8,1);
   }
  }
 }
 return n;
}

// Both guides are mutually exclusive. Reuse the scene's existing depth-tested
// streak mesh after Lift Flow has released it for this frame.
export function thermalStrandRenderer(scene,geometry,canvas){
 const mesh=scene.children.find(node=>node.geometry===geometry);
 const {viewport,aircraftPosition}=mesh.material.uniforms;
 return (sites,focus,opacity,selected)=>{
  viewport.value.set(Math.max(1,canvas.clientWidth),Math.max(1,canvas.clientHeight));
  aircraftPosition.value.copy(focus);
  const count=drawThermalStrands(geometry.attributes,sites,focus,opacity,selected);
  mesh.visible=count>0;
  geometry.instanceCount=count;
  if(count>0)for(const name of ['start','end','tint','widthScale','trailProgress']){
   const attr=geometry.attributes[name];
   attr.clearUpdateRanges();
   attr.addUpdateRange(0,count*attr.itemSize);
   attr.needsUpdate=true;
  }
 };
}
