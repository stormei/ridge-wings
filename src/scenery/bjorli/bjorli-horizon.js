import {terrainSurface} from '../terrain/terrain-surface.js';
import * as MathUtils from '../terrain/terrain-math.js';

// Linear albedo for the permanent DEM beyond the last photographic ring.
// Keep distance and the colour of the sun out of these values. The same
// atmospheric path and directional lights as the photography supply both.
export function horizonColour(c,elevation,treeline,east,south){
 const band=55*Math.sin(east*.0016+south*.0009)+40*Math.sin(south*.0031-east*.0014);
 const rock=MathUtils.smoothstep(elevation+band,treeline-170,treeline+230);
 const snow=MathUtils.smoothstep(elevation+band,treeline+400,treeline+880);
 const set=c.setRGB??c.set;
 return set.call(c,.085+.115*rock+.38*snow,.113+.082*rock+.41*snow,.088+.094*rock+.46*snow);
}

// Neighbouring permanent tiles can use different DEM zooms and edge
// spacings. Close the sightline between them using a strip below the rim.
// Include it in the original draw, without changing the top or height cache.
export function horizonTile(segments,positions,colors,biomes,uvs,indices){
 const stride=segments+1,count=stride*stride,edge=4*segments;
 const rim=[];
 for(let i=0;i<segments;i++)rim.push(i);
 for(let i=0;i<segments;i++)rim.push(segments+i*stride);
 for(let i=0;i<segments;i++)rim.push(count-1-i);
 for(let i=0;i<segments;i++)rim.push(count-stride-i*stride);
 for(const i of rim){
  positions.push(positions[3*i],positions[3*i+1]-180,positions[3*i+2]);
  colors.push(colors[4*i],colors[4*i+1],colors[4*i+2],colors[4*i+3]);
  biomes.push(biomes[i]);
  uvs.push(uvs[2*i],uvs[2*i+1]);
 }
 // Exclude vertical faces when averaging slope normals at the top edge.
 const surface=indices.length;
 for(let i=0;i<edge;i++){
  const j=(i+1)%edge;
  indices.push(rim[i],rim[j],count+i,rim[j],count+j,count+i);
 }
 const geometry=terrainSurface(positions,colors,biomes,uvs,indices);
 const index=geometry.index;
 index.count=surface;
 geometry.computeVertexNormals();
 index.count=indices.length;
 const normal=geometry.attributes.normal;
 for(let i=0;i<edge;i++)normal.array.copyWithin(3*(count+i),3*rim[i],3*rim[i]+3);
 return geometry;
}
