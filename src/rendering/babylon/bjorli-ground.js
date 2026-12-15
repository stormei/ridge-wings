// WGSL counterpart of scenery/terrain/terrain-surface-detail.js. Coordinates
// are local metres, with +Z south. Keep relief fixed to the ground in flight.
export const groundMaps=['mask','color','grass','gravel','normal','arm'];
export const groundFunctions=groundMaps.map(name=>
 `var field_${name}Sampler:sampler;var field_${name}:texture_2d<f32>;`
).join('\n')+`
fn groundHash(p:vec2f)->f32{
 var q=fract(p*vec2f(.1031,.11369));
 q+=vec2f(dot(q,q.yx+vec2f(19.19,23.47)));
 return fract(q.x*q.y*(q.x+q.y));
}
fn groundNoise(p:vec2f)->f32{
 let i=floor(p);
 let f=smoothstep(vec2f(0.),vec2f(1.),fract(p));
 return mix(mix(groundHash(i),groundHash(i+vec2f(1.,0.)),f.x),
            mix(groundHash(i+vec2f(0.,1.)),groundHash(i+1.),f.x),f.y);
}
`;

export const elevationWGSL=`
 let field=uniforms.elevationBox;
 let elevUV=(ground-field.xy)/field.zw;
 let grid=vec2f(textureDimensions(fieldSlope));
 let elevNormal=textureSample(fieldSlope,fieldSlopeSampler,(clamp(elevUV,vec2f(0.),vec2f(1.))*(grid-1.)+.5)/grid).xyz*2.-1.;
 let border=.5-abs(elevUV-.5);
 let blendSlope=smoothstep(0.,.08,min(border.x,border.y))*uniforms.runwaySize.w;
 normalW=normalize(mix(normalW,normalize(elevNormal),blendSlope));
`;

export const groundWGSL=`
 let dist=length(scene.vEyePosition.xyz-fragmentInputs.vPositionW);
 let rock=smoothstep(.22,.65,1.-abs(normalW.y));
 let width=abs(localStrip.x);
 let verge=smoothstep(8.,13.,width)*(1.-smoothstep(42.,52.,width))*(1.-smoothstep(410.,435.,abs(localStrip.y)));
 let detail=1.-smoothstep(120.,650.,dist);
 let uv=ground*.5;
 let medium=mat2x2f(.83,-.55,.55,.83)*ground*.065+vec2f(.37,.19);
 let dx=dpdx(uv);
 let dy=dpdy(uv);
 let mx=dpdx(medium);
 let my=dpdy(medium);
 var bump=vec2f(0.);
 var arm=vec3f(1.,.97,0.);
 // All local blends end by 1800 m except the runway verge, which
 // depends on ground coordinates. Gradients stay outside the branch
 // so neighbouring pixels on the boundary use the same texture LOD.
 let maskDx=dpdx(ground/3200.+.5);
 let maskDy=dpdy(ground/3200.+.5);
 var grass=0.;
 var groundHeight=0.;
 var scan=0.;
 if(dist<1800.||verge!=0.){
  let lowland=1.-smoothstep(300.,500.,fragmentInputs.vPositionW.y);
  let localRange=1.-smoothstep(1100.,1900.,length(ground));
  let maskUV=ground/3200.+.5;
  let edge=.5-abs(maskUV-.5);
  let coverage=smoothstep(0.,.045,min(edge.x,edge.y));
  let land=textureSampleGrad(field_mask,field_maskSampler,maskUV,maskDx,maskDy)*coverage;
  let parcel=land.b-coverage*(128./255.);
  surfaceAlbedo*=1.+parcel*.16*(1.-smoothstep(550.,1400.,dist));
  let season=lowland*localRange*(1.-smoothstep(750.,1800.,dist))*(1.-rock)*(1.-land.a);
  // Evaluate procedural detail only where the original blend has weight.
  var macroGround=0.;
  if(season!=0.||verge!=0.){macroGround=groundNoise(ground*.065)*.6+groundNoise(ground*.014)*.4;}
  let weights=vec3f(.2126,.7152,.0722);
  let photoLuma=dot(surfaceAlbedo,weights);
  let woodland=vec3f(.057,.071,.033)*mix(.75,1.3,macroGround)*clamp(photoLuma*3.,.65,1.4);
  let meadow=vec3f(.12,.15,.065)*mix(.82,1.2,macroGround);
  surfaceAlbedo=mix(surfaceAlbedo,woodland,land.r*season*.78);
  surfaceAlbedo=mix(surfaceAlbedo,meadow,land.g*season*.5);
  grass=(1.-rock)*smoothstep(-.015,.075,surfaceAlbedo.g-(surfaceAlbedo.r+surfaceAlbedo.b)*.5);
  var coarse=0.;
  if(detail!=0.){coarse=groundNoise(ground*.7)-.5;}
  groundHeight=coarse*mix(.009,.034,rock)*detail;
  surfaceAlbedo*=(1.+coarse*.13*detail)*mix(vec3f(1.),vec3f(.98,1.015,.97),grass*detail);

  let delta=ground-vec2f(230.8,233.1);
  let apronLocal=mat2x2f(-.85793,.51376,-.51376,-.85793)*delta;
  let apron=all(apronLocal>=vec2f(-48.,-12.))&&all(apronLocal<=vec2f(35.,89.));
  let turf=mix(vec3f(.075,.105,.033),vec3f(.16,.195,.078),macroGround);
  let allow=select(1.-land.a,0.,apron);
  surfaceAlbedo=mix(surfaceAlbedo,turf,verge*allow*.64);
  let bare=(1.-max(land.r,land.g))*coverage*smoothstep(.11,.3,photoLuma)*(1.-smoothstep(350.,600.,length(delta)));
  scan=max(max(grass,verge),max(land.r*.8,bare*.85))*allow*(1.-smoothstep(250.,1100.,dist))
          *(1.-smoothstep(.5,2.,footprint))*(1.-smoothstep(.2,.4,rock))*uniforms.forestSun.w;
  if(scan>.001){
   var paint=vec3f(0.);
   if(verge>.1){
    let grain=(textureSampleGrad(field_grass,field_grassSampler,uv,dx,dy).rgb);
    paint=surfaceAlbedo*clamp(dot(grain,weights)/.12,.65,1.45);
   }else if(max(max(land.r,land.g),max(grass,verge))>.1){
    let near=(textureSampleGrad(field_color,field_colorSampler,uv,dx,dy).rgb);
    let far=(textureSampleGrad(field_color,field_colorSampler,medium,mx,my).rgb);
    paint=mix(near,far,smoothstep(.25,1.2,footprint))*mix(vec3f(.78,.81,.71),vec3f(.53,.72,.40),max(land.g,verge));
   }else{
    paint=(textureSampleGrad(field_gravel,field_gravelSampler,uv*.7,dx*.7,dy*.7).rgb)*.82;
   }
   surfaceAlbedo*=mix(1.,clamp(dot(paint,weights)*3.2,.5,1.5),scan*.65);
   surfaceAlbedo=mix(surfaceAlbedo,paint*.95,scan*.86);
   if(dist<75.){
    bump=(textureSampleGrad(field_normal,field_normalSampler,uv,dx,dy).xy*2.-1.)*(1.-verge)*(1.-smoothstep(45.,75.,dist));
    arm=textureSampleGrad(field_arm,field_armSampler,uv,dx,dy).rgb;
    surfaceAlbedo*=mix(1.,mix(.8,1.,arm.r),scan);
   }
  }
 }
 let green=surfaceAlbedo.g-max(surfaceAlbedo.r,surfaceAlbedo.b);
 let cover=smoothstep(.006,.052,green)*(1.-rock)*(1.-smoothstep(.13,.31,surfaceAlbedo.g));
 let fade=smoothstep(1400.,4400.,dist)*(1.-smoothstep(15000.,26000.,dist));
 let filterAmount=1.-smoothstep(5.,24.,footprint);
 let relief=textureSample(crownRelief,crownReliefSampler,ground/624.).rgb;
 let shade=dot(relief.rg-.5,uniforms.forestSun.xz)*1.2+(relief.b-.38)*.63;
 surfaceAlbedo*=1.+shade*cover*smoothstep(650.,2700.,dist)*filterAmount;
 var ridges=0.;
 if(cover*fade*filterAmount!=0.){ridges=(groundNoise(ground*.029)-.5)*.65+(groundNoise(ground*.073+vec2f(17.3,83.1))-.5)*.35;}
 groundHeight+=ridges*3.2*fade*filterAmount*cover;
 surfaceAlbedo*=1.+(ridges*.52-.12)*cover*fade*filterAmount;
 let r1=cross(dpdy(fragmentInputs.vPositionW),normalW);
 let r2=cross(normalW,dpdx(fragmentInputs.vPositionW));
 let det=dot(dpdx(fragmentInputs.vPositionW),r1);
 let gradient=sign(det)*(dpdx(groundHeight)*r1+dpdy(groundHeight)*r2)*mix(1.,max(.08,cover),fade);
 normalW=normalize(normalW+vec3f(bump.x,0.,bump.y)*scan*.3);
 normalW=normalize((abs(det)+1e-8)*normalW-gradient);
`;

