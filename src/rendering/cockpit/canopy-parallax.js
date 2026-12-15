// The box limits the search only. Radial depth provides the hit surface.
// Surfaces hidden from the capture eye remain unavailable to this approximation.
export const canopyParallaxGLSL=`
 // Radial-depth ray intersection. The box only bounds the search; it no
 // longer supplies the reflected surface. Reject misses/discontinuities.
 vec4 cockpitDepthLookup(samplerCube depths,vec3 origin,vec3 direction,vec3 eye,vec3 lo,vec3 hi){
  float enter=0.0,leave=1e20;
  for(int axis=0;axis<3;axis++){
   float d=direction[axis];
   if(abs(d)<1e-6){if(origin[axis]<lo[axis]||origin[axis]>hi[axis])return vec4(0.0);}
   else{float a=(lo[axis]-origin[axis])/d,b=(hi[axis]-origin[axis])/d;enter=max(enter,min(a,b));leave=min(leave,max(a,b));}
  }
  if(leave<=enter)return vec4(0.0);
  float previous=enter,previousGap=1e10;
  for(int step=0;step<=24;step++){
   float t=mix(enter,leave,float(step)/24.0);
   vec3 ray=origin+direction*t-eye;float radius=length(ray);
   float recorded=textureCube(depths,normalize(ray)).r;
   float gap=recorded>0.0?radius-recorded:-1e10;
   if(step>0&&previousGap<=0.0&&gap>=0.0){
    float a=previous,b=t;
    for(int refine=0;refine<6;refine++){
     float middle=(a+b)*.5;vec3 sampleRay=origin+direction*middle-eye;
     float distance=textureCube(depths,normalize(sampleRay)).r;
     if(distance>0.0&&length(sampleRay)>=distance)b=middle;else a=middle;
    }
    vec3 hit=origin+direction*((a+b)*.5)-eye;
    float distance=textureCube(depths,normalize(hit)).r;
    float error=abs(length(hit)-distance);
    float confidence=distance>0.0?1.0-smoothstep(.008,.025,error):0.0;
    if(confidence>0.0)return vec4(normalize(hit),confidence);
   }
   previous=t;previousGap=gap;
  }
  return vec4(0.0);
 }
 vec3 cockpitLookup(vec3 origin,vec3 direction,vec3 eye,vec3 lo,vec3 hi){
  float enter=-1e20,leave=1e20;
  for(int axis=0;axis<3;axis++){
   float d=direction[axis],p=origin[axis];
   if(abs(d)<1e-6){if(p<lo[axis]||p>hi[axis])return direction;}
   else{
    float a=(lo[axis]-p)/d,b=(hi[axis]-p)/d;
    enter=max(enter,min(a,b));leave=min(leave,max(a,b));
   }
  }
  if(leave<max(enter,0.0))return direction;
  float distance=enter>0.0?enter:leave;
  vec3 corrected=origin+direction*distance-eye;
  return dot(corrected,corrected)>1e-10?normalize(corrected):direction;
 }
`;

// CPU reference for regression checks on parallel rays and translated origins.
export function cockpitLookup(origin,direction,eye,lo,hi){
 let enter=-Infinity,leave=Infinity;
 for(let i=0;i<3;i++){
  if(Math.abs(direction[i])<1e-6){if(origin[i]<lo[i]||origin[i]>hi[i])return [...direction];}
  else{const a=(lo[i]-origin[i])/direction[i],b=(hi[i]-origin[i])/direction[i];enter=Math.max(enter,Math.min(a,b));leave=Math.min(leave,Math.max(a,b));}
 }
 if(leave<Math.max(enter,0))return [...direction];
 const t=enter>0?enter:leave,ray=origin.map((p,i)=>p+direction[i]*t-eye[i]),length=Math.hypot(...ray);
 return length>1e-5?ray.map(v=>v/length):[...direction];
}
