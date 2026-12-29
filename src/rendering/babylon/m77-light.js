// A coherent gust travels with the measured wind. The same stem phase
// drives both mesh LODs. Stones and ground litter stay at rest.
export const crownWind=`
 if(kind<7.5 && d<310. && uniforms.plantWind.w>.001){
  let flow=uniforms.plantWind;
  let flex=clamp(p.y,0.,1.);
  let phase=flow.z-dot(base.xz,flow.xy)*.083;
  let gust=.63+.22*sin(phase)+.15*sin(phase*3.+angle);
  let bend=select(.033,select(.21,.49,kind>6.5),kind>4.5);
  let movement=flow.xy*(h*bend*flex*flex*gust*(1.-smoothstep(135.,310.,d)));
  world+=vec3f(movement.x,0.,movement.y);
 }`;

export const crownColour=`
 // Cool dense inner foliage. Keep leaf transmission tied to real beam
 // visibility so the shaded side of a ridge does not glow.
 let leafEdge=foliage*tip*(1.-blocked)*smoothstep(.12,.8,input.stand.z);
 let edgeLight77=max(0.,-dot(n,uniforms.sunlight))*cloudLight*daylight*leafEdge;
 rgb*=1.-.18*foliage*shelter*(.45+.55*blocked);
 rgb+=albedo*vec3f(.86,1.,.46)*edgeLight77*select(.08,.31,kind>=2);
`;

export const scree=`
 // Across a joint, vary the mineral tint with the existing fractured
 // strata. The filtered triplanar sample supplies coarse fallen rubble.
 let seam77=smoothstep(.16,.69,abs(bed-.31*bands.x));
 let talus77=weathered*loose*(1.-smoothstep(.42,.84,incline));
 let fracture77=weathered*(1.-loose)*seam77;
 surfaceAlbedo*=mix(vec3f(1.),vec3f(.75,.80,.86),fracture77);
 surfaceAlbedo*=mix(vec3f(1.),vec3f(1.13,1.06,.96)*(1.+.52*rubble),talus77);
 mountainHeight+=.67*talus77*rubble-.37*fracture77;
`;
