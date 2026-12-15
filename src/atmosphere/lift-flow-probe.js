import * as THREE from 'three';

const PICK_RADIUS_PX=13, CHECK_INTERVAL_MS=70;
const clamp01=value=>Math.min(1,Math.max(0,value));

export function terrainObscuresAirflow(origin,target,height){
 const dx=target.x-origin.x,dz=target.z-origin.z,dy=target.y-origin.y;
 const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/85));
 for(let i=1;i<steps;i++){
  const fraction=i/steps;
  if(height(origin.x+dx*fraction,origin.z+dz*fraction)>origin.y+dy*fraction-4)return true;
 }
 return false;
}

export function createLiftFlowProbe(scene,canvas){
 const label=document.createElement('div');
 label.className='lift-flow-probe';
 label.hidden=true;
 document.body.append(label);
 const positions=new THREE.Float32BufferAttribute(new Float32Array(6),3);
 const distances=new THREE.Float32BufferAttribute(new Float32Array(2),1);
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',positions);
 geometry.setAttribute('lineDistance',distances);
 const material=new THREE.LineDashedMaterial({color:0xdbe8f0,dashSize:11,gapSize:8,transparent:true,opacity:.86,depthWrite:false,toneMapped:false});
 const stem=new THREE.Line(geometry,material);
 stem.name='airflow distance probe';stem.visible=false;stem.frustumCulled=false;
 scene.add(stem);

 const cameraProjection=new THREE.Matrix4(),a=new THREE.Vector4(),b=new THREE.Vector4(),point=new THREE.Vector3();
 let pointer=null,nextUpdate=0;
 function hide(){label.hidden=true;stem.visible=false;}
 function move(event){if(event.pointerType!=='touch')pointer={x:event.clientX,y:event.clientY};}
 function clear(){pointer=null;hide();}
 canvas.addEventListener('pointermove',move);
 canvas.addEventListener('pointerleave',clear);

 return {
  update({enabled,now,camera,focus,height,streaks}){
   if(!enabled||!pointer){hide();return;}
   if(now<nextUpdate)return;
   nextUpdate=now+CHECK_INTERVAL_MS;
   const bounds=canvas.getBoundingClientRect();
   if(!bounds.width||!bounds.height){hide();return;}
   camera.updateMatrixWorld();
   cameraProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   const {start,end,tint}=streaks.attributes;
   const hits=[];
   for(let i=0;i<streaks.instanceCount;i++){
    if(tint.getW(i)<.19)continue;
    a.set(start.getX(i),start.getY(i),start.getZ(i),1).applyMatrix4(cameraProjection);
    b.set(end.getX(i),end.getY(i),end.getZ(i),1).applyMatrix4(cameraProjection);
    if(a.w<=0||b.w<=0)continue;
    const sx=bounds.left+(a.x/a.w+1)*bounds.width*.5,sy=bounds.top+(1-a.y/a.w)*bounds.height*.5;
    const dx=bounds.left+(b.x/b.w+1)*bounds.width*.5-sx,dy=bounds.top+(1-b.y/b.w)*bounds.height*.5-sy;
    const screenLength=dx*dx+dy*dy;
    if(screenLength<4)continue;
    const screenFraction=clamp01(((pointer.x-sx)*dx+(pointer.y-sy)*dy)/screenLength);
    const left=sx+dx*screenFraction,top=sy+dy*screenFraction;
    const gap=Math.hypot(left-pointer.x,top-pointer.y);
    if(gap>PICK_RADIUS_PX)continue;
    // Translate the hit on the projected streak back to a world-space point.
    const fraction=screenFraction*a.w/((1-screenFraction)*b.w+screenFraction*a.w);
    const x=THREE.MathUtils.lerp(start.getX(i),end.getX(i),fraction);
    const y=THREE.MathUtils.lerp(start.getY(i),end.getY(i),fraction);
    const z=THREE.MathUtils.lerp(start.getZ(i),end.getZ(i),fraction);
    const range=Math.hypot(x-focus.x,y-focus.y,z-focus.z);
    // Prefer the nearer streak when two nearly overlap under the pointer.
    hits.push({x,y,z,left,top,range,score:gap+range/950});
   }
   hits.sort((first,second)=>first.score-second.score);
   for(const hit of hits.slice(0,8)){
    const ground=height(hit.x,hit.z);
    if(!Number.isFinite(ground)||hit.y<=ground+5)continue;
    point.set(hit.x,hit.y,hit.z);
    if(terrainObscuresAirflow(camera.position,point,height))continue;
    const range=hit.range>=1000?`${(hit.range/1000).toFixed(1)} km`:`${Math.round(hit.range/10)*10} m`;
    label.textContent=`${range} away · ${Math.round((hit.y-ground)/10)*10} m above terrain`;
    label.style.left=`${hit.left}px`;
    label.style.top=`${hit.top}px`;
    label.hidden=false;
    positions.setXYZ(0,hit.x,ground+4,hit.z);positions.setXYZ(1,hit.x,hit.y,hit.z);
    distances.setX(1,hit.y-ground-4);
    positions.needsUpdate=true;distances.needsUpdate=true;
    stem.visible=true;
    return;
   }
   hide();
  },
  dispose(){
   canvas.removeEventListener('pointermove',move);
   canvas.removeEventListener('pointerleave',clear);
   label.remove();stem.removeFromParent();geometry.dispose();material.dispose();
  }
 };
}
