// Use the existing ENLB capture. Never schedule a second terrain render or
// retain the target after the environment has been disposed.
const captures=new WeakMap();
export function shareLandscape(scene,capture){
 if(capture)captures.set(scene,capture);
 else captures.delete(scene);
}
export function bindRiverReflection(scene,material){
 const capture=captures.get(scene);
 if(!capture)return false;
 const {target,projected,control}=capture;
 material.setTexture('landscapeMap',target).setMatrix('landscapeClip',projected).setVector4('landscapePlane',control);
 return true;
}
export const riverReflectionWGSL=`
uniform landscapeClip:mat4x4f;
uniform landscapePlane:vec4f;
var landscapeMapSampler:sampler;
var landscapeMap:texture_2d<f32>;
fn riverReflection(p:vec3f,ray:vec3f,tilt:vec2f,rough:f32,fallback:vec3f)->vec3f{
 let plane=uniforms.landscapePlane;
 if(plane.y*plane.z==0.||abs(p.y-plane.x)>=3.5||ray.y<=-.18){return fallback;}
 let clip=uniforms.landscapeClip*vec4f(p,1.);
 let uv=clip.xy/max(.001,clip.w)*.5+.5+tilt*vec2f(-.31,.46);
 let edge=min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y));
 let coherence=1.-smoothstep(.35,3.5,abs(p.y-plane.x));
 let visible=plane.y*plane.z*step(.1,clip.w)*smoothstep(0.,.06,edge)*smoothstep(-.18,.05,ray.y);
 if(visible==0.){return fallback;}
 let landscape=textureSampleLevel(landscapeMap,landscapeMapSampler,uv,.35+rough*2.8).rgb;
 return mix(fallback,landscape,coherence*visible*(1.-.47*rough));
}
`;
