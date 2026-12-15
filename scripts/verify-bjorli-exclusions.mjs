import {BJORLI_VEGETATION_EXCLUSIONS as data} from '../src/scenery/bjorli/bjorli-vegetation-exclusions.js';
import {isMappedVegetationExclusion} from '../src/scenery/vegetation/vegetation.js';

const failures=[];
for(const [x,z] of data.buildings)if(!isMappedVegetationExclusion(x,z))failures.push(`building ${x},${z}`);
for(const [x0,z0,x1,z1] of data.segments){const x=(x0+x1)/2,z=(z0+z1)/2;if(!isMappedVegetationExclusion(x,z))failures.push(`road ${x},${z}`)}
const pointInRing=(x,z,ring)=>{let inside=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])inside=!inside}return inside};
let testedPolygons=0;
for(const ring of data.polygons){
 const xs=ring.map(p=>p[0]),zs=ring.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minZ=Math.min(...zs),maxZ=Math.max(...zs);let sample=null;
 for(let row=1;row<20&&!sample;row++)for(let column=1;column<20;column++){const x=minX+(maxX-minX)*column/20,z=minZ+(maxZ-minZ)*row/20;if(pointInRing(x,z,ring)){sample=[x,z];break}}
 if(sample){testedPolygons++;if(!isMappedVegetationExclusion(...sample))failures.push(`land-use polygon ${sample[0]},${sample[1]}`)}
}
if(!isMappedVegetationExclusion(data.coverage[0]-1,data.coverage[1]))failures.push('outside west coverage');
if(!isMappedVegetationExclusion(data.coverage[2]+1,data.coverage[3]))failures.push('outside east coverage');
if(failures.length)throw new Error(`${failures.length} exclusion failures:\n${failures.slice(0,20).join('\n')}`);
console.log(`Verified ${data.buildings.length} buildings, ${data.segments.length} road/aeroway segments and ${testedPolygons}/${data.polygons.length} land-use polygons.`);
