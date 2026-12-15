import * as THREE from 'three';

export const ridgeAlong=-2000,ridgeAcross=3500;

// Two long passes along the valley with a banked return at each end.
export function ridgeFlight(observer,bearing){
 const forward=new THREE.Vector3(Math.sin(bearing),0,-Math.cos(bearing));
 const right=new THREE.Vector3(Math.cos(bearing),0,Math.sin(bearing));
 const radius=305,halfStraight=310;
 const trackBearing=bearing-Math.PI/2-.23;
 const along=new THREE.Vector3(Math.sin(trackBearing),0,-Math.cos(trackBearing));
 const inward=new THREE.Vector3(Math.cos(trackBearing),0,Math.sin(trackBearing));
 const start=observer.clone().addScaledVector(forward,109).addScaledVector(right,205);
 start.y+=12;
 function targetBank(state){
  // Project onto the central line segment. Its nearest point gives the normal
  // to either straight or to the semicircle beyond the end of the segment.
  const alongTrack=state.x*along.x+state.z*along.z-halfStraight*.66;
  const across=state.x*inward.x+state.z*inward.z-radius;
  const beyond=alongTrack-THREE.MathUtils.clamp(alongTrack,-halfStraight,halfStraight);
  const nx=-beyond*along.x-across*inward.x,nz=-beyond*along.z-across*inward.z;
  const error=(Math.hypot(nx,nz)-radius)/radius;
  const target=Math.atan2(nx,-nz)-Math.PI/2+Math.atan(error);
  const correction=Math.atan2(Math.sin(target-state.heading),Math.cos(target-state.heading));
  const turn=THREE.MathUtils.smoothstep(Math.abs(alongTrack),halfStraight-65,halfStraight+65);
  return turn*Math.atan2(state.speed**2,9.81*radius)+correction*.95;
 }
 return {start,heading:trackBearing,targetBank};
}

export function dressLandingRidge(scene,eye,heightAt){
 const group=new THREE.Group();group.name='Bjorli ridge foreground';scene.add(group);
 let seed=20381;
 const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
 const transform=new THREE.Object3D(),loader=new THREE.TextureLoader();
 const rockMap=loader.load('/scenery/voss-ground-sample/rock-color.jpg');
 rockMap.colorSpace=THREE.SRGBColorSpace;
 const rockMaterial=new THREE.MeshStandardMaterial({map:rockMap,normalMap:loader.load('/scenery/voss-ground-sample/rock-normal.jpg'),roughness:.96});
 function scatter(geometry,material,count){
  const mesh=new THREE.InstancedMesh(geometry,material,count);
  for(let i=0;i<count;i++){
   const angle=rand()*Math.PI*2,d=4+Math.pow(rand(),1.45)*145;
   const x=eye.x+Math.cos(angle)*d,z=eye.z+Math.sin(angle)*d;
   const size=.28+Math.pow(rand(),2)*2.9;
   transform.position.set(x,heightAt(x,z)-.18*size,z);
   transform.rotation.set(rand()*.5,rand()*Math.PI*2,rand()*.4);
   transform.scale.set(size*(.82+rand()*.4),size*(.52+rand()*.37),size);
   transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  }
  mesh.receiveShadow=true;mesh.castShadow=true;group.add(mesh);
 }
 for(let variant=0;variant<3;variant++){
  const rock=new THREE.IcosahedronGeometry(1,2),p=rock.attributes.position;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   const scale=.9+.13*Math.sin(5*x+3*y+variant)*Math.cos(4*z-variant);
   p.setXYZ(i,x*scale,Math.min(.74,y*scale)+x*.13,z*scale);
  }
  rock.computeVertexNormals();scatter(rock,rockMaterial,70);
 }
 return group;
}
