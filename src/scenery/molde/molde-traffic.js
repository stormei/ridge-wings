import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {localPoint,makePath,alongPath} from './molde-traffic-data.js';

export function buildTrafficRoutes(roads,site){
 const edges=[],nodes=new Map(),key=p=>`${p[0].toFixed(6)},${p[1].toFixed(6)}`;
 for(const road of roads){const directions=road.reverse?[road.points.slice().reverse()]:road.oneway?[road.points]:[road.points,road.points.slice().reverse()];
  for(const points of directions){const path=makePath(points.map(p=>localPoint(...p,site)));if(path.length<2||path.at(-1).d<10)continue;const edge={path,start:key(points[0]),end:key(points.at(-1)),speed:Math.min(70,road.speed)/3.6,id:road.id};edges.push(edge);if(!nodes.has(edge.start))nodes.set(edge.start,[]);nodes.get(edge.start).push(edge);}
 }
 const routes=[];
 for(let i=0;i<Math.min(120,edges.length);i++){
  let edge=edges[(i*37)%edges.length],speed=edge.speed;const points=edge.path.map(({x,z})=>({x,z}));
  for(let step=0;step<24;step++){const next=(nodes.get(edge.end)||[]).filter(n=>n.id!==edge.id);if(!next.length)break;const a=edge.path.at(-2),b=edge.path.at(-1),dx=b.x-a.x,dz=b.z-a.z;
   next.sort((u,v)=>{const score=n=>{const p=n.path[1],q=n.path[0];return (dx*(p.x-q.x)+dz*(p.z-q.z))/(Math.hypot(dx,dz)*Math.hypot(p.x-q.x,p.z-q.z)||1);};return score(v)-score(u);});
   edge=next[(i+step)%7===0?Math.min(1,next.length-1):0];points.push(...edge.path.slice(1).map(({x,z})=>({x,z})));speed=Math.min(speed,edge.speed);
  }
  const path=makePath(points);if(path.at(-1)?.d>120)routes.push({path,speed:Math.max(5,speed),offset:(i*.61803398875%1)*path.at(-1).d});
 }
 return routes;
}

function carBatches(root,capacity){
 const body=[],glass=[],rubber=[],lamps=[],parts=[body,glass,rubber,lamps];
 const box=(list,w,h,d,x,y,z)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);list.push(g);};
 box(body,1.82,.65,4.3,0,.64,0);box(body,1.55,.55,2.12,0,1.2,.12);box(glass,1.57,.4,2.14,0,1.22,.12);
 for(const side of [-1,1])for(const z of [-1.35,1.35]){const g=new THREE.CylinderGeometry(.32,.32,.2,8);g.rotateZ(Math.PI/2);g.translate(side*.88,.33,z);rubber.push(g);}
 for(const x of [-1,1])box(lamps,.28,.12,.05,x*.64,.68,-2.17);
 const materials=[new THREE.MeshStandardMaterial({color:0xffffff,roughness:.52}),new THREE.MeshStandardMaterial({color:0x233744,roughness:.3,metalness:.25}),new THREE.MeshStandardMaterial({color:0x202323,roughness:.95}),new THREE.MeshStandardMaterial({color:0xe5cb7e,emissive:0x89794b,emissiveIntensity:.3})];
 const meshes=parts.map((geometries,i)=>{const flat=geometries.map(g=>g.toNonIndexed()),geometry=mergeGeometries(flat);new Set([...flat,...geometries]).forEach(g=>g.dispose());const mesh=new THREE.InstancedMesh(geometry,materials[i],capacity);mesh.name=`car-part-${i}`;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true;root.add(mesh);return mesh;});
 return {meshes,body:meshes[0],dispose(){meshes.forEach(m=>{m.geometry.dispose();m.material.dispose();m.dispose();});}};
}

export function createMoldeTraffic(scene,site,height,{fetcher=fetch,onStatus=()=>{}}={}){
 const root=new THREE.Group();root.name='Molde road traffic · simulated cars';scene.add(root);
 const cars=carBatches(root,120),dummy=new THREE.Object3D(),colour=new THREE.Color();
 const colours=[0xf2f0e7,0x4c5a61,0x1d3d5f,0x963d31,0x727f83,0x25282a];
 let disposed=false,enabled=true,routes=[],nextFrame=0,nextStatus=0;
 const roadAbort=new AbortController();
 fetcher('/scenery/molde/traffic-roads.json',{signal:roadAbort.signal}).then(r=>{if(!r.ok)throw Error('Road data unavailable');return r.json();}).then(data=>{if(!disposed)routes=buildTrafficRoutes(data.roads,site);}).catch(e=>{if(!disposed)console.warn('Molde traffic roads:',e);});
 return {
  setEnabled(value){enabled=!!value;root.visible=enabled;nextStatus=0;},
  update(time,camera){
   if(disposed||!enabled||time<nextFrame)return;nextFrame=time+.1;
   if(typeof document!=='undefined'&&document.hidden)return;
   let count=0;
   for(let i=0;i<routes.length;i++){
    const r=routes[i],length=r.path.at(-1).d,d=(r.offset+time*r.speed)%length;if(d<8||length-d<8)continue;
    const p=alongPath(r.path,d),l=Math.hypot(p.dx,p.dz)||1;p.x-=p.dz/l*1.5;p.z+=p.dx/l*1.5;
    if(Math.hypot(p.x-camera.x,p.z-camera.z)>9000)continue;
    const y=height(p.x,p.z);if(y===null||!Number.isFinite(y)||y< -20)continue;
    dummy.position.set(p.x,y+.22,p.z);dummy.rotation.set(0,p.yaw,0);dummy.updateMatrix();
    for(const mesh of cars.meshes)mesh.setMatrixAt(count,dummy.matrix);
    cars.body.setColorAt(count,colour.setHex(colours[i%colours.length]));count++;
   }
   for(const mesh of cars.meshes){mesh.count=count;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
   if(time>=nextStatus){nextStatus=time+5;onStatus({cars:count,source:'Simulated road traffic'});}
  },
  dispose(){disposed=true;roadAbort.abort();cars.dispose();root.removeFromParent();}
 };
}
