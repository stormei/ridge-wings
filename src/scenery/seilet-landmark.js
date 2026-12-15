import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {landmarkMaterial,metricTextureUV} from './landmark-materials.js';

// Original reference-based geometry, in metres. +X points toward the fjord.
// Seilet and Bjørnsonhuset share the mapped building outline.
export function buildSeilet(){
 const root=new THREE.Group();root.name='Scandic Seilet / Bjørnsonhuset';
 const glass=new THREE.MeshPhysicalMaterial({color:0x354852,roughness:.14,metalness:0,ior:1.5,clearcoat:1,clearcoatRoughness:.09,envMapIntensity:1.35});
 // Opaque backed curtain wall: no fictitious transparent view through rooms.
 const glassShade=glass.clone();glassShade.color.setHex(0x30434d);glassShade.roughness=.19;
 const materials=[glass,landmarkMaterial(0xb3b0a5),landmarkMaterial(0x454c50,'metal'),new THREE.MeshStandardMaterial({color:0x919c9e,roughness:.42,metalness:.65}),new THREE.MeshStandardMaterial({color:0x263239,roughness:.35}),landmarkMaterial(0x72736e),glassShade];
 const batches=materials.map(()=>[]);
 const add=(g,m)=>batches[m].push(g);
 const box=(w,h,d,x,y,z,m)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);add(g,m);};
 const beam=(a,b,r,m)=>{const d=b.clone().sub(a),g=new THREE.CylinderGeometry(r,r,d.length(),6);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));g.translate(...a.clone().add(b).multiplyScalar(.5).toArray());add(g,m);};
 const quad=(a,b,c,d,m)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));g.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));g.computeVertexNormals();add(g,m);};
 const top=x=>x<=27?12+(x+8)*41/35:53-(x-27)*.45;
 const width=x=>24-(x+8)*17/45;
 // Glass panels are coplanar and separated by real metal mullions, not dark
 // windows punched into an opaque beige wall. Both sides face outwards.
 for(const side of [-1,1]){
  for(let x=-8,col=0;x<37;x+=1.5,col++){const x1=Math.min(37,x+1.5),z=side*width(x),z1=side*width(x1);
   // Small differences between backed spandrels and vision panels. Subtle,
   // stable variation, never random per-frame flicker or baked reflections.
   for(let y=5,row=0;y<Math.max(top(x),top(x1));y+=1.5,row++){
    const lo0=Math.min(y,top(x)),lo1=Math.min(y,top(x1)),hi0=Math.min(y+1.5,top(x)),hi1=Math.min(y+1.5,top(x1));
    if(hi0<=lo0&&hi1<=lo1)continue;
    const a=[x,lo0,z],b=[x1,lo1,z1],c=[x1,hi1,z1],d=[x,hi0,z];
    const mat=row%2===0&&col%4!==1?6:0;
    if(side>0)quad(a,b,c,d,mat);else quad(b,a,d,c,mat);
   }
   beam(new THREE.Vector3(x,5,z),new THREE.Vector3(x,top(x),z),.045,3);
  }
  for(let y=6.5;y<53;y+=1.5){const start=Math.max(-8,-8+(y-12)*35/41),end=Math.min(37,27+(53-y)/.45);if(start>=end)continue;
   beam(new THREE.Vector3(start,y,side*(width(start)+.04)),new THREE.Vector3(end,y,side*(width(end)+.04)),.035,3);
  }
  for(let x=-8;x<37;x+=1.5)beam(new THREE.Vector3(x,top(x)+.08,side*width(x)),new THREE.Vector3(Math.min(37,x+1.5),top(Math.min(37,x+1.5))+.08,side*width(Math.min(37,x+1.5))),.13,3);
 }
 // The inclined landward surface is GLASS, not a vast metal roof. Only the
 // small crown above the upper rooms is opaque (photo references in report).
 for(let x=-8;x<27;x+=1.4){const b=Math.min(27,x+1.4);quad([x,top(x),-width(x)],[x,top(x),width(x)],[b,top(b),width(b)],[b,top(b),-width(b)],0);
  beam(new THREE.Vector3(x,top(x)+.04,-width(x)),new THREE.Vector3(x,top(x)+.04,width(x)),.045,3);
 }
 for(let s=-.9;s<=.91;s+=.1)beam(new THREE.Vector3(-8,top(-8)+.04,width(-8)*s),new THREE.Vector3(27,top(27)+.04,width(27)*s),.045,3);
 quad([27,top(27),-width(27)],[27,top(27),width(27)],[37,top(37),width(37)],[37,top(37),-width(37)],2);
 // Recessed glazed end with balcony decks and wrap-around guardrails.
 box(.25,43.5,13.4,36.8,26.75,0,0);
 for(let y=8;y<49;y+=3){box(3,.16,14,38,y,0,3);
  for(const side of [-1,1])for(const rail of [.12,1.02])beam(new THREE.Vector3(36.8,y+rail,side*7),new THREE.Vector3(39.5,y+rail,side*7),.035,3);
  for(const rail of [.12,1.02])beam(new THREE.Vector3(39.5,y+rail,-7),new THREE.Vector3(39.5,y+rail,7),.035,3);
  for(let z=-7;z<=7;z+=1.4)beam(new THREE.Vector3(39.5,y,z),new THREE.Vector3(39.5,y+1.04,z),.025,3);
  for(const z of [-4.5,0,4.5])box(.3,2.85,.065,37,y+1.45,z,3);
 }
 beam(new THREE.Vector3(40,0,0),new THREE.Vector3(40,59,0),.17,3);
 for(let y=42;y<57;y+=2.3)beam(new THREE.Vector3(40,y,0),new THREE.Vector3(37,y-1,0),.055,3);
 // Glazed podium and waterfront piles.
 // Podium follows the tapered hotel, not a rectangular box projecting beyond
 // its waterfront tip. Close the bottom so water cannot show through it.
 const podium=[[-8,-24],[-8,24],[40,7.8],[40,-7.8]];
 const slab=(poly,y,depth,m)=>{const s=new THREE.Shape(poly.map(([x,z])=>new THREE.Vector2(x,-z))),g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,y,0);add(g,m);};
 slab(podium,0,5,0);slab(podium.map(([x,z])=>[x,z+Math.sign(z)*1]),-.35,.55,5);
 for(const side of [-1,1])for(let x=-8;x<=37;x+=3){const z=side*(width(x)+.25);box(.12,4.8,.12,x,2.5,z,3);box(.5,2,.5,x,-.55,z,5);}
 // Bjørnsonhuset: stone-clad land base with inclined side walls and dark roof.
 const hall=[[-37,-19],[-37,19],[-20,19],[-20,31],[-8,24],[-8,-24],[-20,-31],[-20,-19]];
 const shape=new THREE.Shape(hall.map(([x,z])=>new THREE.Vector2(x,-z)));
 const body=new THREE.ExtrudeGeometry(shape,{depth:12,bevelEnabled:false});body.rotateX(-Math.PI/2);
 const pos=body.attributes.position;for(let i=0;i<pos.count;i++){if(pos.getY(i)>6)pos.setZ(i,pos.getZ(i)*.82);}body.computeVertexNormals();add(body,1);
 const roof=new THREE.ShapeGeometry(new THREE.Shape(hall.map(([x,z])=>new THREE.Vector2(x,-z*.82))));roof.rotateX(-Math.PI/2);roof.translate(0,12.05,0);add(roof,2);
 // Panel joints follow the slant, rather than painting a flat photo on it.
 for(let i=0;i<hall.length;i++){const a=new THREE.Vector2(...hall[i]),b=new THREE.Vector2(...hall[(i+1)%hall.length]);for(let y=1.2;y<12;y+=1.2){const f=1-.18*y/12;beam(new THREE.Vector3(a.x,y,a.y*f),new THREE.Vector3(b.x,y,b.y*f),.018,4);}}
 box(14,4,.15,-27,2.4,19.1,0);box(14,.25,4,-27,4.65,20,3);
 for(let x=-33;x<-20;x+=1.8)box(.065,4,.2,x,2.4,19.25,3);
 box(3,3,10,-38.5,5,0,0);box(3,.25,10,-38.5,6.6,0,3);
 batches.forEach((parts,i)=>{if(!parts.length){materials[i].dispose();return;}const flat=parts.map(g=>g.index?g.toNonIndexed():g),g=mergeGeometries(flat);if(materials[i].map)metricTextureUV(g);const m=new THREE.Mesh(g,materials[i]);m.castShadow=m.receiveShadow=true;root.add(m);new Set([...parts,...flat]).forEach(p=>p.dispose());});
 return root;
}
