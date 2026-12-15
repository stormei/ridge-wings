import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Each station describes a cross section from sill to shoulder. The taper at
// the windscreen and tail remains visible from a glider above the fjord.
function shell(stations){
 const vertices=[],indices=[];
 for(const [z,bottom,top,baseWidth,topWidth] of stations){
  vertices.push(-baseWidth,bottom,z,-topWidth,top,z,topWidth,top,z,baseWidth,bottom,z);
 }
 for(let row=0;row<stations.length-1;row++)for(let side=0;side<4;side++){
  const a=row*4+side,b=row*4+(side+1)%4;
  indices.push(a,b,a+4,b,b+4,a+4);
 }
 const end=vertices.length/3-4;
 indices.push(0,2,1,0,3,2,end,end+1,end+2,end,end+2,end+3);
 // The cross sections run clockwise when seen from the front.
 indices.reverse();
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);
 const flat=g.toNonIndexed();flat.computeVertexNormals();g.dispose();return flat;
}

export function createFerryDeckCars(fourLane=false){
 const root=new THREE.Group();root.name='Vestrefjord vehicle deck · 50 cars';
 const paint=[0x828789,0xe8e7e2,0x24272a,0xa02a30];
 const poses=[],colors=[],dummy=new THREE.Object3D();
 for(let lane=0;lane<(fourLane?4:3);lane++){
  const count=fourLane ? (lane===0||lane===3?13:12) : (lane===1?16:17);
  for(let row=0;row<count;row++){
   const i=poses.length;
   // The new vessel has a raised deck and centre barriers on both approaches.
   const x=fourLane ? (lane-1.5)*3.02 : (lane-1)*3.3;
   const z=fourLane ? (row<4 ? -40.5+row*5.55 : row>=count-4 ? 40.5-(count-1-row)*5.55 : (row-(count-1)/2)*5.5) : (row-(count-1)/2)*5.18;
   dummy.position.set(x+.09*Math.sin(i*17.1),fourLane?3.81:2.40,z+.13*Math.sin(i*5.1));
   dummy.rotation.y=.014*Math.sin(i*3.7);
   dummy.scale.set(.97+.045*Math.cos(i*2.7),1+.09*Math.sin(i*2.2),.98+.065*Math.sin(i*1.8));
   dummy.updateMatrix();poses.push(dummy.matrix.clone());colors.push(new THREE.Color(paint[(row*3+lane+Math.floor(row/3))%4]));
  }
 }
 function batch(name,geometry,material,perCarPaint=false){
  const mesh=new THREE.InstancedMesh(geometry,material,poses.length);mesh.name=name;
  poses.forEach((matrix,i)=>{mesh.setMatrixAt(i,matrix);if(perCarPaint)mesh.setColorAt(i,colors[i]);});
  mesh.castShadow=mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);
 }
 function combine(parts){const merged=mergeGeometries(parts);parts.forEach(p=>p.dispose());return merged;}
 const body=shell([[-2.13,.35,.72,.72,.79],[-1.75,.29,.94,.85,.88],[1.38,.29,.93,.85,.88],[2.17,.36,.73,.74,.79]]);
 const roof=shell([[-.98,1.38,1.43,.62,.60],[-.72,1.47,1.51,.66,.63],[.41,1.47,1.51,.65,.62],[.55,1.43,1.46,.63,.60]]);
 batch('Painted bodies and roofs',combine([body,roof]),new THREE.MeshPhysicalMaterial({roughness:.32,metalness:.17,clearcoat:.55,clearcoatRoughness:.22}),true);
 batch('Cabin glazing',shell([[-1.56,.89,.96,.82,.78],[-.94,.92,1.42,.84,.63],[-.73,.92,1.49,.84,.66],[.43,.92,1.49,.84,.65],[1.15,.91,.95,.80,.76]]),new THREE.MeshStandardMaterial({color:0x283846,roughness:.19}));
 const tyres=[];
 for(const x of [-.82,.82])for(const z of [-1.33,1.36]){
  const tyre=new THREE.CylinderGeometry(.32,.32,.19,12);tyre.rotateZ(Math.PI/2);tyre.translate(x,.32,z);tyres.push(tyre);
 }
 batch('Tyres',combine(tyres),new THREE.MeshStandardMaterial({color:0x222426,roughness:.94}));
 for(const [name,z,color] of [['Headlamps',2.15,0xc5d1d7],['Tail lamps',-2.11,0xb91c24]]){
  const lamps=[-.56,.56].map(x=>new THREE.BoxGeometry(.34,.11,.07).translate(x,.66,z));
  batch(name,combine(lamps),new THREE.MeshStandardMaterial({color,roughness:.25}));
 }
 return root;
}
