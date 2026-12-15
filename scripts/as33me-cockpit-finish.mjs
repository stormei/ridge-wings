import {fitLeftControls} from './as33me-left-controls.mjs';
import {fitPedals} from './as33me-pedals.mjs';
// Apply the cockpit finish to an exported AS 33 Me asset, in glTF mesh coordinates.
import {Matrix3, Matrix4, Quaternion, Ray, Vector3} from 'three';

export function finishCockpit(doc, chunks, attribute) {
  // Piping vertices were exported in aircraft coordinates. Cancel the seat's
  // bind transform once, keeping both strips attached to the animated parent.
  const seat = doc.nodes.find(n => n.name === 'Reclined seat back');
  if (seat) {
    const inverse = new Matrix4().compose(new Vector3(...seat.translation),
      new Quaternion(...seat.rotation), new Vector3(...seat.scale)).invert();
    for (const index of seat.children ?? []) {
      const strip = doc.nodes[index];
      if (!/^Backrest \| insert piping(?:\.001)?$/.test(strip.name)) continue;
      delete strip.translation;
      delete strip.rotation;
      delete strip.scale;
      delete strip.matrix;
      const normalMatrix = new Matrix3().getNormalMatrix(inverse);
      for (const primitive of doc.meshes[strip.mesh].primitives) {
        for (const key of ['POSITION','NORMAL']) {
          const values = attribute(primitive.attributes[key]);
          const v = new Vector3();
          for (let i = 0; i < values.length; i += 3) {
            v.fromArray(values,i);
            if (key === 'POSITION') v.applyMatrix4(inverse);
            else v.applyNormalMatrix(normalMatrix);
            v.toArray(values,i);
          }
          primitive.attributes[key] = append(values,Float32Array,'VEC3',3);
        }
      }
    }
  }
  // Omit the cosmetic backing plate behind the pedals. Keep node indices stable
  // because the animation channels refer to nodes by index.
  const backing = doc.nodes.find(n => n.name === 'Cockpit | forward carpeted bulkhead');
  if (backing) delete backing.mesh;
  const frame = doc.nodes.find(n=>n.name==='Canopy vent pane perimeter');
  const skin = doc.nodes.find(n=>n.name==='Canopy • faired acrylic');
  const paneName = 'Port vent | curved sliding acrylic';
  if (!frame || !skin || doc.nodes.some(n=>n.name===paneName)) return;
  fitPedals(doc,chunks,attribute);
  const surface = doc.meshes[skin.mesh].primitives[0];
  const xyz = attribute(surface.attributes.POSITION), ids = attribute(surface.indices);
  const tris = [];
  for(let i=0;i<ids.length;i+=3) {
    const tri = Array.from(ids.subarray(i,i+3),v=>new Vector3().fromArray(xyz,3*v));
    if(tri.every(v=>v.x<0 || v.y<.66 || v.y>.80 || v.z< -1.45 || v.z> -1.17)) continue;
    tris.push(tri);
  }
  const ray = new Ray(new Vector3(),new Vector3(-1,0,0));
  function skinPoint(y,z) {
    ray.origin.set(1,y,z);
    let x=-Infinity;
    for(const [a,b,c] of tris) {
      const hit=ray.intersectTriangle(a,b,c,false,new Vector3());
      if(hit) x=Math.max(x,hit.x);
    }
    if(!Number.isFinite(x)) throw Error('Vent extends beyond canopy surface');
    return new Vector3(x,y,z);
  }
  const positions=[], normals=[], indices=[];
  const halfLength=.114, halfHeight=.055, corner=.013, columns=36, rows=10;
  for(let col=0;col<=columns;col++) {
    const along=halfLength*(2*col/columns-1);
    const end=Math.max(0,Math.abs(along)-(halfLength-corner));
    const extent=halfHeight-corner+Math.sqrt(Math.max(0,corner*corner-end*end));
    for(let row=0;row<=rows;row++) {
      const y=.728+extent*(2*row/rows-1),z=-1.31-along;
      const normal=skinPoint(y+.0001,z).sub(skinPoint(y-.0001,z)).cross(
        skinPoint(y,z+.0001).sub(skinPoint(y,z-.0001))).normalize();
      positions.push(...skinPoint(y,z).addScaledVector(normal,.00165).toArray());
      normals.push(...normal.toArray());
      if(col && row) {
        const i=col*(rows+1)+row;
        indices.push(i-rows-2,i-1,i,i-rows-2,i,i-rows-1);
      }
    }
  }
  function append(values,Type,type,components) {
    const typed=Type.from(values),bytes=Buffer.from(typed.buffer);
    const bufferView=doc.bufferViews.push({buffer:0,byteLength:bytes.length})-1;
    chunks.push(bytes);
    const a={bufferView,type,count:values.length/components,componentType:Type===Float32Array?5126:5123};
    if(type==='VEC3' && components===3) {
      const axis=k=>values.filter((_,i)=>i%3===k);
      a.min=[0,1,2].map(k=>Math.min(...axis(k)));a.max=[0,1,2].map(k=>Math.max(...axis(k)));
    }
    return doc.accessors.push(a)-1;
  }
  fitLeftControls(doc,chunks,append);
  const material=doc.materials.push({name:'Sliding vent | clear acrylic',doubleSided:true,alphaMode:'BLEND',
    pbrMetallicRoughness:{baseColorFactor:[.70,.82,.87,.075],roughnessFactor:.12,metallicFactor:0}})-1;
  const mesh=doc.meshes.push({name:paneName,primitives:[{attributes:{
    POSITION:append(positions,Float32Array,'VEC3',3),NORMAL:append(normals,Float32Array,'VEC3',3)},
    indices:append(indices,Uint16Array,'SCALAR',1),material}]})-1;
  (frame.children??=[]).push(doc.nodes.push({name:paneName,mesh})-1);
  const cap=doc.materials.find(m=>m.name.startsWith('Remote | tactile elastomer'));
  cap.pbrMetallicRoughness.baseColorFactor=[.081,.077,.071,1];
  cap.pbrMetallicRoughness.roughnessFactor=.68;
}
