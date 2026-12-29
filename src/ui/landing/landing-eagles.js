import {GroundPart,groundStyle,groundGeometry,attachGround} from '../../scenery/airfield/ground.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {CreateSphereVertexData} from '@babylonjs/core/Meshes/Builders/sphereBuilder.js';
import earcut from 'earcut';

// Original, metre-scale silhouettes: broad soaring wings, separated primary
// feathers and a fanned tail. Designed for medium-distance scenery, not close-ups.
export function eaglePose(time,index){
 const phase=time*(.025+index*.003)+index*2.1;
 const radius=20+index*7, speed=.025+index*.003;
 const cycle=(time+index*9)%31;
 const burst=cycle<2.4?Math.sin(Math.PI*cycle/2.4)**2:0;
 return {x:Math.cos(phase)*radius,z:Math.sin(phase)*radius,
  y:Math.sin(phase*.7+index)*3,yaw:Math.atan2(-Math.sin(phase),Math.cos(phase)),
  bank:-Math.atan(radius*speed*radius*speed/(9.81*radius)),
  wing:.075+.025*Math.sin(time*.7+index)+burst*.28*Math.sin(cycle*11)};
}

export function createLandingEagles(scene,{origin,heading,heightAt}){
 const root=attachGround(scene,new GroundPart());root.name='Landing soaring eagles';
 const material=groundStyle({color:0x30291f,roughness:.95,side:2});
 const birds=[];
 const outline=points=>groundGeometry(points.flatMap(([x,z])=>[x,0,z]),{indices:earcut(points.flat())});
 const wing=outline([[0,-.23],[.35,-.24],[.8,-.12],[1.18,.03],[1.12,.10],[.90,.04],[1.12,.20],[1.06,.25],[.85,.13],[1.02,.33],[.94,.36],[.75,.22],[.88,.42],[.79,.43],[.60,.29],[.64,.44],[.46,.38],[.20,.23],[0,.19]]);
 const tail=outline([[-.08,.15],[-.23,.60],[.23,.60],[.08,.15]]);
 const {positions,indices,normals}=CreateSphereVertexData({diameter:2,segments:6,sideOrientation:1});
 const body=groundGeometry(positions,{indices,normals});
 for(let i=0;i<3;i++){
  const group=new GroundPart(),left=new GroundPart(),right=new GroundPart();
  const torso=new GroundPart(body,material);torso.scale.set(.095,.085,.32);
  const head=new GroundPart(body,material);head.scale.set(.066,.06,.09);head.position.z=-.31;
  right.add(new GroundPart(wing,material));const other=new GroundPart(wing,material);other.scale.x=-1;left.add(other);
  for(const part of [torso,head,left,right,new GroundPart(tail,material)])group.add(part);root.add(group);
  const depth=65+i*40,lateral=22+i*10;
  // Keep the same distance and scale, but silhouette the birds against sky
  // on the right of the title instead of losing them over the dark valley.
  const center=new Vector3(origin.x+Math.sin(heading)*depth+Math.cos(heading)*lateral,origin.y+12+i*5,origin.z-Math.cos(heading)*depth+Math.sin(heading)*lateral);
  birds.push({group,left,right,center});
 }
 return {update(time){birds.forEach((b,i)=>{
  const p=eaglePose(time,i),x=b.center.x+p.x,z=b.center.z+p.z;
  b.group.position.set(x,Math.max(b.center.y+p.y,heightAt(x,z)+60),z);
  b.group.rotation.set(0,p.yaw+Math.PI,p.bank);
  b.left.rotation.z=-p.wing;b.right.rotation.z=p.wing;
 });},dispose(){root.dispose();}};
}
