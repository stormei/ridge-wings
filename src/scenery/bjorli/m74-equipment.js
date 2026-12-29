import {GroundPart,groundGeometry,groundStyle,linear} from '../airfield/ground.js';
import {buildingBox} from '../building-finish.js';
import {cylinder} from '../airfield/hardware.js';

// The consolidated community GLB uses the club's local X/Z coordinates.
// Keep fittings in a single colour batch, independent of the moving glider.
export function trailerFittings(){
 const p=[],colors=[],indices=[],cube=buildingBox(),disc=cylinder(1,1,1,16);
 const wheel=disc.attributes.position.array;
 for(let i=0;i<wheel.length;i+=3){
  const x=wheel[i];wheel[i]=-wheel[i+1];wheel[i+1]=x;
 }
 function part(g,tint,x,y,z,sx,sy,sz){
  const color=linear(tint);
  const a=g.attributes.position,base=p.length/3;
  for(let i=0;i<a.count;i++){
   p.push(x+a.getX(i)*sx,y+a.getY(i)*sy,z+a.getZ(i)*sz);
   const shade=.81+.28*a.getY(i);
   colors.push(color.r*shade,color.g*shade,color.b*shade);
  }
  for(const i of g.index.array)indices.push(base+i);
 }
 const box=(...args)=>part(cube,...args);
 const seal=0x363d40,alloy=0xa7afb0;
 for(const [x,band] of [[16,0x465e76],[20,0x863626],[24,0x486059]]){
  for(const side of [-1,1]){
   const edge=x+side*.83;
   box(seal,edge,.86,19,.022,.038,8.86);
   box(band,edge,1.31,19,.023,.068,8.77);
   for(const z of [15.4,17.2,20.2,22.5]){
    box(alloy,edge+side*.024,.86,z,.05,.17,.072);
    box(seal,edge+side*.052,.83,z,.018,.085,.03);
   }
   for(const z of [15,20.9,23])box(0xf1a02a,edge+side*.02,.55,z,.04,.064,.135);
   box(alloy,x+side*.94,.79,18.4,.26,.057,1.06);
   part(disc,alloy,x+side*1.04,.42,18.4,.04,.21,.21);
   part(disc,seal,x+side*1.07,.42,18.4,.03,.09,.09);
   for(const end of [-1,1]){
    const z=19+end*4.615;
    box(seal,x+side*.548,.59,z,.37,.19,.041);
    box(0xa71812,x+side*.52,.59,z+.03*end,.21,.135,.035);
    box(0xffae38,x+side*.677,.59,z+.03*end,.08,.135,.035);
    box(alloy,x+side*.52,.87,z,.135,.063,.06);
   }
  }
  for(const end of [-1,1]){
   const z=19+end*4.62;
   box(alloy,x,.396,z,1.54,.095,.11);
   box(seal,x,.865,z,1.32,.029,.019);
   box(0xeee9d4,x,.59,z,.49,.12,.045);
   box(seal,x,1.13,z,.26,.057,.062);
  }
  box(alloy,x,.407,24.62,.13,.13,1.37);
  box(seal,x,.485,25.12,.11,.06,.25);
  box(alloy,x+.16,.396,24.82,.06,.38,.06);
 }
 // Narrow slat joints, braces and end caps on the apron picnic benches.
 for(const x of [-34,-29,-24]){
  for(const dz of [-.24,-.08,.08,.24])box(0x533b2c,x,.827,32+dz,2,.009,.014);
  for(const side of [-1,1]){
   box(0x664f37,x,.474,32+side*.65,2,.012,.012);
   box(0x78604a,x+side*.65,.38,32,.087,.082,1.53);
  }
 }
 cube.dispose();disc.dispose();
 const geometry=groundGeometry(p,{colors,indices});
 const mesh=new GroundPart(geometry,groundStyle({vertexColors:true,roughness:.49,metalness:.21}));
 mesh.name='Bjorli trailer fittings and bench joinery';
 mesh.receiveShadow=mesh.castShadow=true;
 return mesh;
}
