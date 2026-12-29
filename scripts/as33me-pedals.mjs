import {pin,rolledPlate} from './as33-authoring-geometry.mjs';
import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
// Photo reference: Schleicher pedal close-up in Nordic Gliding's AS 33 Me flight test.
// Dimensions are fitted to the simulator cockpit, in metres.
import {readFileSync} from 'node:fs';

export function fitPedals(doc,chunks,attribute) {
  const appendView = bytes => {
    chunks.push(bytes);
    return doc.bufferViews.push({buffer:0,byteLength:bytes.length})-1;
  };
  function accessor(array,type,componentType,bounds=false) {
    const width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[type];
    const result={bufferView:appendView(Buffer.from(array.buffer,array.byteOffset,array.byteLength)),type,componentType,count:array.length/width};
    if(bounds){
      const axes=Array.from({length:width},(_,k)=>array.filter((_,i)=>i%width===k));
      result.min=axes.map(v=>Math.min(...v));result.max=axes.map(v=>Math.max(...v));
    }
    return doc.accessors.push(result)-1;
  }
  function primitive(geo,material) {
    const pos=geo.positions;
    return {attributes:{POSITION:accessor(pos,'VEC3',5126,true),NORMAL:accessor(geo.normals,'VEC3',5126),
      TEXCOORD_0:accessor(geo.uvs,'VEC2',5126)},
      indices:accessor(geo.indices,'SCALAR',5123),material};
  }
  const image=doc.images.push({name:'Pedal | red and black twill',mimeType:'image/png',
    bufferView:appendView(readFileSync(new URL('./as33me-pedal-twill.png',import.meta.url)))})-1;
  const texture=doc.textures.push({source:image})-1;
  const laminate=doc.materials.push({name:'Pedal | woven laminate',pbrMetallicRoughness:{
    baseColorTexture:{index:texture},metallicFactor:0,roughnessFactor:.38}})-1;
  const metal=doc.materials.findIndex(m=>m.name==='Linkages | satin nickel');
  const clip=doc.animations.find(a=>a.name==='Rudder');
  for(const side of [-1,1]){
    const id=doc.nodes.findIndex(n=>n.name==='Rudder pedal carriage '+side);
    const carriage=doc.nodes[id];
    const arm=carriage.children.find(i=>doc.nodes[i].name.includes('bent arm'));
    const plate=carriage.children.find(i=>doc.nodes[i].name.includes('tread plate'));
    for(const i of carriage.children) if(doc.nodes[i].name.includes('traction rib')) delete doc.nodes[i].mesh;
    carriage.children=[arm,plate];
    const oldPivot=new Vector3(side*.095,.354,-.994);
    carriage.translation=[side*.080,.354,-.744];
    doc.nodes[arm].translation=oldPivot.clone().negate().asArray();
    const path=[[-.026,0]];
    function bend(cx,cy,x,y){
      const [sx,sy]=path.at(-1);
      for(let i=1;i<=3;i++){
        const t=i/3,u=1-t;
        path.push([u*u*sx+2*u*t*cx+t*t*x,u*u*sy+2*u*t*cy+t*t*y]);
      }
    }
    bend(-.032,0,-.031,.011);
    path.push([-.039,.107]);bend(-.042,.119,-.033,.122);
    path.push([.035,.145]);bend(.046,.149,.045,.133);
    path.push([.042,.113]);bend(.032,.103,.031,.093);
    path.push([.029,.014]);bend(.032,0,.024,0);
    const pad=rolledPlate(path,.004,.0012);
    if(side<0)pad.transform(Matrix.RotationY(Math.PI));
    pad.transform(Matrix.RotationX(.22));pad.transform(Matrix.Translation(0,.023,-.026));
    // Both the plate and its lower linkage rotate about the cross pin.
    doc.meshes[doc.nodes[plate].mesh].primitives=[primitive(pad,laminate)];
    const crossPin=pin(.005,.005,.030,12);crossPin.transform(Matrix.RotationZ(Math.PI/2));
    const pinMesh=doc.meshes.push({name:'Pedal cross pin',primitives:[primitive(crossPin,metal)]})-1;
    const pinNode=doc.nodes.push({name:'Pedal | lower cross pin '+side,mesh:pinMesh,translation:carriage.translation.slice()})-1;
    const parent=doc.nodes.find(n=>n.children?.includes(id));
    (parent?parent.children:doc.scenes[doc.scene].nodes).push(pinNode);
    const channel=clip.channels.find(c=>c.target.node===id && c.target.path==='translation');
    const sampler={...clip.samplers[channel.sampler]};
    const translations=attribute(sampler.output),rot=[];
    for(let i=2;i<translations.length;i+=3){
      const angle=Math.asin(translations[i]/.12);
      rot.push(Math.sin(angle/2),0,0,Math.cos(angle/2));
    }
    sampler.output=accessor(Float32Array.from(rot),'VEC4',5126);
    channel.sampler=clip.samplers.push(sampler)-1;channel.target.path='rotation';
  }
}
