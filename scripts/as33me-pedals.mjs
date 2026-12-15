// Photo reference: Schleicher pedal close-up in Nordic Gliding's AS 33 Me flight test.
// Dimensions are fitted to the simulator cockpit, in metres.
import {readFileSync} from 'node:fs';
import {Shape, ExtrudeGeometry, CylinderGeometry, Vector3} from 'three';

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
    const pos=geo.attributes.position;
    return {attributes:{POSITION:accessor(pos.array,'VEC3',5126,true),NORMAL:accessor(geo.attributes.normal.array,'VEC3',5126),
      TEXCOORD_0:accessor(geo.attributes.uv.array,'VEC2',5126)},
      indices:accessor(geo.index?Uint16Array.from(geo.index.array):Uint16Array.from({length:pos.count},(_,i)=>i),'SCALAR',5123),material};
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
    doc.nodes[arm].translation=oldPivot.clone().negate().toArray();
    const shape=new Shape();
    shape.moveTo(-.026,0);
    shape.quadraticCurveTo(-.032,0,-.031,.011);
    shape.lineTo(-.039,.107);shape.quadraticCurveTo(-.042,.119,-.033,.122);
    shape.lineTo(.035,.145);shape.quadraticCurveTo(.046,.149,.045,.133);
    shape.lineTo(.042,.113);shape.quadraticCurveTo(.032,.103,.031,.093);
    shape.lineTo(.029,.014);shape.quadraticCurveTo(.032,0,.024,0);shape.closePath();
    const pad=new ExtrudeGeometry(shape,{depth:.004,bevelEnabled:true,bevelThickness:.0012,bevelSize:.0012,bevelSegments:2,curveSegments:3});
    const pos=pad.attributes.position,uv=pad.attributes.uv;
    for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/.025,pos.getY(i)/.025);
    if(side<0)pad.rotateY(Math.PI);
    pad.rotateX(.22);pad.translate(0,.023,-.026);
    // Both the plate and its lower linkage rotate about the cross pin.
    doc.meshes[doc.nodes[plate].mesh].primitives=[primitive(pad,laminate)];
    const pin=new CylinderGeometry(.005,.005,.030,12);pin.rotateZ(Math.PI/2);
    const pinMesh=doc.meshes.push({name:'Pedal cross pin',primitives:[primitive(pin,metal)]})-1;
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
