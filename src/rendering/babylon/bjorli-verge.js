import {terrainDetailEnabled,cutStripWGSL} from './terrain-mosaic.js';
// The mapped strip supplies a local metre frame. These are inferred mowing
// patterns and exposed aggregate, not surveyed tracks or extra geometry.
// Fade fine detail by projected footprint before it can alias at low angles.
export const vergeDetailWGSL=`
  // Unsigned distance outside the paved rectangle. Wrap gravel around
  // the threshold corners without extending the two side bands forever.
  let outsideStrip=max(abs(localStrip)-uniforms.runwaySize.xy,vec2f(0.));
  let shoulder=length(outsideStrip);
  let stripWeight=allow*uniforms.runwaySize.w*smoothstep(.08,.45,shoulder)*
    (1.-smoothstep(29.,42.,shoulder))*(1.-smoothstep(428.,449.,abs(localStrip.y)))*
    (1.-smoothstep(320.,750.,dist))*(1.-smoothstep(1.75,5.5,footprint));
  if(stripWeight>.001){
${terrainDetailEnabled?cutStripWGSL:`   let cuts=groundNoise(localStrip*vec2f(.57,.047));
   let worn=groundNoise(localStrip*vec2f(1.2,.21));
   let scatter=groundNoise(ground*2.38+vec2f(cuts,worn))-.5;
   let fringe=shoulder+1.22*(worn-.5)+.87*(cuts-.5)+scatter*(1.-smoothstep(.10,.5,footprint));
   let grassEdge=smoothstep(.34,2.3,fringe);
   let smallScale=1.-smoothstep(.07,.48,footprint);
   let flecks=(groundNoise(ground*4.7)-.5)*smallScale;
   let lane=sin(localStrip.x*.97+.6*(macroGround-.5));
   let rows=lane*.059*(1.-smoothstep(.28,1.2,footprint));
   let straw=smoothstep(.25,.75,cuts*.6+worn*.4+flecks*.24);
   let sod=mix(vec3f(.062,.099,.029),vec3f(.224,.198,.088),straw)*
    (1.+rows+.40*flecks);
   let grit=vec3f(.193,.161,.113)*(.74+.49*worn+.6*flecks);
   let fines=mix(vec3f(.104,.079,.049),sod,.36+.38*worn);
   let vergeDetail=mix(mix(grit,fines,smoothstep(.13,1.28,fringe)),sod,grassEdge);
   groundHeight+=stripWeight*smallScale*(.018*grassEdge+.009*flecks);
   surfaceAlbedo=mix(surfaceAlbedo,vergeDetail,stripWeight*mix(.52,.78,smallScale));
   // Continue the colour and mottling of the 3D tufts after individual
   // blade masks become smaller than a pixel. Along-track boundaries
   // follow the grass rather than the ends of the 25 m geometry draws.
   let pasturePatch=groundNoise(ground*.24+vec2f(13.4,8.7));
   let turfEdge=shoulder+3.2*(pasturePatch-.5)+1.3*(cuts-.5);
   let turfBand=grassEdge*(1.-smoothstep(10.,24.,turfEdge));
   let crossover=dist+24.*(pasturePatch-.5);
   let horizon=.42+.58*smoothstep(4.,47.,crossover);
   let farTurf=1.-smoothstep(156.,390.,crossover);
   let fineGrass=groundNoise(ground*1.7+pasturePatch)-.5;
   let thatch=clamp(.47*pasturePatch+.32*worn+.21*cuts+.16*flecks,0.,1.);
   let tufts=mix(vec3f(.041,.078,.018),vec3f(.143,.157,.045),thatch);
   let bladeTone=tufts*(.94+.12*lane+.46*fineGrass*(1.-smoothstep(.24,.8,footprint)));
   surfaceAlbedo=mix(surfaceAlbedo,bladeTone,.78*stripWeight*turfBand*horizon*farTurf);
   groundHeight+=.024*stripWeight*turfBand*horizon*farTurf*(pasturePatch-.5);`}
  }
`;
