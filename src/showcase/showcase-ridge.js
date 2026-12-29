import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {smoothstep} from '../scenery/airfield/ground.js';

// Find a crest with a substantial drop ahead inside the central terrain tiles.
// Height is fixed for the shot: late tile updates must not make the camera bob.
export function chooseRidgeRoute(heightAt){
 // Authored Romsdalen corridor, independent of which tiles load first.
 // The camera follows from behind, then rises and pulls back over the valley.
 const route={x:-4600,z:-4200,heading:2.15,altitude:heightAt(-4600,-4200)+650};
 // Cover the entire aircraft path, pullback camera and companion circles.
 for(let d=-700;d<=1800;d+=100)for(let side=-350;side<=350;side+=100){
  const x=route.x+Math.sin(route.heading)*d+Math.cos(route.heading)*side;
  const z=route.z-Math.cos(route.heading)*d+Math.sin(route.heading)*side;
  route.altitude=Math.max(route.altitude,heightAt(x,z)+650);
 }
 return route;
}

export function ridgePose(route,seconds,duration){
 const u=Clamp(seconds/duration,0,1);
 const reveal=smoothstep(u,.05,.95);
 const distance=-340+seconds*29,side=100*reveal;
 const forward=new Vector3(Math.sin(route.heading),0,-Math.cos(route.heading));
 const right=new Vector3(Math.cos(route.heading),0,Math.sin(route.heading));
 const position=new Vector3(route.x,route.altitude,route.z).add(forward.scale(distance)).add(right.scale(side));
 const bank=-.24*Math.sin(Math.PI*smoothstep(u,.2,.85));
 const camera=position.clone().add(forward.scale(-25-45*reveal)).add(right.scale(8+12*reveal));
 // Rise gently as the aircraft recedes. The shallow viewing angle keeps
 // the valley panorama dominant instead of close, low-resolution ground.
 camera.y+=6+14*reveal;
 return {position,camera,bank,heading:route.heading,forward,right};
}
