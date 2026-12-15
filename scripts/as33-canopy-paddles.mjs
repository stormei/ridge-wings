// Rebuild the two canopy catches on each sill, keeping each original animated
// pivot and printed legend. Coordinates are measured from the glTF legend plane.
import {readFileSync, writeFileSync, renameSync} from 'node:fs';
import {BufferGeometry, Float32BufferAttribute, CatmullRomCurve3, TubeGeometry, Vector3, Vector2, Ray, LatheGeometry, BoxGeometry, CylinderGeometry, ExtrudeGeometry, Shape, Quaternion} from 'three';

import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

function remodel(file) {
  const bytes=readFileSync(file), end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.subarray(20,end));
  const nodes=new Map(doc.nodes.map(node=>[node.name,node]));
  const hasCarrier=nodes.has('Port canopy catch carrier');
  const lever=nodes.get('Port | flap lever bent arm');
  const needsSelector=file.includes('/as33-me/') && !lever.extras?.photoSelector;
  const brake=nodes.get('Port | blue airbrake handle');
  const needsBrake=file.includes('/as33-me/') && !brake.extras?.photoHeight;
  const linkage=nodes.get('Port | airbrake linkage');
  const needsBrakeMount=file.includes('/as33-me/') && !linkage.extras?.recessedMount;
  const tow=nodes.get('Port | yellow tow release');
  const needsTow=nodes.has('Port tow cable mount') && !tow.extras?.fittedTowGrip;
  const flapTrack=nodes.get('Port flap track mount');
  const needsFlapClearance=file.includes('/as33-me/') && flapTrack && flapTrack.translation[2]!==-.065;
  const needsFlapDetail=needsFlapClearance || (flapTrack && !flapTrack.extras?.printedFlapGuide);
  const needsTowExit=nodes.has('Port tow cable mount') && !nodes.get('Tow release | liner fairlead')?.extras?.wedgeExit;
  const fittedCatches=nodes.get('Port canopy catch carrier')?.extras?.sillMounted;
  if(fittedCatches && !needsTowExit && !needsFlapDetail && !needsFlapClearance && !needsSelector && !needsBrake && !needsBrakeMount && !needsTow)return;
  const chunks=[bytes.subarray(end+8,end+8+doc.buffers[0].byteLength)];
  let length=chunks[0].length;
  function add(values,width){
    const array=width===1?Uint16Array.from(values):Float32Array.from(values);
    const pad=(4-length%4)%4;
    chunks.push(Buffer.alloc(pad),Buffer.from(array.buffer));length+=pad;
    const view=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:array.byteLength})-1;
    length+=array.byteLength;
    const accessor={bufferView:view,componentType:width===1?5123:5126,count:array.length/width,type:width===1?'SCALAR':width===2?'VEC2':'VEC3'};
    if(width===3){
      const columns=[[],[],[]];array.forEach((v,i)=>columns[i%3].push(v));
      accessor.min=columns.map(c=>Math.min(...c));accessor.max=columns.map(c=>Math.max(...c));
    }
    return doc.accessors.push(accessor)-1;
  }
  function vecs(index){
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView];
    return Array.from({length:a.count},(_,i)=>{
      const o=end+8+(v.byteOffset??0)+(a.byteOffset??0)+i*(v.byteStride??12);
      return new Vector3(bytes.readFloatLE(o),bytes.readFloatLE(o+4),bytes.readFloatLE(o+8));
    });
  }
  function portFasciaSurface(){
    const surfaces=doc.meshes[nodes.get('Port | fitted console liner').mesh].primitives.slice(0,3);
    const triangles=surfaces.flatMap(surface=>{
      const vertices=vecs(surface.attributes.POSITION);
      const ia=doc.accessors[surface.indices],iv=doc.bufferViews[ia.bufferView];
      const off=end+8+(iv.byteOffset??0)+(ia.byteOffset??0);
      return Array.from({length:ia.count},(_,i)=>vertices[bytes.readUInt16LE(off+2*i)]);
    });
    return function(y,z){
      const ray=new Ray(new Vector3(0,y,z),new Vector3(1,0,0));
      const pt=new Vector3();let x=Infinity;
      for(let i=0;i<triangles.length;i+=3){
        if(ray.intersectTriangle(triangles[i],triangles[i+1],triangles[i+2],false,pt))x=Math.min(x,pt.x);
      }
      if(!Number.isFinite(x))throw Error('Control fitting falls outside fascia');
      return x;
    };
  }
  function install(node,geo,mat){
    doc.meshes[node.mesh].primitives=[{attributes:{POSITION:add(geo.attributes.position.array,3),NORMAL:add(geo.attributes.normal.array,3)},indices:add(geo.index.array,1),material:mat}];
  }
  function finish(name,color,roughness,metallic=0){
    return doc.materials.push({name,pbrMetallicRoughness:{baseColorFactor:[...color,1],roughnessFactor:roughness,metallicFactor:metallic}})-1;
  }
  function printedMaterial(name,path){
    const png=readFileSync(new URL(path,import.meta.url));
    const pad=(4-length%4)%4;
    chunks.push(Buffer.alloc(pad),png);length+=pad;
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:png.length})-1;
    length+=png.length;
    const source=doc.images.push({name:name+' print',mimeType:'image/png',bufferView})-1;
    const index=doc.textures.push({source})-1;
    return doc.materials.push({name,pbrMetallicRoughness:{
      baseColorTexture:{index},metallicFactor:0,roughnessFactor:.43}})-1;
  }
  if(!nodes.get('Canopy catch | paddle').extras?.referenceFace){
  const faces=['opening','jettison'].map(n=>printedMaterial(n+' canopy face','../aircraft/as33/authoring/'+n+'-paddle.png'));
  const black=finish('Canopy latch | charcoal moulded grip',[.026,.03,.032],.52);
  const alloy=finish('Canopy catch | satin metal linkage',[.36,.38,.39],.34,.8);
  const sleeve=finish('Canopy catch | graphite socket',[.058,.063,.066],.46,.18);
  for(const suffix of ['', '.001', '.002', '.003']){
    const node=key=>nodes.get('Canopy catch | '+key+suffix);
    const body=node('paddle'),arm=node('bent return'),socket=node('shouldered ferrule');
    const legend=doc.meshes[node('coloured pictogram').mesh].primitives[0];
    const corners=vecs(legend.attributes.POSITION),normal=vecs(legend.attributes.NORMAL)[0].normalize();
    const up=new Vector3(0,-normal.z,normal.y),right=new Vector3(-1,0,0);
    const origin=corners.reduce((s,v)=>s.add(v),new Vector3()).divideScalar(corners.length);
    const point=(x,y,z)=>origin.clone().addScaledVector(right,x/1000).addScaledVector(up,y/1000).addScaledVector(normal,z/1000);
    // The plane of the original pictogram remains a fraction above the face.
    // A rolled thumb edge and a thicker lower grip flow into the socket.
    const vertices=[],indices=[];
    // Each transverse section has rounded shoulders and a flat print bed.
    // The thumb lip projects towards the pilot above the coloured insert.
    const sections=[[-21,9.1,-4.2,-1],[-20,10.3,-5.3,-.45],[-18,10.6,-5.7,-.3],
      [3,10.5,-5.8,-.3],[5,10.5,-6,-.3],[7,10.6,-7.5,1.1],
      [13,10.5,-8.2,4.1],[17,10,-8.1,5.4],[19,9.3,-7.5,5.1],[20,8.8,-6.6,4.3]];
    for(const [y,w,back,front] of sections){
      const outline=[[-w+1,front],[w-1,front],[w,front-.8],[w,back+1],
        [w-1,back],[-w+1,back],[-w,back+1],[-w,front-.8]];
      for(const [x,z] of outline)vertices.push(...point(x,y,z).toArray());
    }
    for(let i=1;i<sections.length;i++)for(let j=0;j<8;j++){
      const a=(i-1)*8+j,b=(i-1)*8+(j+1)%8;
      indices.push(a,b,a+8,b,b+8,a+8);
    }
    for(let j=1;j<7;j++){
      const last=(sections.length-1)*8;
      indices.push(0,j+1,j,last,last+j,last+j+1);
    }
    const geo=new BufferGeometry();geo.setAttribute('position',new Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();
    install(body,geo,black);
    const emergency=['.001','.003'].includes(suffix);
    const faceCorners=[[-9.5,-19.5],[9.5,-19.5],[9.5,5],[-9.5,5]];
    legend.attributes={POSITION:add(faceCorners.flatMap(([x,y])=>point(x,y,-.12).toArray()),3),
      NORMAL:add(faceCorners.flatMap(()=>normal.toArray()),3),TEXCOORD_0:add([0,1,1,1,1,0,0,0],2)};
    legend.indices=add([0,1,2,0,2,3],1);
    legend.material=faces[Number(emergency)];
    const pivot=new Vector3(...arm.translation).negate();
    const heel=point(0,-19,-3.2), approach=point(0,-24,-3.2);
    const bend=point(0,-28,4);
    const shank=new CatmullRomCurve3([pivot,pivot.clone().lerp(bend,.64),bend,approach,heel]);
    install(arm,new TubeGeometry(shank,28,.00315,16,false),alloy);
    const collar=new CatmullRomCurve3([point(0,-23.7,-3.2),point(0,-21.7,-3.2),heel]);
    install(socket,new TubeGeometry(collar,4,.0043,24,false),sleeve);
    body.extras={...body.extras,mouldedPaddle:true,referenceFace:true};
  }
  if(!file.includes('/as33-me/')){
    const panel=nodes.get('Instrument faces • photo layout');
    const nodeIndex=n=>doc.nodes.indexOf(n);
    const lower=[0,-.051,-.0065],outboard=[-.056,0,0];
    const upperDisplay=finish('Upper instrument | inactive LCD',[.027,.035,.039],.25);
    // The upper readout and lower COM share a footprint. Keep each optic with its case.
    for(const n of [...nodes.values()]){
      if(/^(VHF |Radio key legend)/.test(n.name)){
        const upper={...n,name:'Upper readout | '+n.name,children:undefined};
        if(n.name==='VHF radio readout'){
          const mesh=doc.meshes[n.mesh];
          upper.mesh=doc.meshes.push({...mesh,primitives:mesh.primitives.map(p=>({...p,material:upperDisplay}))})-1;
        }
        panel.children.push(doc.nodes.push(upper)-1);
        n.translation=lower;
      }
      if(/^(Magnetic compass|Compass face|Compass screw|Compass \|)/.test(n.name))n.translation=outboard;
    }
    // Give the isolation control its own side plate, with all of its markings attached.
    const safety=[...nodes.values()].filter(n=>/^(HV isolation|Release direction)/.test(n.name)||
      ['D-KLME panel placard.001','D-KLME panel placard.002'].includes(n.name));
    const angle=-1.20,rotation=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),angle);
    const center=new Vector3(-.149,.623,-.988);
    const sideOrigin=new Vector3(-.219,.457,-1.071);
    const offset=sideOrigin.clone().sub(center.clone().applyQuaternion(rotation));
    const plate=new BoxGeometry(.051,.087,.004);
    plate.translate(center.x,center.y,center.z+.002);
    const plateNode={name:'Isolation control mounting plate',mesh:doc.meshes.push({primitives:[]})-1};
    install(plateNode,plate,black);
    const children=[doc.nodes.push(plateNode)-1,...safety.map(nodeIndex)];
    panel.children=panel.children.filter(id=>!children.includes(id));
    doc.scenes[doc.scene??0].nodes.push(doc.nodes.push({name:'Starboard electrical isolation assembly',
      translation:offset.toArray(),rotation:rotation.toArray(),children})-1);
  }
  // Twin formed straps attach to the flap pivot and enter the moulded grip.
  const lever=nodes.get('Port | flap lever bent arm');
  const leverMesh=doc.meshes[lever.mesh];leverMesh.primitives=[];
  for(const separation of [-.005,.005]){
    const profile=[[.203,.469,-1.196],[.199,.479,-1.177],[.189,.504,-1.146],
      [.181,.525,-1.119],[.178,.549,-1.116]];
    const verts=[],idx=[];
    for(const [x,y,z] of profile){
      for(const [dx,dz] of [[-.0013,-.0038],[.0013,-.0038],[.0013,.0038],[-.0013,.0038]]){
        verts.push(x+separation+dx,y,z+dz);
      }
    }
    for(let i=1;i<profile.length;i++)for(let j=0;j<4;j++){
      const a=(i-1)*4+j,b=(i-1)*4+(j+1)%4;idx.push(a,a+4,b,b,a+4,b+4);
    }
    const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();
    leverMesh.primitives.push({attributes:{POSITION:add(verts,3),NORMAL:add(g.attributes.normal.array,3)},indices:add(idx,1),material:alloy});
  }
  }
  if(!hasCarrier){
  const carrierMat=finish('Canopy sill | anodised carrier',[.038,.041,.043],.46,.35);
  const hinge=nodes.get('Forward canopy hinge');
  function mounted(name,geometry,material,parent){
    const n={name,mesh:doc.meshes.push({primitives:[]})-1};
    if(!geometry.index)geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));
    install(n,geometry,material);
    parent.children.push(doc.nodes.push(n)-1);
  }
  for(const sign of [1,-1]){
    // Bridge from behind the paired heels into the canopy side rail.
    const start=new Vector3(sign*.208,.596,-1.111);
    const endPoint=new Vector3(sign*.297,.574,-1.193);
    const delta=endPoint.clone().sub(start);
    const carrier=new RoundedBoxGeometry(delta.length(),.020,.014,2,.0021);
    carrier.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(1,0,0),delta.normalize()));
    carrier.translate(...start.lerp(endPoint,.5).sub(new Vector3(...hinge.translation)).toArray());
    mounted((sign===1?'Port':'Starboard')+' canopy catch carrier',carrier,carrierMat,hinge);
  }
  const panelFace=nodes.get('Instrument faces • photo layout');
  const mirrorFinish=finish('Panel mirror | polished silver',[.87,.89,.91],.065,.98);
  const mirror=new RoundedBoxGeometry(.027,.038,.003,2,.0013);
  mirror.rotateY(.22);mirror.translate(-.191,.652,-.981);
  mounted('Starboard panel mirror',mirror,mirrorFinish,panelFace);
  const mount=new BoxGeometry(.015,.009,.004);mount.translate(-.178,.638,-.978);
  mounted('Starboard mirror bracket',mount,carrierMat,panelFace);
  for(const n of nodes.values()){
    if(n.name==='Port | yellow tow release'||n.name.startsWith('Tow release |')){
      const shift=new Vector3(...(n.translation??[0,0,0]));
      n.translation=shift.add(new Vector3(-.024,-.031,0)).toArray();
    }
  }
  }
  if(needsSelector){
    // Nordic Gliding IMG_0252: the visible selector is a short black tab with
    // a white index beside the scale. Use the existing rail and neutral mark.
    const grip=nodes.get('Port | black flap handle');
    const neutral=nodes.get('Flap scale | N').translation;
    const black=doc.meshes[grip.mesh].primitives[0].material;
    const white=finish('Flap selector | white index',[.87,.87,.84],.52);
    const parts=[];
    function tab(points,x,thickness,material){
      const shape=new Shape();
      points.forEach(([z,y],i)=>shape[i?'lineTo':'moveTo'](neutral[2]-z,y));
      shape.closePath();
      const geo=new ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:true,
        bevelThickness:.0004,bevelSize:.0004,bevelSegments:2});
      geo.rotateY(Math.PI/2);
      geo.translate(x,0,neutral[2]);
      parts.push({attributes:{POSITION:add(geo.attributes.position.array,3),
        NORMAL:add(geo.attributes.normal.array,3)},material});
    }
    const z=neutral[2];
    tab([[z-.008,.524],[z+.006,.524],[z+.005,.542],[z+.002,.548],[z-.003,.548]],
      .193,.005,black);
    tab([[z-.003,.548],[z+.002,.548],[z+.001,.553],[z-.001,.555]],
      .193,.005,white);
    const neck=new RoundedBoxGeometry(.020,.009,.011,2,.002);
    neck.translate(.187,.535,-1.117);
    parts.push({attributes:{POSITION:add(neck.attributes.position.array,3),
      NORMAL:add(neck.attributes.normal.array,3)},material:black});
    doc.meshes[lever.mesh].primitives=parts;
    grip.translation[1]-=.015;
    delete nodes.get('Flap selector | pivot shoulder').mesh;
    lever.extras={...lever.extras,photoSelector:true};
  }
  if(needsBrake){
    // Undo the earlier downward offset: IMG_0252 shows the blue grip hanging
    // immediately below the flap grip. Move its rail and linkage with it.
    for(const name of ['Port | blue airbrake handle','Port | airbrake linkage','Airbrake | recessed slide channel']){
      nodes.get(name).translation[1]+=.043;
    }
    brake.extras={...brake.extras,photoHeight:true};
  }
  if(needsBrakeMount){
    // Join the back of the existing grip to its sliding channel. The Me
    // photographs do not resolve the concealed mechanism above the grip.
    const mount=new BoxGeometry(.038,.006,.008);
    mount.translate(.192,.459,-1.254);
    const graphite=finish('Airbrake carriage | matte graphite',[.023,.025,.027],.72);
    install(linkage,mount,graphite);
    linkage.extras={...linkage.extras,recessedMount:true};
  }
  if(needsTow){
    // IMG_0252 shows a flared crossbar, centre band and an oblique stem
    // emerging from the wall forward of the other controls.
    const grip=new Vector3(.217,.503,-1.082);
    const guide=new Vector3(.252,.525,-1.042);
    const axis=guide.clone().sub(grip).normalize();
    const cross=new Vector3(1,.43,0);
    cross.z=-(cross.x*axis.x+cross.y*axis.y)/axis.z;
    const rotation=new Quaternion().setFromUnitVectors(new Vector3(1,.43,.25).normalize(),cross.normalize());
    const parent=new Vector3(...nodes.get('Port tow cable mount').translation);
    tow.rotation=rotation.toArray();
    tow.translation=grip.clone().sub(parent).sub(new Vector3(.191,.503,-1.149).applyQuaternion(rotation)).toArray();
    const wire=nodes.get('Tow release | sliding wire');
    const metal=doc.meshes[wire.mesh].primitives[0].material;
    const fairlead=nodes.get('Tow release | liner fairlead');
    const stemLength=guide.distanceTo(grip);
    const orientation=new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis);
    // Anchor the cable at the fixed guide. Scale its exposed length about
    // that end as the crossbar is pulled along the same axis.
    const stem=new CylinderGeometry(.0017,.0017,stemLength,16);
    stem.translate(0,-stemLength/2,0);
    install(wire,stem,metal);
    const pull=nodes.get('Tow release pull'),wi=doc.nodes.indexOf(wire);
    pull.children=pull.children.filter(id=>id!==wi);
    nodes.get('Port tow cable mount').children.push(wi);
    wire.translation=guide.clone().sub(parent).toArray();
    wire.rotation=orientation.toArray();
    const socket=new CylinderGeometry(.0045,.0035,.007,24);
    install(fairlead,socket,metal);
    fairlead.rotation=orientation.toArray();
    fairlead.translation=guide.toArray();
    delete nodes.get('Tow release | cable eye').mesh;
    const clip=doc.animations.find(a=>a.name==='TowRelease');
    const motion=clip.samplers[0],travel=vecs(motion.output).map(v=>v.length());
    motion.output=add(travel.flatMap(t=>axis.clone().multiplyScalar(-t).toArray()),3);
    const sampler=clip.samplers.push({...motion,output:add(travel.flatMap(t=>[1,1+t/stemLength,1]),3)})-1;
    clip.channels.push({sampler,target:{node:wi,path:'scale'}});
    tow.extras={...tow.extras,fittedTowGrip:true};
  }
  if(needsFlapClearance){
    // Shift the common mount to keep the pointer, detent markings and rails
    // aligned at every flap setting while clearing the tow release.
    flapTrack.translation[2]=-.065;
    if(flapTrack.extras)delete flapTrack.extras.towReleaseClearance;
  }
  if(needsFlapDetail){
    const grip=nodes.get('Port | black flap handle');
    const rubber=doc.meshes[grip.mesh].primitives[0].material;
    // The Me photograph shows a flattened palm grip with a slight waist.
    const profile=[[0,0],[0,5],[3,7],[7,10],[13,12],[19,12.4],[26,11.1],
      [31,10.9],[36,11.7],[42,12.5],[47,12.4],[51,10.7],[54,7],[55,3.5],[55.3,0]];
    const palm=new LatheGeometry(profile.map(([s,r])=>new Vector2(r/1000,s/1000)),40);
    // After rotation, local Z spans the broader fore-and-aft palm surface.
    palm.scale(.84,1,1.16);
    palm.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3(-1,.05,-.12).normalize()));
    palm.translate(.180,.550,-1.116);
    install(grip,palm,rubber);

    // Build a printed film directly on the sloping fascia. Trace its exported
    // surface so the thin artwork follows the changing section at both ends.
    const wall=portFasciaSurface();
    const [mx,,mz]=flapTrack.translation;
    const surface=(y,z)=>wall(y,z+mz)-mx-.00035;
    const plate=nodes.get('Flap selector | detent scale backing');
    const print=printedMaterial('Me flap selector markings','../aircraft/as33-me/authoring/flap-placards.png');
    doc.materials[print].alphaMode='MASK';
    const pos=[],uv=[],indices=[];
    for(let i=0;i<=32;i++){
      const u=i/32,z=-1.176+.128*u;
      for(const [j,y] of [.5335,.543,.548,.553,.5545].entries()){
        pos.push(surface(y,z),y,z);uv.push(u,(.5545-y)/.021);
        const k=i*5+j;
        if(i&&j)indices.push(k-6,k-1,k,k-6,k,k-5);
      }
    }
    const film=new BufferGeometry();
    film.setAttribute('position',new Float32BufferAttribute(pos,3));film.setIndex(indices);film.computeVertexNormals();
    delete plate.translation;
    install(plate,film,print);
    doc.meshes[plate.mesh].primitives[0].attributes.TEXCOORD_0=add(uv,2);

    // Trace the relative spacing of the photographed marks. Keep the existing
    // endpoint travel and independent wing-camber animation.
    const clip=doc.animations.find(a=>a.name==='FlapDetents');
    const channel=clip.channels.find(c=>doc.nodes[c.target.node].name==='Flap selector carriage');
    const markings=[['1',1235],['2',1200],['3',1141],['4',1085],['N',964],['5',793],['6',675],['L',45]];
    clip.samplers[channel.sampler].output=add(markings.flatMap(([label,pixel])=>{
      delete nodes.get('Flap scale | '+label).mesh;
      return [0,0,-1.176+pixel*.0001-(-1.1205)];
    }),3);
    const guide=nodes.get('Flap | recessed slide channel');
    const slot=new BoxGeometry(.004,.007,.161);
    slot.translate(.196,.526,-1.112);
    const dark=finish('Me selector channel | black inset',[.012,.014,.016],.56);
    install(guide,slot,dark);
    for(const id of guide.children){
      const lip=doc.nodes[id];
      if(lip.name.endsWith('.001')){delete lip.mesh;continue;}
      const edge=new BoxGeometry(.002,.0012,.159);
      edge.translate(.194,.523,-1.112);
      install(lip,edge,finish('Me selector guide edge',[.10,.11,.12],.46,.4));
    }
    flapTrack.extras={...flapTrack.extras,printedFlapGuide:true};
  }
  if(needsTowExit){
    const liner=nodes.get('Port | fitted console liner');
    const fairlead=nodes.get('Tow release | liner fairlead');
    const wire=nodes.get('Tow release | sliding wire');
    const anchor=new Vector3(...wire.translation).add(new Vector3(...nodes.get('Port tow cable mount').translation));
    const axis=new Vector3(0,1,0).applyQuaternion(new Quaternion(...wire.rotation));
    const wall=portFasciaSurface();
    const pos=[],indices=[],sides=32;
    // Start inside the bore, turn over its lip, then broaden the moulding
    // forward until its entire section disappears into the original liner.
    function ring(center,normal,width,height,power=1){
      const u=new Vector3(normal.z,0,-normal.x).normalize();
      const v=normal.clone().cross(u);
      const base=pos.length/3;
      for(let i=0;i<sides;i++){
        const angle=2*Math.PI*i/sides;
        const corner=t=>Math.sign(t)*Math.abs(t)**power;
        pos.push(...center.clone().addScaledVector(u,width*corner(Math.cos(angle)))
          .addScaledVector(v,height*corner(Math.sin(angle))).toArray());
        if(base){
          const j=(i+1)%sides;
          indices.push(base-sides+i,base-sides+j,base+i,base-sides+j,base+j,base+i);
        }
      }
    }
    for(const [distance,radius] of [[-.001,.0022],[-.006,.0022],[-.0065,.0027]]){
      ring(anchor.clone().addScaledVector(axis,distance),axis,radius,radius);
    }
    const boreIndexCount=indices.length;
    ring(anchor.clone().addScaledVector(axis,-.0064),axis,.0073,.0054,.43);
    ring(anchor.clone().addScaledVector(axis,-.0054),axis,.0084,.0062,.43);
    for(const [advance,indent,width,height,tilt] of [
      [.001,.003,.0088,.0063,.35],[.006,.003,.009,.0062,.7],[.014,.002,.009,.006,1],
      [.026,.001,.009,.006,1],[.040,0,.007,.0048,1],[.053,-.001,.005,.0035,1],
      [.064,-.002,.003,.002,1],[.069,-.003,.001,.001,1]]){
      const z=anchor.z+advance,y=anchor.y+.002*tilt;
      const center=new Vector3(wall(y,z)-indent,y,z);
      ring(center,axis.clone().lerp(new Vector3(0,0,1),tilt).normalize(),width,height,.43);
    }
    const geo=new BufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(pos,3));geo.setIndex(indices);geo.computeVertexNormals();
    delete fairlead.translation;delete fairlead.rotation;
    const shell=doc.meshes[liner.mesh].primitives[0].material;
    install(fairlead,geo,shell);
    const housing=doc.meshes[fairlead.mesh].primitives[0];
    const bore={...housing,indices:add(indices.slice(0,boreIndexCount),1),
      material:finish('Me release exit | dark bore',[.022,.026,.029],.65)};
    housing.indices=add(indices.slice(boreIndexCount),1);
    doc.meshes[fairlead.mesh].primitives.push(bore);

    const existing=nodes.get('Tow release | hook pictogram');
    const artwork=existing ? doc.meshes[existing.mesh].primitives[0].material : printedMaterial('Me tow release | glider and rope','../aircraft/as33-me/authoring/tow-release-placard.png');
    doc.materials[artwork].alphaMode='MASK';
    const xyz=[],uv=[],tri=[];
    for(let i=0;i<=12;i++){
      const z=anchor.z-.037+i*.034/12;
      for(const [j,y] of [.5345,.539,.5435].entries()){
        xyz.push(wall(y,z)-.00024,y,z);uv.push(i/12,1-j/2);
        const k=i*3+j;
        if(i&&j)tri.push(k-4,k-1,k,k-4,k,k-3);
      }
    }
    const film=new BufferGeometry();
    film.setAttribute('position',new Float32BufferAttribute(xyz,3));film.setIndex(tri);film.computeVertexNormals();
    const label=existing??{name:'Tow release | hook pictogram',mesh:doc.meshes.push({primitives:[]})-1};
    install(label,film,artwork);
    doc.meshes[label.mesh].primitives[0].attributes.TEXCOORD_0=add(uv,2);
    if(!existing)liner.children.push(doc.nodes.push(label)-1);
    fairlead.extras={...fairlead.extras,wedgeExit:true};
  }
  if(!fittedCatches){
    const hinge=nodes.get('Forward canopy hinge');
    const hingeOrigin=new Vector3(...hinge.translation);
    for(const [side,sign] of [['Port',1],['Starboard',-1]]){
      const carrier=doc.nodes.find(n=>n.name===side+' canopy catch carrier');
      const material=doc.meshes[carrier.mesh].primitives[0].material;
      const base=new RoundedBoxGeometry(.056,.012,.019,3,.0022);
      base.translate(sign*.279,.553,-1.119);
      base.translate(-hingeOrigin.x,-hingeOrigin.y,-hingeOrigin.z);
      base.setIndex(Array.from({length:base.attributes.position.count},(_,i)=>i));
      install(carrier,base,material);
      carrier.extras={...carrier.extras,sillMounted:true};
      for(const [kind,x] of [['white canopy latch',.287],['red canopy release',.265]]){
        const pivot=nodes.get(side+' '+kind+' pivot');
        const boss=nodes.get(side+' '+kind+' boss');
        const paddle=doc.nodes[pivot.children.find(i=>doc.nodes[i].name.includes('| paddle'))];
        const bounds=doc.accessors[doc.meshes[paddle.mesh].primitives[0].attributes.POSITION];
        const heel=new Vector3((bounds.min[0]+bounds.max[0])/2,bounds.min[1],-1.119);
        const axis=new Vector3(sign*x,.556,-1.119);
        pivot.translation=axis.clone().sub(hingeOrigin).toArray();
        for(const i of pivot.children){
          const child=doc.nodes[i];
          if(child.name.includes('bent return'))continue;
          child.translation=heel.clone().negate().toArray();
        }
        // Only the two moulded tabs and their common sill housing are visible in the cockpit photo.
        pivot.children=pivot.children.filter(i=>!doc.nodes[i].name.includes('bent return'));
        hinge.children=hinge.children.filter(i=>doc.nodes[i]!==boss);
      }
    }
  }
  doc.buffers[0].byteLength=length;
  const json=Buffer.from(JSON.stringify(doc)),jp=(4-json.length%4)%4,bp=(4-length%4)%4;
  const h=Buffer.from(bytes.subarray(0,20)),bh=Buffer.from(bytes.subarray(end,end+8));
  h.writeUInt32LE(28+json.length+jp+length+bp,8);h.writeUInt32LE(json.length+jp,12);bh.writeUInt32LE(length+bp);
  writeFileSync(file+'.tmp',Buffer.concat([h,json,Buffer.alloc(jp,32),bh,...chunks,Buffer.alloc(bp)]));renameSync(file+'.tmp',file);
}
for(const file of ['aircraft/as33/AS33-18m.glb','aircraft/as33-me/AS33-Me-electric.glb'])remodel(file);
