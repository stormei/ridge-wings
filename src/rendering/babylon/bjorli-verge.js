// The mapped strip supplies a local metre frame. These are inferred mowing
// patterns and exposed aggregate, not surveyed tracks or extra geometry.
// Fade fine detail by projected footprint before it can alias at low angles.
export const vergeDetailWGSL=`
  let shoulder=width-uniforms.runwaySize.x;
  let stripWeight=allow*uniforms.runwaySize.w*smoothstep(.08,.45,shoulder)*
    (1.-smoothstep(29.,42.,shoulder))*(1.-smoothstep(396.,425.,abs(localStrip.y)))*
    (1.-smoothstep(320.,750.,dist))*(1.-smoothstep(.75,2.1,footprint));
  if(stripWeight>.001){
   let cuts=groundNoise(localStrip*vec2f(.57,.047));
   let worn=groundNoise(localStrip*vec2f(1.2,.21));
   let grassEdge=smoothstep(.45,1.65,shoulder+.64*(worn-.5));
   let smallScale=1.-smoothstep(.07,.48,footprint);
   let flecks=(groundNoise(ground*4.7)-.5)*smallScale;
   let lane=sin(localStrip.x*.97+.6*(macroGround-.5));
   let rows=lane*.059*(1.-smoothstep(.28,1.2,footprint));
   let straw=smoothstep(.25,.75,cuts*.6+worn*.4+flecks*.24);
   let sod=mix(vec3f(.062,.099,.029),vec3f(.224,.198,.088),straw)*
    (1.+rows+.40*flecks);
   let grit=vec3f(.193,.161,.113)*(.74+.49*worn+.6*flecks);
   let vergeDetail=mix(grit,sod,grassEdge);
   surfaceAlbedo=mix(surfaceAlbedo,vergeDetail,stripWeight*mix(.52,.78,smallScale));
  }
`;
