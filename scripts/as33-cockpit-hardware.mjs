// Refit the exported control hardware in its existing animated node frames.
// Profiles are axial distance/radius pairs in mm. Aircraft coordinates are metres.
import {readFileSync,writeFileSync} from 'node:fs';
import {LatheGeometry,Vector2,Vector3,Quaternion,CatmullRomCurve3} from 'three';

function profile(points, origin, direction, sides=40) {
  const geometry=new LatheGeometry(points.map(([height,radius])=>new Vector2(radius/1000,height/1000)),sides);
  geometry.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3(...direction).normalize()));
  geometry.translate(...origin);
  return geometry;
}

function refit(path) {
  const bytes=readFileSync(path),end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.subarray(20,end));
  const hardwareDone=doc.materials.some(m=>m.name==='AS33 cabin | pivot bushing');
  if(hardwareDone && (!path.includes('as33-me/') || doc.materials.some(m=>m.name==='AS33 cabin | blue brake grip')))return;
  const chunks=[bytes.subarray(end+8,end+8+doc.buffers[0].byteLength)];
  let size=chunks[0].length;
  function append(array,type,width,position=false){
    const pad=(4-size%4)%4;
    chunks.push(Buffer.alloc(pad));
    size+=pad;
    const data=Buffer.from(array.buffer,array.byteOffset,array.byteLength);
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:data.length})-1;
    chunks.push(data);size+=data.length;
    const accessor={bufferView,componentType:type,type:width===1?'SCALAR':'VEC'+width,count:array.length/width};
    if(position){
      accessor.min=[Infinity,Infinity,Infinity];accessor.max=[-Infinity,-Infinity,-Infinity];
      array.forEach((v,i)=>{const k=i%3;accessor.min[k]=Math.min(accessor.min[k],v);accessor.max[k]=Math.max(accessor.max[k],v);});
    }
    return doc.accessors.push(accessor)-1;
  }
  function material(name,color,roughness,metallic=0){
    return doc.materials.push({name:'AS33 cabin | '+name,pbrMetallicRoughness:{baseColorFactor:[...color,1],roughnessFactor:roughness,metallicFactor:metallic}})-1;
  }
  const bush=hardwareDone ? undefined : material('pivot bushing',[.065,.070,.073],.42,.68);
  const steel=hardwareDone ? undefined : material('satin screw head',[.42,.44,.45],.35,.82);
  const rubber=hardwareDone ? doc.materials.findIndex(m=>m.name==='AS33 cabin | moulded grip') : material('moulded grip',[.027,.028,.029],.61);
  const vent=hardwareDone ? undefined : material('charcoal vent liner',[.032,.035,.038],.49);
  function part(geo,mat){
    return {attributes:{POSITION:append(geo.attributes.position.array,5126,3,true),NORMAL:append(geo.attributes.normal.array,5126,3)},indices:append(geo.index.array,5123,1),material:mat};
  }
  const x=[1,0,0],y=[0,1,0],zero=[0,0,0];
  for(const node of doc.nodes){
    if(node.mesh===undefined)continue;
    const name=node.name,mesh=doc.meshes[node.mesh];
    if(path.includes('as33-me/') && name==='Port | black flap handle'){
      // A shallow palm swell, with a tapered neck enclosing the steel lever.
      mesh.primitives=[part(profile([[-2,0],[-2,5],[0,6.4],[3,7.2],[8,9.3],[15,10.8],[23,11.2],[34,11.5],[42,11.3],[47,10.4],[51,8.4],[54,5.4],[55.2,2.7],[55.5,0]],
        [.180,.550,-1.116],[-1,.05,-.12]),rubber)];
    }else if(path.includes('as33-me/') && name==='Port | blue airbrake handle'){
      const blue=material('blue brake grip',[.014,.047,.26],.52);
      mesh.primitives=[part(profile([[-3,0],[-3,4.8],[-1,6],[2,7.8],[5,9.9],[9,10.3],[20,9.3],[38,8.6],[47,9.1],[54,11],[58,11.6],[60,11.2],[62,9.2],[63.5,5.6],[64,0]],
        [.177,.510,-1.252],[-.09,-1,-.04]),blue)];
    }else if(hardwareDone)continue;
    else if(/canopy (release|latch) boss$/.test(name)){
      // Symmetric ends fit the mirrored rotations of the port/starboard parts.
      mesh.primitives=[part(profile([[-8,0],[-8,6],[-7.6,7],[-6.6,8.1],[6.6,8.1],[7.6,7],[8,6],[8,0]],zero,y),bush)];
      for(const sign of [-1,1]){
        const axis=[0,sign,0];
        mesh.primitives.push(part(profile([[7.8,5.8],[8.3,6],[8.8,5.5],[8.8,3.7]],zero,axis),steel),
          part(profile([[8.1,0],[8.1,1.8],[9.3,1.8],[9.3,3.1],[8.9,3.8],[8.6,3.8]],zero,axis,6),bush));
      }
    }else if(name==='Backrest | rubber finger sleeve'){
      const curve=new CatmullRomCurve3([[-.222,.555,-1.477],[-.220,.559,-1.470],[-.2187,.5613,-1.460],[-.2192,.5613,-1.450],[-.222,.557,-1.439]].map(v=>new Vector3(...v)));
      const stations=[[0,4.7],[.02,6.1],[.05,6.8]];
      for(let i=1;i<20;i++)stations.push([.05+.9*i/20,7+.28*Math.cos(i*Math.PI)]);
      stations.push([.95,6.8],[.98,6.1],[1,4.7]);
      const geo=profile(stations.map(([t,r])=>[t*1000,r]),zero,y,32);
      const pos=geo.attributes.position,radial=new Vector3(),turn=new Quaternion();
      for(let i=0;i<pos.count;i++){
        const t=pos.getY(i),center=curve.getPoint(t);
        turn.setFromUnitVectors(new Vector3(0,1,0),curve.getTangent(t));
        radial.set(pos.getX(i),0,pos.getZ(i)).applyQuaternion(turn).add(center);
        pos.setXYZ(i,radial.x,radial.y,radial.z);
      }
      geo.computeVertexNormals();mesh.primitives=[part(geo,rubber)];
    }else if(name==='Gear selector | black handgrip'){
      mesh.primitives=[part(profile([[-2,0],[-2,5],[0,7],[4,8.7],[12,10.1],[23,11.1],[29,10.7],[33,8.5],[35,5],[35.6,0]],[-.217,.553,-1.281],x),rubber)];
    }else if(name==='Flap selector | pivot shoulder'){
      mesh.primitives=[part(profile([[-12,0],[-12,4],[-11.7,5.8],[-11,6.7],[-8,7],[7,7],[9,6],[10,5],[10,0]],[.203,.469,-1.196],x),bush),
        part(profile([[0,0],[0,2],[.9,2],[.9,3.6],[.5,4],[0,4.2]],[.191,.469,-1.196],[-1,0,0],6),steel)];
    }else if(name==='Starboard | eyeball ventilation housing'){
      mesh.primitives=[part(profile([[0,22],[0,27],[1,27.5],[2.8,26.8],[4.8,24],[6.3,21],[6.6,19.9],[5.8,19.3],[1,19.1]],[-.220,.500,-1.166],x,64),vent)];
    }else if(name==='Stick | gathered red leather gaiter' && path.includes('as33-me/')){
      // Recut the free panels while keeping the authored UVs and both attachment rings.
      const prim=mesh.primitives[0],ac=doc.accessors[prim.attributes.POSITION],view=doc.bufferViews[ac.bufferView];
      const data=new Float32Array(ac.count*3),base=(view.byteOffset??0)+(ac.byteOffset??0);
      for(let i=0;i<ac.count;i++){
        const offset=base+i*(view.byteStride??12);
        let px=chunks[0].readFloatLE(offset),py=chunks[0].readFloatLE(offset+4),pz=chunks[0].readFloatLE(offset+8);
        const t=(py-ac.min[1])/(ac.max[1]-ac.min[1]);
        if(t>.003 && t<.997){
          const angle=Math.atan2(pz+1.235,px),weight=Math.sin(Math.PI*t);
          const fold=Math.cos(5*angle+1.2*t)+.45*Math.sin(3*angle-.8*t);
          const radius=.0385*(1-t)+.0152*t+weight*(.001+.0024*fold);
          const blend=Math.min(1,weight*4);
          px+=(radius*Math.cos(angle)-px)*blend;pz+=(-1.235+radius*Math.sin(angle)-pz)*blend;
        }
        data.set([px,py,pz],i*3);
      }
      prim.attributes.POSITION=append(data,5126,3,true);
    }
  }
  doc.buffers[0].byteLength=size;
  const json=Buffer.from(JSON.stringify(doc)),jp=(4-json.length%4)%4,bp=(4-size%4)%4;
  const header=Buffer.from(bytes.subarray(0,20)),binHeader=Buffer.from(bytes.subarray(end,end+8));
  header.writeUInt32LE(28+json.length+jp+size+bp,8);header.writeUInt32LE(json.length+jp,12);binHeader.writeUInt32LE(size+bp);
  writeFileSync(path,Buffer.concat([header,json,Buffer.alloc(jp,32),binHeader,...chunks,Buffer.alloc(bp)]));
}
for(const path of ['aircraft/as33/AS33-18m.glb','aircraft/as33-me/AS33-Me-electric.glb'])refit(path);
