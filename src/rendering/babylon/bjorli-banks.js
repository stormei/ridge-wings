import {waterRuns} from '../../scenery/bjorli/bjorli-water-runs.js';

// Preserve the red lake discard mask exactly. Green is an independent,
// local 800 × 800 grid of four-metre cells in the top left of the same allocation.
// Smooth class boundaries once at upload, without expanding the map extent.
export function bankMask(alpha,w,h){
 if(w<800||h<800)throw RangeError('Bjorli lake mask smaller than water grid');
 const map=new Uint8Array(w*h*2),size=800;
 for(let i=0;i<w*h;i++)map[i*2]=alpha[i*4+3];
 const wet=new Uint8Array(size*size);
 for(let i=0;i<waterRuns.length;i+=3){
  const row=waterRuns[i]*size;
  wet.fill(1,row+waterRuns[i+1],row+waterRuns[i+2]);
 }
 const horizontal=new Uint8Array(wet.length);
 for(let i=2;i<wet.length-2;i++){
  if(i%size<2||i%size>=size-2)continue;
  horizontal[i]=wet[i-2]+4*wet[i-1]+6*wet[i]+4*wet[i+1]+wet[i+2];
 }
 for(let y=2;y<size-2;y++)for(let x=2;x<size-2;x++){
  const i=y*size+x;
  const v=horizontal[i-2*size]+4*horizontal[i-size]+6*horizontal[i]+4*horizontal[i+size]+horizontal[i+2*size];
  map[2*(y*w+x)+1]=Math.min(255,v);
 }
 return map;
}

// Colour only high-confidence water. The source photograph still locates
// dry gravel and narrow bridges inside the coarser WorldCover cells.
export const channelWGSL=`
 var channelWet=0.;
 let localExtent=max(abs(ground.x),abs(ground.y));
 if(localExtent<1592. && dist<6200.){
  let cellUV=(ground+1600.)*.25/vec2f(textureDimensions(lakeMask));
  let wetFraction=textureSampleLevel(lakeMask,lakeMaskSampler,cellUV,0.).g;
  let bankFade=(1.-smoothstep(1500.,1592.,localExtent))*(1.-smoothstep(2600.,6200.,dist));
  let wetWeight=bankFade*smoothstep(.095,.88,wetFraction)*naturalSurface;
  if(wetWeight>.001){
   let hueWater=surfaceAlbedo.b-surfaceAlbedo.r;
   let luminance=dot(surfaceAlbedo,vec3f(.2126,.7152,.0722));
   let coolWater=smoothstep(-.035,.012,hueWater);
   let riverPhoto=max(coolWater,smoothstep(.63,.97,wetFraction)*.86)*(1.-smoothstep(.14,.35,luminance));
   let bedGrain=groundNoise(ground*.23)-.5;
   let bankStone=vec3f(.123,.113,.081)*(1.+bedGrain*.56);
   let waterBody=mix(vec3f(.049,.113,.105),vec3f(.021,.065,.074),wetFraction);
   let undercurrent=groundNoise(ground*vec2f(.075,.22)+bedGrain*.31)-.5;
   channelWet=wetWeight*riverPhoto;
   let wetBank=wetWeight*(1.-smoothstep(.55,.95,wetFraction))*(1.-riverPhoto);
   surfaceAlbedo=mix(surfaceAlbedo,bankStone,wetBank*.28);
   surfaceAlbedo=mix(surfaceAlbedo,waterBody*(1.+undercurrent*.37),channelWet*.87);
   normalW=normalize(mix(normalW,vec3f(0.,1.,0.),channelWet*.78));
  }
 }
`;

export const lakeNoiseWGSL=`
fn lakeHash(p:vec2f)->vec2f{
 let v=fract(vec3f(p.x,p.y,p.x)*vec3f(.1031,.1030,.0973));
 let h=v+dot(v,v.yzx+33.33);
 return fract((h.xx+h.yz)*h.zy)-.5;
}
fn lakeNoise(p:vec2f)->vec2f{
 let i=floor(p);
 let w=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 return mix(mix(lakeHash(i),lakeHash(i+vec2f(1.,0.)),w.x),
  mix(lakeHash(i+vec2f(0.,1.)),lakeHash(i+1.),w.x),w.y);
}
`;

// Sample the existing inset lake mask around the fragment. Island banks
// follow the same rule as the shoreline, preserving the original holes.
export const shoalWGSL=`
 let bankUV=(fragmentInputs.point.xz-uniforms.bankBox.xy)*uniforms.bankBox.zw;
 let stepE=vec2f(uniforms.bankBox.z*13.,0.);
 let stepS=vec2f(0.,uniforms.bankBox.w*13.);
 let core=textureSampleLevel(bankMap,bankMapSampler,bankUV,0.).r;
 let neighbours=textureSampleLevel(bankMap,bankMapSampler,bankUV-stepE,0.).r+
   textureSampleLevel(bankMap,bankMapSampler,bankUV+stepE,0.).r+
   textureSampleLevel(bankMap,bankMapSampler,bankUV-stepS,0.).r+
   textureSampleLevel(bankMap,bankMapSampler,bankUV+stepS,0.).r;
 let shallows=(1.-(.46*core+.135*neighbours))*(1.-smoothstep(1600.,6200.,distanceM));
 let bottom=vec3f(.082,.116,.088)*(.88+.12*cos(dot(p,vec2f(.39,.61))+sin(p.y*.38)));
 let lakeTint=mix(vec3f(.014,.053,.062),bottom,shallows);
`;
