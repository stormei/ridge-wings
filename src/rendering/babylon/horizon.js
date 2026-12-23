// The right-handed landscape projection adds jitter to the Z column,
// so its clip-space displacement is -jitter * w. Keep close detail on
// the four-sample grid, but centre distant ridges where depth rejection
// prevents the temporal resolve from combining alternating silhouettes.
export const horizonWGSL=`
  let ridgeDepth=vertexOutputs.position.w;
  let centreWeight=smoothstep(4500.,10000.,ridgeDepth);
  vertexOutputs.position+=vec4f(uniforms.sceneryJitter*(ridgeDepth*centreWeight),0.,0.);`;

// ShaderMaterial draws can also be used by reflection cameras. Read
// the actual camera at bind time, just as the terrain plugin does.
export function bindHorizon(material){
 material.options.uniforms.push('sceneryJitter');
 material.onBindObservable.add(()=>{
  const jitter=material.getScene().activeCamera?.sceneryJitter;
  material.getEffect().setFloat2('sceneryJitter',jitter?.x??0,jitter?.y??0);
 });
}
