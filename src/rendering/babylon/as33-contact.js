// These animated subtrees carry the handles, stick and rudder pedals. Tag
// the source meshes, including each primitive of a multi-material control.
// Colour batches still point to their original mesh through batchSource.
const controls=new Set(['R2 Roll','R2 Pedal L','R2 Pedal R','R2 Airbrake','R2 Flaps','R2 Trim']);
export function contactControls(anchor){
 const parts=new WeakSet();
 anchor.traverse(part=>{
  const name=part.userData.name;
  // Each pivot owns both the enamel paddle and its applied pictogram.
  const release=/^(Port|Starboard) (red canopy release|white canopy latch) pivot(?:\.\d+)?$/.test(name);
  if(controls.has(name)||release)part.traverse(child=>{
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
// Controls and clothing lie within 4 m of the pilot camera. Scale skin
// by a power of two so the half float keeps every depth mantissa bit.
// Contact between fingers is already baked into the pilot. Retain live
// occlusion between a hand and the grip, trousers or static fittings.
fn contactMetres(depth:f32)->f32{
 return abs(depth)*select(1.,1./1024.,depth< -4.);
}
fn contactPair(pixel:vec2i,offset:vec2i,depth:f32,ray:vec2f,scale:vec2f,dims:vec2i)->f32{
 let a=pixel+offset;
 let b=pixel-offset;
 if(any(min(a,b)<vec2i(0))||any(max(a,b)>=dims)){return 0.;}
 let pair=vec2f(textureLoad(meDepth,a,0).r,textureLoad(meDepth,b,0).r);
 if(any(pair==vec2f(0.))||(depth>0.&&all(pair>vec2f(0.)))){return 0.;}
 let skinPair=pair<vec2f(-4.);
 let hand=depth< -4.;
 if(hand&&all(skinPair)){return 0.;}
 let z=contactMetres(depth);
 let d=abs(pair)*select(vec2f(1.),vec2f(1./1024.),skinPair);
 // Inverse eye depth is affine across a tilted plane. Subtract the
 // opposite fall so a sloping thigh or sleeve cannot shade itself.
 let rise=z*(vec2f(z)-d)/d;
 // A moving surface can approach within a few millimetres of a
 // static control. Keep the bias below that gap at normal eye distance.
 // Paired depth samples need a smaller offset near a latch or
 // fingertip. At distance increase it with the pixel footprint.
 let bias=.00018+min(.0012,.47*z/scale.y);
 let height=max(vec2f(0.),rise+min(rise.yx,vec2f(0.))-bias);
 // Reject nearly planar pairs before reconstructing their 3D offsets.
 if(all(height<=vec2f(0.))){return 0.;}
 // Reconstruct actual 3D separation, including off-axis close-ups.
 let stepUV=vec2f(offset)/scale;
 let da=vec3f((ray+stepUV)*d.x-ray*z,d.x-z);
 let db=vec3f((ray-stepUV)*d.y-ray*z,d.y-z);
 let dist2=vec2f(dot(da,da),dot(db,db));
 let radius2=dot(stepUV,stepUV)*z*z;
 let horizon=height*inverseSqrt(height*height+radius2);
 // A narrow core grounds fingers, seams and the stick boot. Keep the
 // soft outer decay for the pedals and the hand resting on the thigh.
 let core=1.-smoothstep(vec2f(.004*.004),vec2f(.021*.021),dist2);
 let falloff=(1.+.78*core)*(1.-smoothstep(vec2f(.016*.016),vec2f(.059*.059),dist2));
 let weight=select(vec2f(1.),vec2f(0.),min(pair,vec2f(depth))>vec2f(0.));
 let contactWeight=select(weight,select(weight,vec2f(0.),skinPair),hand);
 return dot(horizon*falloff,contactWeight);
}
fn meContactLight(pixel:vec2i,depth:f32,dims:vec2i)->f32{
 let scale=uniforms.meContact.xy;
 let z=contactMetres(depth);
 if(scale.x<=0.||z<=0.||z>2.05){return 1.;}
 let ray=(vec2f(pixel)+.5-uniforms.meContact.zw)/scale;
 // Six opposing pairs, in metres. Keep the kernel stable as the camera
 // zooms or the adaptive render scale changes. Reject subpixel pairs.
 var total=0.;
 // Rotate the inner and outer rings across the four existing TAA
 // phases. A zero shift is the stable, non-temporal camera.
 let phase=uniforms.shift.xy*vec2f(dims)*.71;
 var dir=normalize(vec2f(1.,0.)+vec2f(phase.x*.52,phase.y*.82));
 for(var i=0;i<6;i++){
  let radius=select(.00165+.0013*f32(i),.010+.004*f32((i-3)*(i-3)),i>=3);
  let delta=vec2i(round(dir*scale*(radius/z)));
  if(any(delta!=vec2i(0))){
   total+=contactPair(pixel,delta,depth,ray,scale,dims);
  }
  dir=mat2x2f(-.737369,.67549,-.67549,-.737369)*dir;
 }
 return 1.-min(.43,total*(.82/12.));
}`;