// Apply the photo grade once to the lit colour before Babylon's fog pass.
export const groundGrade=`
 let fogDepth=1./fragmentInputs.position.w;
 let grade=smoothstep(2500.,18000.,fogDepth);
 var landRGB=pow(max(finalColor.rgb,vec3f(0.)),vec3f(1.015));
 let luma=dot(landRGB,vec3f(.2126,.7152,.0722));
 landRGB=max(mix(vec3f(luma),landRGB,mix(1.045,1.015,grade)),vec3f(0.));
 landRGB*=mix(mix(.98,1.045,smoothstep(.04,.55,luma)),1.,grade);
 landRGB*=mix(vec3f(1.015,1.,.99),vec3f(1.),grade);
 let haze=fogDepth*uniforms.terrainFog.w*25000.;
 let amount=smoothstep(3200.,32000.,haze)*uniforms.runwaySize.z;
 landRGB=mix(landRGB,vec3f(dot(landRGB,vec3f(.2126,.7152,.0722))),amount*.14);
 landRGB=mix(landRGB,uniforms.terrainFog.rgb,amount*.14);
 let horizon=saturate((haze-4200.)/22000.)*uniforms.runwaySize.z;
 let cool=uniforms.terrainFog.rgb*vec3f(.56,.68,.9);
 let farColor=mix(vec3f(.7*dot(landRGB,vec3f(.2126,.7152,.0722))),cool,.94);
 // Preserve the blue skylight on steep, shaded slopes.
 landRGB*=mix(vec3f(1.),vec3f(1.035,1.052,1.21),1.-smoothstep(.05,.85,dot(normalW,uniforms.forestSun.xyz)));
 let opticalDepth=fogDepth*uniforms.terrainFog.w*1.22;
 let attenuated=mix(landRGB,farColor,horizon*.82);
 finalColor=vec4f(mix(uniforms.terrainFog.rgb,attenuated,exp(-opticalDepth*opticalDepth)),finalColor.a);
`;
