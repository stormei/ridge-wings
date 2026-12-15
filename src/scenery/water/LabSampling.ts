// Stochastic phase blending and moment filtering, shared by the FFT profiles.
export const LAB_UNTILING=`uniform sampler2D fjordSlopeNear,fjordSlopeFar;
vec2 fjordTilePhase(vec2 cell){
 return fract(sin(vec2(dot(cell,vec2(127.1,311.7)),dot(cell,vec2(269.5,183.3))))*43758.5453);
}
vec4 fjordUntiledMoments(sampler2D field,vec2 uv){
 // Gently bend the periodic field in world space. Different noise scales keep
 // distant crests from lining up into repeated rows; the wind axis is retained.
 vec2 warped=uv+(vec2(fjordNoise(uv*.31+vec2(19.7,3.1)),fjordNoise(uv*.27+vec2(-7.3,29.1)))-.5)*.75;
 // Change phase within one period, before the same wave group can repeat.
 // The warped lattice also avoids a visible regular triangular blend pattern.
 vec2 grid=mat2(1.,0.,-.57735027,1.15470054)*(warped*1.17);
 vec2 cell=floor(grid),f=fract(grid),v0,v1,v2;vec3 w;
 if(f.x+f.y<1.){v0=cell;v1=cell+vec2(1,0);v2=cell+vec2(0,1);w=vec3(1.-f.x-f.y,f.x,f.y);}
 else{v0=cell+vec2(1,1);v1=cell+vec2(0,1);v2=cell+vec2(1,0);w=vec3(f.x+f.y-1.,1.-f.x,1.-f.y);}
 w=w*w*(3.-2.*w);w/=max(length(w),.0001);
 // Explicit derivatives exclude the discontinuous phase offsets from mip choice.
 vec2 dx=dFdx(warped),dy=dFdy(warped);
 vec4 m0=textureGrad(field,warped+fjordTilePhase(v0),dx,dy);
 vec4 m1=textureGrad(field,warped+fjordTilePhase(v1),dx,dy);
 vec4 m2=textureGrad(field,warped+fjordTilePhase(v2),dx,dy);
 vec2 mean=m0.xy*w.x+m1.xy*w.y+m2.xy*w.z;
 vec3 lost=max(vec3(0.),vec3(m0.z-dot(m0.xy,m0.xy),m1.z-dot(m1.xy,m1.xy),m2.z-dot(m2.xy,m2.xy)));
 // Unit squared-weight sum preserves expected energy instead of making seams calm.
 // Coarsest mip holds the spatially averaged second moment. Once ripples
 // are unresolved, roughness must use this statistic, not squared crests.
 float ensembleMoment=textureLod(field,vec2(.5),8.).z;
 return vec4(mean,dot(mean,mean)+dot(w*w,lost),ensembleMoment);
}`;
