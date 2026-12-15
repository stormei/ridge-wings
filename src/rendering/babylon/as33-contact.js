// These animated subtrees carry the handles, stick and rudder pedals. Tag
// the source meshes, including each primitive of a multi-material control.
// Colour batches still point to their original mesh through batchSource.
const controls=new Set(['R2 Roll','R2 Pedal L','R2 Pedal R','R2 Airbrake','R2 Flaps','R2 Trim']);
export function contactControls(anchor){
 const parts=new WeakSet();
 anchor.traverse(part=>{
  if(controls.has(part.userData.name))part.traverse(child=>{
   if(child.isMesh)parts.add(child);
  });
 });
 return parts;
}

// Reuse the eye-depth pass. A negative value identifies a visible pilot or
// moving control. Zero is the clear value. Static surfaces already have
// baked contact and must never occlude each other a second time here.
export const contactWGSL=`
uniform meContact:vec4f;
fn contactPair(pixel:vec2i,offset:vec2i,depth:f32,ray:vec2f,scale:vec2f,dims:vec2i)->f32{
 let a=pixel+offset;
 let b=pixel-offset;
 if(any(min(a,b)<vec2i(0))||any(max(a,b)>=dims)){return 0.;}
 let pair=vec2f(textureLoad(meDepth,a,0).r,textureLoad(meDepth,b,0).r);
 if(any(pair==vec2f(0.))||(depth>0.&&all(pair>vec2f(0.)))){return 0.;}
 let z=abs(depth);
 let d=abs(pair);
 // Inverse eye depth is affine across a tilted plane. Subtract the
 // opposite fall so a sloping thigh or sleeve cannot shade itself.
 let rise=z*(vec2f(z)-d)/d;
 let bias=.00025+.001*z;
 let height=max(vec2f(0.),rise+min(rise.yx,vec2f(0.))-bias);
 // Reconstruct actual 3D separation, including off-axis close-ups.
 let stepUV=vec2f(offset)/scale;
 let da=vec3f((ray+stepUV)*d.x-ray*z,d.x-z);
 let db=vec3f((ray-stepUV)*d.y-ray*z,d.y-z);
 let dist2=vec2f(dot(da,da),dot(db,db));
 let radius2=dot(stepUV,stepUV)*z*z;
 let horizon=height*inverseSqrt(height*height+radius2);
 let falloff=1.-smoothstep(vec2f(.015*.015),vec2f(.045*.045),dist2);
 let weight=select(vec2f(1.),vec2f(0.),min(pair,vec2f(depth))>vec2f(0.));
 return dot(horizon*falloff,weight);
}
fn meContactLight(pixel:vec2i,depth:f32,dims:vec2i)->f32{
 let scale=uniforms.meContact.xy;
 let z=abs(depth);
 if(scale.x<=0.||z<=0.||z>2.05){return 1.;}
 let ray=(vec2f(pixel)+.5-uniforms.meContact.zw)/scale;
 // Six opposing pairs, in metres. Keep the kernel stable as the camera
 // zooms or the adaptive render scale changes. Reject subpixel pairs.
 var total=0.;
 var dir=vec2f(1.,0.);
 for(var i=0;i<6;i++){
  let radius=.0035+.003*f32(i);
  let delta=vec2i(round(dir*scale*(radius/z)));
  if(any(delta!=vec2i(0))){
   total+=contactPair(pixel,delta,depth,ray,scale,dims);
  }
  dir=mat2x2f(-.737369,.67549,-.67549,-.737369)*dir;
 }
 return 1.-min(.30,total*(.60/12.));
}`;
