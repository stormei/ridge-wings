// Local ENLB east/south coordinates. Blend outside the square so the
// neighbouring regional forest does not acquire a straight colour seam.
export const forestExtent=5000,forestBlend=600;
export const localForest=new URLSearchParams(globalThis.location?.search).get('bjorliForest')!=='0';
export function forestWeight(x,z){
 const t=Math.min(1,Math.max(0,(Math.max(Math.abs(x),Math.abs(z))-forestExtent)/forestBlend));
 return 1-t*t*(3-2*t);
}

// Unsurveyed stands only. A small share of coherent patches represents
// planted spruce. The rest grades from dry pine into birch on the slopes.
export function valleyTree(roll,stand,patch,fringe,draw){
 if(draw<fringe)return fringe>.87?5:3;
 const grove=.72*stand+.28*patch;
 if(grove>.72&&roll<.78)return 0;
 if(roll<.57+.26*(grove-.5)-.22*fringe)return 1;
 return roll<.94?2:4;
}

// Shape variation shared by close meshes, baked crowns and shadows.
export function crownSpread(kind,patch,abundance,fringe){
 const open=1-abundance;
 const width=kind===0?.96:kind===1?1.12+.1*open:kind===3?1.12+.13*fringe:1.08;
 return width*(1+.22*(patch-.5));
}
