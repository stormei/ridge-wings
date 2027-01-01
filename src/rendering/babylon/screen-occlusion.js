// Opposed horizon samples in reverse-Z. On a planar surface depth is
// affine in screen coordinates. The two signed slopes cancel, even on
// steep ground. Use a common range weight so a depth discontinuity cannot
// remove just the negative slope and turn a ridge into a dark outline.
// params = projection Z coefficients, vertical focal length (px), gain.
export const screenOcclusionWGSL=(read,colour)=>`
fn occlusionDepth(coord:vec2i)->f32 {
 return ${read};
}
fn horizonPair(p:vec2i,offset:vec2i,z:f32,slopeScale:f32,span:f32)->vec2f {
 let a=occlusionDepth(p+offset);
 let b=occlusionDepth(p-offset);
 let slope=vec2f(a-z,b-z)*slopeScale;
 let horizon=slope*inverseSqrt(1.+slope*slope);
 // Reject sky and cockpit coverage. Fade geometry separated by more
 // than a local contact radius, including a trunk in front of a field.
 let separation=max(abs(slope.x),abs(slope.y))*span;
 let weight=1.-smoothstep(.38,1.65,separation);
 let blocked=select(0.,max(0.,horizon.x+horizon.y-.065)*weight,min(a,b)>0.&&max(a,b)<1.);
 return vec2f(blocked,clamp(.5+.5*(horizon.x-horizon.y),0.,1.));
}
fn nearbyReturn(p:vec2i,offset:vec2i,pair:vec2f)->vec3f {
 if(pair.x<=0.){return vec3f(0.);}
 // Interpolate both sides continuously as the nearer side changes.
 let a=contactColour(p+offset);
 let b=contactColour(p-offset);
 return mix(b,a,pair.y)*pair.x;
}
fn contactColour(coord:vec2i)->vec3f {
 // Limit emissive and specular leakage before filtering.
 return clamp(${colour},vec3f(0.),vec3f(.65));
}
fn screenOcclusion(p:vec2i,z:f32,dims:vec2i,params:vec4f)->vec4f {
 let depth=z+params.x;
 if(params.w<=0.||z<=0.||z>=1.||depth<=0.){return vec4f(0.);}
 let metres=params.y/depth;
 if(metres>=110.||metres<=0.){return vec4f(0.);}
 let border=min(p,dims-1-p);
 let edge=min(border.x,border.y);
 if(edge<7){return vec4f(0.);}
 // Two scales fixed in raster space avoid radius rounding pops during
 // a low pass. Convert their projected spans to metres at the receiver.
 let scale=params.z/depth;
 let pixel=metres/params.z;
 let fine=horizonPair(p,vec2i(2,0),z,scale*.5,2.*pixel).x
         +horizonPair(p,vec2i(0,2),z,scale*.5,2.*pixel).x;
 let left=vec2i(-7,7);
 let right=vec2i(7,7);
 let a=horizonPair(p,left,z,scale*.10101525,9.899495*pixel);
 let b=horizonPair(p,right,z,scale*.10101525,9.899495*pixel);
 let support=smoothstep(6.,16.,f32(edge))*(1.-smoothstep(48.,110.,metres))*params.w;
 let loss=min(.24,(fine*.085+(a.x+b.x)*.078)*support);
 // Only the broad pair contributes reflected light. Read this frame's
 // linear radiance, never last frame's bounced result.
 let bounce=nearbyReturn(p,left,a)+nearbyReturn(p,right,b);
 return vec4f(bounce*(support*.078),loss);
}
fn contactLighting(rgb:vec3f,contact:vec4f)->vec3f {
 // Bounded diffuse receiver proxy. Preserve black and limit colour bleed
 // where the contact is darker than an adjacent sunlit surface.
 let response=rgb/(rgb+vec3f(.18));
 return rgb*(1.-contact.w)+min(contact.rgb*response,.74*contact.w*rgb);
}
`;
