export {enlbPBR as surfaceEnabled} from '../../scenery/bjorli/te3-trial.js';

// Eight columns, two rows of linear colour plus displacement, then the
// same two rows of XY normals, roughness and AO. Wrap each tile with
// 64 px gutters. Pre-wrap derivatives avoid a seam in the mip level.
export function surfaceTap(index,uv,dx,dy,physical=false){
 const row=physical?2:0;
 const page=typeof index==='number'
  ? 'vec2f('+(index%8)+'.,'+(Math.floor(index/8)+row)+'.)'
  : 'vec2f(('+index+')%8.,floor(('+index+')*.125)+'+row+'.)';
 const scale='vec2f(.109375,.21875)';
 return 'textureSampleGrad(field_normal,field_normalSampler,('+page+'+vec2f(.0625)+fract('+uv+')*.875)*vec2f(.125,.25),('+dx+')*'+scale+',('+dy+')*'+scale+')';
}

// Linear mean of each filtered page before UASTC compression (encode-enlb-pbr.mjs).
const means=[
 [0.06764,0.05363,0.03755],
 [0.42224,0.3035,0.19955],
 [0.37773,0.23471,0.10844],
 [0.19556,0.15695,0.10929],
 [0.32333,0.1748,0.08674],
 [0.1635,0.15837,0.10245],
 [0.31782,0.23633,0.10531],
 [0.0927,0.07267,0.04737],
 [0.34478,0.22337,0.13696],
 [0.19597,0.11789,0.04492],
 [0.08088,0.04943,0.00845],
 [0.04134,0.02166,0.00774],
 [0.22787,0.15177,0.09386],
 [0.16663,0.15598,0.12574],
 [0.18946,0.11652,0.05483],
 [0.29808,0.25038,0.2082]
].map(c=>'vec3f('+c.join(',')+')');
export function surfaceMean(index){
 return typeof index==='number'?means[index]:'array<vec3f,16>('+means.join(',')+')[u32('+index+')]';
}
