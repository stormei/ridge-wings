import {Vector3,Quaternion} from '@babylonjs/core/Maths/math.vector.js';
import {TowRope} from '../../flight/aerotow-physics.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {createFlightRoot} from '../../aircraft/flight-part.js';
import {createTowline} from '../../flight/towline.js';
import {showcaseRunwayCenter} from '../../showcase/showcase-action-airfield.js';
import {BJORLI_RUNWAY} from '../../scenery/bjorli/bjorli-airfield-layout.js';
import {loadEurofox,EUROFOX} from '../../aircraft/powered/eurofox2k-aircraft.js';

// A staged airborne tow for the landing film. Local +Z points nose-forward.
export async function loadLandingTow(scene,{renderer,...options}){
 const tug=await loadEurofox(renderer.scene,{...options,rotationY:EUROFOX.modelRotationY});
 const rig=createFlightRoot(renderer.scene,'Landing towplane');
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
 const line=createTowline(renderer,rope);
 const a=new Vector3(),b=new Vector3(),startA=new Vector3(),startB=new Vector3(),endA=new Vector3(),endB=new Vector3();
 const rotation=rig.quaternion,origin=rig.position;
 const wind=new Vector3(windMps*Math.sin(windToward),0,-windMps*Math.cos(windToward));
 const velocity=new Vector3(speed*Math.sin(heading),climb,-speed*Math.cos(heading));
 let lastSeconds=null;
 // Skylight through the doors and windscreen lifts the shaded gauge faces.
 const cabinFill=new HemisphericLight('Tow cabin fill',Vector3.Up(),renderer.scene);
 cabinFill.diffuse=Color3.FromHexString('#e0eeff').toLinearSpace(true);
 cabinFill.groundColor=Color3.FromHexString('#a79579').toLinearSpace(true);
 cabinFill.intensity=.48;cabinFill.includeOnlyWithLayerMask=2;cabinFill.setEnabled(false);
 rig.attach(tug.model);
 tug.model.position.z=67.035;
 rig.visible=false;scene.add(rig);
 tug.setElectrical({masterOn:true,avionicsOn:true});
 return {
  model:tug.model,glass:tug.glass,airflow,pilotEye:tug.controls.getNode('COCKPIT_CAMERA'),
  update(hero,active,dt,seconds,inCockpit=false){
   cabinFill.setEnabled(active&&inCockpit);
   rig.visible=active;
   if(!active){line.hide();lastSeconds=null;return;}
   // Stage the airborne formation on the extended runway centreline. The
   // free-flight state continues underneath and resumes at the following cut.
   airflow.rollRate=.012*.38*Math.cos(seconds*.38);
   const along=200+speed*seconds;
   hero.position.set(runway.x+Math.sin(heading)*along,runway.y+400+climb*seconds,
    runway.z-Math.cos(heading)*along);
   const bank=.012*Math.sin(seconds*.38);
   Quaternion.RotationYawPitchRollToRef(Math.PI-heading,-climbAngle,bank,rotation);
   hero.quaternion.set(rotation.x,rotation.y,rotation.z,rotation.w);
   origin.set(hero.position.x,hero.position.y,hero.position.z);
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
   line.draw();
   tug.setFlightData({airspeedKmh:airspeed*3.6,altitudeM:rig.position.y+Math.sin(climbAngle)*tug.model.position.z,
    verticalSpeedMps:climb,headingDeg:BJORLI_RUNWAY.headingDeg,pitchDeg:climbAngle*180/Math.PI,
    bankDeg:bank*180/Math.PI,groundSpeedMps:speed});
   tug.controls.setPropellerRPM(2050);tug.controls.update(dt);
  },
  dispose(){cabinFill.dispose();line.dispose();tug.dispose();rig.dispose();}
 };
}
