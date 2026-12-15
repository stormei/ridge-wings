// The orthophoto supplies the broad colour. Vertical faces need detail in metres
// along the face, especially where a single aerial pixel spans several metres of rock.
export function applyTrollveggenCliffs(shader,rock,ready,active,crestTile){
 shader.uniforms.cliffRock={value:rock};
 shader.uniforms.cliffReady=ready;
 shader.uniforms.cliffPass=active;
 shader.fragmentShader='uniform sampler2D cliffRock;uniform float cliffReady,cliffPass;\n'+shader.fragmentShader;
 shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  vec3 wallNormal=normalize(cross(dFdx(landingGround),dFdy(landingGround)));
  float up=abs(wallNormal.y);
  vec2 atlasUv=(landingGround.xz-valleyBounds0.xy)/valleyBounds0.zw;
  vec2 border=min(atlasUv,1.-atlasUv)*valleyBounds0.zw;
  float steep=1.-smoothstep(.34,.72,mix(up,clamp(landingSlope,0.,1.),.65));
  float cliffWeight=cliffReady*cliffPass*steep*smoothstep(0.,100.,min(border.x,border.y));
  ${crestTile?`
  // Survey raster coordinates (north down). The diagonal smear is confined
  // to the exposed slab below the crest. Feather the repair across its edges.
  vec2 surveyUv=(landingGround.xz-crestBounds.xy)/vec2(crestBounds.z,-crestBounds.w);
  vec2 cell=vec2(surveyUv.x,1.-surveyUv.y)*vec2(textureSize(crestDtm,0));
  vec2 along=normalize(vec2(-34.,81.));
  vec2 offset=cell-vec2(1039.,1118.);
  vec2 extent=vec2(dot(offset,along)/85.,dot(offset,vec2(-along.y,along.x))/29.);
  float slabMask=(1.-smoothstep(.57,1.,length(extent)))*(1.-smoothstep(.16,.38,up))
   *smoothstep(.35,.68,abs(wallNormal.x));
  cliffWeight=max(cliffWeight,cliffPass*cliffReady*slabMask);
  `:''}
  float shadedWall=0.;
  vec3 rockRelief=vec3(0.);
  if(cliffWeight>.001){
   vec2 uv=vec2(atlasUv.x,1.-atlasUv.y);
   // A roughly 35 m photograph footprint removes stretched ribbons of grass.
   vec4 broad=textureLod(valleyPhoto0,uv,4.);
   // An up-facing ledge still has useful photographic detail. Suppress
   // that detail progressively as the aerial footprint becomes edge-on.
   float stretch=1.-smoothstep(.06,.45,up);
   vec3 regional=mix(diffuseColor.rgb,broad.rgb,broad.a*mix(.24,1.,stretch));
   vec3 luma=vec3(.2126,.7152,.0722);
   float brightness=dot(regional,luma);
   vec2 weights=pow(abs(wallNormal.xz),vec2(2.));
   float side=weights.x/max(weights.x+weights.y,.00001);
   vec2 zy=landingGround.zy,xy=landingGround.xy;
   vec3 rockXY=texture2D(cliffRock,xy/46.).rgb;
   vec3 rockZY=texture2D(cliffRock,zy/46.).rgb;
   vec3 slab=mix(rockXY,rockZY,side);
   // Red stores linear luminance relative to the median scanned rock.
   float detail=clamp(pow(max(.03,slab.r)*2.,.68),.62,1.48);
   vec2 slopeXY=rockXY.gb*2.-1.,slopeZY=rockZY.gb*2.-1.;
   rockRelief=mix(vec3(slopeXY,0.),vec3(0.,slopeZY.y,slopeZY.x),side)
    *cliffWeight*.42*(1.-smoothstep(1200.,2200.,length(vViewPosition)));
   // Deep shade already present in the photo is partly illumination, not dark rock.
   float farSide=smoothstep(.46,.57,atlasUv.x);
   shadedWall=farSide*cliffWeight*(1.-smoothstep(.015,.085,brightness));
   float value=mix(brightness,max(brightness,.049),farSide);
   ${crestTile?`
   // One wall-facing photograph spans this slab. Keep joints continuous across
   // survey triangles and feather out before the photograph reaches its border.
   if(slabMask>.0){
    vec2 faceUv=vec2(.5+dot(offset,along)/184.,.5+(landingGround.y-1510.)/470.);
    vec2 margin=min(faceUv,1.-faceUv);
    float coverage=slabMask*smoothstep(.01,.09,min(margin.x,margin.y));
    float faceTone=texture2D(cliffRock,clamp(faceUv,.005,.995)).a;
    float shade=clamp(dot(broad.rgb,luma),.065,.095);
    value=mix(value,shade*exp2((faceTone-.5)*3.8),coverage);
   }
   `:''}
   vec3 tint=mix(vec3(1.),clamp(regional/max(brightness,.006),.65,1.35),.38);
   diffuseColor.rgb=mix(diffuseColor.rgb,tint*value*detail,cliffWeight);
  }
 `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  ${crestTile?`
  // Near-vertical height-field normals inherit narrow downhill bands. Use
  // the measured mean plane only within this slab before adding rock relief.
  normal=normalize(mix(normal,mat3(viewMatrix)*normalize(vec3(.94,.04,.30)),
   .55*slabMask*cliffReady*cliffPass));
  `:''}
  vec3 reliefView=mat3(viewMatrix)*rockRelief;
  normal=normalize(normal+reliefView-normal*dot(reliefView,normal));
 `).replace('#include <aomap_fragment>',`#include <aomap_fragment>
  reflectedLight.indirectDiffuse*=1.+.35*shadedWall;
 `);
}
