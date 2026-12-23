import * as THREE from 'three';

// A single terrain-draped mesh replaces horizontal road cards. Sample both
// shoulders, so crossfall as well as longitudinal slopes follow the DEM.
export function createDrapedRoadGeometry(routes,sampleHeight,spacing=20,profile=null){
 const positions=[],uvs=[],colors=[],indices=[];
 for(const [x0,z0,x1,z1,width,unpaved] of routes){
  const dx=x1-x0,dz=z1-z0,length=Math.hypot(dx,dz);
  if(length<.01||width<=0)continue;
  const steps=Math.max(1,Math.ceil(length/spacing)),nx=-dz/length*width*.5,nz=dx/length*width*.5,base=positions.length/3;
  const selector=profile?.(width,unpaved);
  const color=new THREE.Color(unpaved?0x918a76:0x737a7a);
  for(let i=0;i<=steps;i++)for(const side of[-1,1]){
   const t=i/steps,x=x0+dx*t+nx*side,z=z0+dz*t+nz*side;
   positions.push(x,sampleHeight(x,z)+.12,z);uvs.push(selector??t,(side+1)*.5);colors.push(color.r,color.g,color.b);
  }
  for(let i=0;i<steps;i++){const a=base+i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2)}
 }
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();return geometry;
}

// Retain the existing marking layout, but submit all paint as one mesh.
export function createRunwayMarkings(width,length){
 const p=[],indices=[];
 function rectangle(x,z,w,l){const b=p.length/3;p.push(x-w/2,.38,z-l/2,x-w/2,.38,z+l/2,x+w/2,.38,z-l/2,x+w/2,.38,z+l/2);indices.push(b,b+1,b+2,b+2,b+1,b+3)}
 for(let z=-length/2+45;z<length/2-30;z+=55)rectangle(0,z,.65,22);
 for(const x of[-width/2+.7,width/2-.7])rectangle(x,0,.22,length);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
