import * as THREE from 'three';

// Narrow gravel margin and sparse cut grass, metres in the runway frame.
// One static draw. Leave the apron entrance and the practice lane clear.
export function runwayShoulders(width,length){
 const vertices=[],colors=[];
 let seed=72;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function triangle(a,b,c,shade,tint){
  vertices.push(...a,...b,...c);
  for(let i=0;i<3;i++)colors.push(...tint.map(v=>v*shade));
 }
 const gravel=[.31,.275,.217],grass=[.225,.243,.084];
 for(const side of [-1,1]){
  const x=side*width/2;
  const point=(u,y,z)=>[x+side*u,y,z];
  let last=.28;
  for(let i=0;i<length*3;i++){
   const z=i/3-length/2,end=z+1/3,next=.15+random()*.22;
   if(side<0&&z>260&&z<395)continue;
   const a=point(0,.048,z),b=point(last,.045,z),c=point(0,.048,end),d=point(next,.045,end);
   triangle(a,b,c,.78+.22*random(),gravel);
   triangle(b,c,d,.76+.23*random(),gravel);
   last=next;
   for(let j=0;j<6;j++){
    const u=.18+random()*.44,t=z+random()/3;
    triangle(point(u,.048,t),point(u+.04,.048,t+.025),point(u+.02,.053,t+.06),.5+.65*random(),gravel);
    const offset=.44+random()*2.4;
    triangle(point(offset,.025,t),point(offset+.04,.025,t+.035),
     point(offset+.045,.06+.095*random(),t+.05),.6+.7*random(),grass);
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
 mesh.name='Bjorli gravel and cut grass';
 return mesh;
}
