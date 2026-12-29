import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {TowRope} from '../../flight/aerotow-physics.js';
import {HemisphereLight,Group,Line,LineBasicMaterial,BufferGeometry,Float32BufferAttribute,DynamicDrawUsage} from 'three';
import {showcaseRunwayCenter} from '../../showcase/showcase-action-airfield.js';
import {BJORLI_RUNWAY} from '../../scenery/bjorli/bjorli-airfield-layout.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {loadEurofox,EUROFOX} from '../../aircraft/powered/eurofox2k-aircraft.js';

// A staged airborne tow for the landing film. Local +Z points nose-forward.
export async function loadLandingTow(scene,options={}){
 const tug=await loadEurofox(new GLTFLoader(),{...options,rotationY:EUROFOX.modelRotationY});
 const rig=new Group();
 const runway=showcaseRunwayCenter(),heading=BJORLI_RUNWAY.headingDeg*Math.PI/180;
 const speed=32,climb=2.1;
 // The staged ground track has its own relative wind, independent of the
 // ridge flight running underneath the cut. Wind components are east/south.
 const windToward=(260+180)*Math.PI/180,windMps=14*.514444;
 const east=speed*Math.sin(heading)-windMps*Math.sin(windToward);
 const north=speed*Math.cos(heading)-windMps*Math.cos(windToward);
 const lateral=east*Math.cos(heading)-north*Math.sin(heading);
 const airspeed=Math.hypot(east,north,climb);
 const airflow={canopyFlutter:true,airspeedKts:airspeed/.514444,betaDeg:Math.asin(lateral/airspeed)*180/Math.PI,yawRate:0};
 const climbAngle=Math.atan2(climb,speed);
 const rope=new TowRope();
 const positions=new Float32BufferAttribute((rope.config.segments+1)*3,3).setUsage(DynamicDrawUsage);
 const line=new Line(new BufferGeometry().setAttribute('position',positions),new LineBasicMaterial({color:0xe1c179}));
 line.frustumCulled=false;line.visible=false;
 const a=new Vector3(),b=new Vector3(),startA=new Vector3(),startB=new Vector3(),endA=new Vector3(),endB=new Vector3();
 const rotation=Quaternion.Identity(),origin=new Vector3();
 const wind=new Vector3(windMps*Math.sin(windToward),0,-windMps*Math.cos(windToward));
 const velocity=new Vector3(speed*Math.sin(heading),climb,-speed*Math.cos(heading));
 let lastSeconds=null;
 // Skylight through the doors and windscreen lifts the shaded gauge faces.
 const cabinFill=new HemisphereLight(0xe0eeff,0xa79579,.48);
 cabinFill.layers.set(1);scene.add(cabinFill);cabinFill.visible=false;
 rig.add(tug.model);
 tug.model.position.z=67.035;
 rig.visible=false;scene.add(rig,line);
 tug.setElectrical({masterOn:true,avionicsOn:true});
 return {
  model:tug.model,glass:tug.glass,airflow,pilotEye:tug.controls.getNode('COCKPIT_CAMERA'),
  update(hero,active,dt,seconds,inCockpit=false){
   cabinFill.visible=active&&inCockpit;
   rig.visible=line.visible=active;
   if(!active){lastSeconds=null;return;}
   // Stage the airborne formation on the extended runway centreline. The
   // free-flight state continues underneath and resumes at the following cut.
   airflow.rollRate=.012*.38*Math.cos(seconds*.38);
   const along=200+speed*seconds;
   hero.position.set(runway.x+Math.sin(heading)*along,runway.y+400+climb*seconds,
    runway.z-Math.cos(heading)*along);
   hero.rotation.set(-climbAngle,Math.PI-heading,.012*Math.sin(seconds*.38),'YXZ');
   rig.position.copy(hero.position);rig.quaternion.copy(hero.quaternion);
   const q=rig.quaternion;rotation.set(q.x,q.y,q.z,q.w);origin.copyFromFloats(rig.position.x,rig.position.y,rig.position.z);
   endA.set(0,-.15,3).applyRotationQuaternionInPlace(rotation).addInPlace(origin);
   endB.set(0,-.15,tug.model.position.z-4).applyRotationQuaternionInPlace(rotation).addInPlace(origin);
   const interval=seconds-lastSeconds;
   if(lastSeconds===null||interval<0||interval>.25){
    rope.reset(endA,endB);
    for(const node of rope.nodes)node.v.copyFrom(velocity);
   }else if(interval>0){
    startA.copyFrom(rope.previousA);startB.copyFrom(rope.previousB);
    const steps=Math.ceil(interval*120);
    for(let i=1;i<=steps;i++){
     Vector3.LerpToRef(startA,endA,i/steps,a);Vector3.LerpToRef(startB,endB,i/steps,b);
     rope.step(interval/steps,a,b,{wind});
    }
   }
   lastSeconds=seconds;
   rope.nodes.forEach(({p},i)=>positions.setXYZ(i,p.x,p.y,p.z));
   positions.needsUpdate=true;
   tug.setFlightData({iasKph:airspeed*3.6,altitudeM:rig.position.y+Math.sin(climbAngle)*tug.model.position.z,
    varioMps:climb,headingDeg:BJORLI_RUNWAY.headingDeg,pitchDeg:climbAngle*180/Math.PI,
    bankDeg:hero.rotation.z*180/Math.PI,groundSpeedMps:speed});
   tug.controls.setPropellerRPM(2050);tug.controls.update(dt);
  },
  dispose(){cabinFill.removeFromParent();rig.removeFromParent();line.removeFromParent();line.geometry.dispose();line.material.dispose();tug.dispose();}
 };
}
