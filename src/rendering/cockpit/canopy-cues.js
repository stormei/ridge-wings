import {Vector2,Vector3,Vector4,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {FlightMaterial} from '../../aircraft/gltf-materials.js';
import { canopyParallaxGLSL } from './canopy-parallax.js';
import { canopyWearGLSL } from './canopy-wear.js';
import { panelReflectionGLSL } from './panel-reflection-shader.js';

// Thin acrylic with a bounded reflection/transmission budget. Local reflected
// geometry remains a depth-capture approximation, not a full ray tracer.
export function createCanopyCues({roughness,perimeter,skyReflection,closedShell,worldToAircraft,staticCockpit=false,transmission=null,nativeCanopyUv=false,scratchStrength=1,dirtStrength=1,bodyAbsorption=0,opticalWearDepth=0,panelMaterialFilter=0,thinSheetReflection=false,panelDetailOnly=false}){
 const sunDirection=new Vector3(0,1,0);
 const material=new FlightMaterial({surface:'coated',transmission:1,roughness:.07,
  name:'LightweightInteriorAcrylic',transparent:true,depthTest:true,depthWrite:false,
  side:closedShell?Mesh.FRONTSIDE:Mesh.DOUBLESIDE,forceSinglePass:true,toneMapped:false,
  uniforms:{uRoughness:{value:roughness},uPerimeter:{value:perimeter},uSky:{value:skyReflection},uCockpit:{value:skyReflection},uStaticCockpit:{value:0},uWorldToAircraft:{value:worldToAircraft??Matrix.Identity()},uSunDirection:{value:sunDirection},uProbeWorldPosition:{value:new Vector3()},uCaptureEye:{value:new Vector3()},uCockpitBoxMin:{value:new Vector3(-1,-1,-1)},uCockpitBoxMax:{value:new Vector3(1,1,1)}},
  vertexShader:`
   ${nativeCanopyUv?'attribute float canopyEdgeDistance; varying float vCanopyEdgeDistance;':''}
   varying vec2 vUv; varying vec3 vEyeOffset,vNormal;
   void main(){vUv=uv;vec4 eye=modelViewMatrix*vec4(position,1.0);
    vEyeOffset=transpose(mat3(viewMatrix))*eye.xyz;
    ${nativeCanopyUv?'vCanopyEdgeDistance=canopyEdgeDistance;':''}
    vNormal=normalize(transpose(mat3(viewMatrix))*normalMatrix*normal);
    gl_Position=projectionMatrix*eye;}
  `,
  fragmentShader:`
   ${nativeCanopyUv?'varying float vCanopyEdgeDistance;':''}
   uniform float uRain,uRainTime,uCockpitDepthTrial,uDirectSun,uNativeCanopyUv,uScratchStrength,uDirtStrength,uBodyAbsorption,uOpticalWearDepth,uThinSheetReflection;uniform vec3 uRainAirflow;
   uniform sampler2D uRainScene,uRainDepth;uniform vec2 uRainViewport;uniform bool uRainTransmission;
   uniform sampler2D uRoughness,uPerimeter;uniform samplerCube uSky,uSkyPrevious,uCockpit,uCockpitDepth;uniform float uSkyBlend;uniform vec3 uSunDirection;
   uniform mat3 uWorldToAircraft;uniform float uStaticCockpit;
   uniform vec3 uEyeFromProbe,uCaptureEye,uCockpitBoxMin,uCockpitBoxMax;
   ${canopyParallaxGLSL}
   ${panelReflectionGLSL}
   varying vec2 vUv;varying vec3 vEyeOffset,vNormal;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float dirtNoise(vec2 uv){
    vec2 i=floor(uv),f=fract(uv);f=f*f*(3.0-2.0*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
   }
   ${canopyWearGLSL}
   float smudge(vec2 uv,vec2 center,vec2 size){
    float envelope=1.0-smoothstep(.25,1.0,length((uv-center)/size));
    return envelope*smoothstep(.25,.8,dirtNoise(uv*370.0));
   }
   float rainHeight(vec2 uv,vec2 velocity){
    vec2 scale=vec2(60.0,78.0),grid=uv*scale,drift=velocity*scale;
    float speed=length(drift);vec2 along=speed>.0001?drift/speed:vec2(0.0,-1.0),across=vec2(-along.y,along.x);
    // Birth sites stay in UV space. Rotating the entire grid by the varying
    // surface flow creates discontinuous IDs and subpixel speckle artifacts.
    vec2 cell=floor(grid);
    float height=0.0;
    // Neighbours allow a bead to cross its birth-cell edge without clipping.
    for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
     vec2 id=cell+vec2(float(x),float(y));float seed=hash(id+73.0);
     float present=step(seed,uRain*.55),radius=mix(.055,.14,hash(id+51.0));
     // Size no longer pins most drops in place. Small beads also respond to
     // airflow; travel remains bounded so the neighbour lookup cannot clip.
     float mobile=mix(.60,1.0,smoothstep(.055,.14,radius));
     // Never derive phase from per-fragment surface flow: time amplifies its
     // spatial variation until a single bead breaks into stationary speckles.
     // Shared airspeed gives every pixel of a bead the same birth/death phase.
     float duration=mix(4.0,.75,smoothstep(0.0,55.0,length(uRainAirflow)));
     float age=fract(uRainTime/duration+hash(id+32.0));
     float life=smoothstep(0.0,.04,age)*(1.0-smoothstep(.94,1.0,age));
     float travel=age*1.7*mobile*smoothstep(0.0,.12,speed);
     vec2 center=id+.5+(vec2(hash(id+3.0),hash(id+17.0))-.5)*.5+along*travel;
     vec2 delta=grid-center;float side=dot(delta,across),lengthwise=dot(delta,along);
     vec2 bead=vec2(side,lengthwise)/vec2(radius,radius*(1.0+mobile*min(.8,speed*.35)));
     float dome=pow(max(0.0,1.0-dot(bead,bead)),1.5);
     // Thin fading wake behind larger moving drops; no full-screen wet film.
     float tailLength=max(.001,min(2.5,travel)),tailWidth=radius*.22;
     float tail=exp(-side*side/max(tailWidth*tailWidth,.00001))*
       smoothstep(-tailLength,-tailLength*.25,lengthwise)*(1.0-smoothstep(-radius,0.0,lengthwise));
     height=max(height,(dome+tail*.18*mobile)*present*life);
    }
    return height;
   }
   void main(){
    vec2 screenUV=gl_FragCoord.xy/max(uRainViewport,vec2(1.0));
    if(uRainTransmission&&gl_FragCoord.z>texture2D(uRainDepth,screenUV).r+.000002)discard;
    vec3 V=normalize(-vEyeOffset),N=normalize(vNormal),L=normalize(uSunDirection);
    if(dot(N,V)<0.0)N=-N;
    float grazing=pow(1.0-clamp(dot(N,V),0.0,1.0),3.0);
    float fresnel=acrylicFresnel(dot(N,V));
    float sunFacing=max(dot(-V,L),0.0);
    float reflectedSun=max(dot(reflect(-V,N),L),0.0);
    float lightCatch=.22+.78*pow(sunFacing,5.0);
    // No scratch atlas contribution: its long bright streaks looked artificial.
    float frameMask=texture2D(uPerimeter,vUv).r;
    float edge=pow(frameMask,6.0);
    ${nativeCanopyUv?`// The ASK21 previously had a black placeholder perimeter
    // map: its edge cue was always zero. Use measured shell boundaries instead.
    edge=max(edge,1.-smoothstep(.001,.016,vCanopyEdgeDistance));`:''}
    float rim=edge*(.025+mix(.075,.13,uCockpitDepthTrial)*grazing);
    // UV-anchored, irregular touch marks at the sides, never camera overlays.
    float prints=max(smudge(vUv,vec2(.095,.36),vec2(.023,.037)),
                     smudge(vUv,vec2(.655,.27),vec2(.018,.032)));
    // A few uneven cleaning/touch marks on the native ASK21 unwrap. Keep
    // the central forward sightline clear; these do not move with the camera.
    float nativePrints=max(smudge(vUv,vec2(.18,.43),vec2(.032,.048)),
                          smudge(vUv,vec2(.82,.39),vec2(.026,.042)));
    nativePrints=max(nativePrints,smudge(vUv,vec2(.69,.72),vec2(.038,.021))*.65);
    nativePrints=max(nativePrints,smudge(vUv,vec2(.41,.29),vec2(.025,.038))*.45);
    nativePrints=max(nativePrints,smudge(vUv,vec2(.62,.42),vec2(.032,.024))*.55);
    prints=max(prints,uNativeCanopyUv*nativePrints);
    float sideZone=1.0-smoothstep(.10,.19,min(abs(vUv.x-.02),abs(vUv.x-.72)));
    // The separate hatch UV island stays clean apart from its perimeter.
    sideZone*=1.0-smoothstep(.72,.74,vUv.x);
    // ASK21 uses a cylindrical surface unwrap, not the LS8 hatch atlas.
    float nativeEdge=1.-smoothstep(.025,.15,min(vUv.x,1.-vUv.x));
    nativeEdge=max(nativeEdge,(1.-smoothstep(.025,.10,min(vUv.y,1.-vUv.y)))*.65);
    sideZone=mix(sideZone,nativeEdge,uNativeCanopyUv);
    float dirtZone=max(sideZone,smoothstep(.35,.85,frameMask));
    float wearZone=mix(mix(.15,.38,uNativeCanopyUv),1.,dirtZone);
    vec2 cell=vUv*mix(530.,260.,uNativeCanopyUv),id=floor(cell),p=fract(cell)-.5;
    float seed=hash(id),radius=mix(.045,.13,hash(id+19.0));
    float aa=max(fwidth(cell.x),fwidth(cell.y));
    float speck=1.0-smoothstep(max(0.0,radius-aa),radius+aa,length(p));
    float resolved=1.0-smoothstep(.65,1.5,aa);
    float dust=speck*step(mix(.978,.935,uNativeCanopyUv),seed)*mix(dirtZone,wearZone,uCockpitDepthTrial)*resolved;
    float dirt=smoothstep(mix(.67,.57,uNativeCanopyUv),.9,dirtNoise(vUv*110.0))*mix(dirtZone,wearZone,uNativeCanopyUv);
    prints*=uDirtStrength;dust*=uDirtStrength;dirt*=uDirtStrength;
    float grime=(prints*mix(.035,.08,uCockpitDepthTrial)+dust*mix(.09,.11,uCockpitDepthTrial)+dirt*mix(.013,.036,uCockpitDepthTrial))*(.35+.65*lightCatch);
    // Wear changes optical surface normals/roughness, not painted white lines.
    // Derivative cotangent frame follows curved/mirrored authored UV islands.
    float microWear=polishingMark(vUv,82.,41.,mix(.20,.58,uNativeCanopyUv))+polishingMark(vUv,24.,107.,mix(.10,.34,uNativeCanopyUv))*.65+
     polishingMark(vUv,12.,213.,mix(.06,.18,uNativeCanopyUv))*.45;
    // Resolvable cleaning arcs, in addition to microscopic polishing wear.
    // Wider/longer marks survive normal cockpit viewing distances. Their
    // footprint is sparse, with no time-driven sparkle or full-screen film.
    float visibleWear=uNativeCanopyUv*(polishingMark(vUv,10.,337.,.28)+
     polishingMark(vUv,16.,411.,.18)*.55);
    microWear+=visibleWear*.65;
    microWear*=uScratchStrength;visibleWear*=uScratchStrength;
    float surfaceRoughness=clamp(.018+uBodyAbsorption*1.5+prints*.12+dirt*mix(.035,.075,uNativeCanopyUv)+microWear*mix(.045,.065,uNativeCanopyUv),.018,.18);
    vec3 dxGlass=dFdx(vEyeOffset),dyGlass=dFdy(vEyeOffset);
    vec3 rx=cross(dyGlass,N),ry=cross(N,dxGlass);
    vec3 tangent=rx*dFdx(vUv).x+ry*dFdy(vUv).x;
    vec3 bitangent=rx*dFdx(vUv).y+ry*dFdy(vUv).y;
    float frameScale=inversesqrt(max(max(dot(tangent,tangent),dot(bitangent,bitangent)),1e-20));
    vec2 wearSlope=vec2(dFdx(microWear),dFdy(microWear));
    // Subpixel wear fades in polishingMark; tightly bound normal deviations.
    if(uOpticalWearDepth>0.){
     // Physical-height bump gradient in world metres. The old approximation
     // mixed screen-X/Y height derivatives with UV tangent axes, so changing
     // the head angle changed the apparent scratch-normal direction/strength.
     float opticalDet=dot(dxGlass,rx),wearHeight=microWear*uOpticalWearDepth;
     vec3 opticalGradient=sign(opticalDet)*(rx*dFdx(wearHeight)+ry*dFdy(wearHeight));
     vec3 deviation=opticalGradient/max(abs(opticalDet),1e-12);
     deviation-=N*dot(deviation,N);
     deviation*=min(1.,.006/max(length(deviation),1e-12));
     N=normalize(N-uCockpitDepthTrial*deviation);
    }else N=normalize(N-uCockpitDepthTrial*.012*frameScale*(tangent*clamp(wearSlope.x,-1.,1.)+bitangent*clamp(wearSlope.y,-1.,1.)));
    fresnel=acrylicFresnel(dot(N,V));
    reflectedSun=max(dot(reflect(-V,N),L),0.0);
    float glint=(pow(reflectedSun,1200.0)*.18+pow(reflectedSun,100.0)*.012)*uDirectSun;
    ${thinSheetReflection?'glint+=pow(reflectedSun,180.)*.042*uDirectSun;':''}
    // Reuse the broad sky cube and depth-projected cockpit capture.
    vec3 R=reflect(-V,N);
    // Reflect the actual environment at normal incidence too. Schlick's
    // acrylic response replaces a purely artistic, sky-only edge glow.
    // Unresolved inner/outer interfaces of a thin, nearly non-absorbing
    // acrylic sheet: R_eff=2R/(1+R), including internal bounces. It remains
    // ONE budget shared by cockpit and environment, never two blended shells.
    float sheetFresnel=mix(fresnel,2.*fresnel/(1.+fresnel),uThinSheetReflection);
    float reflectionWeight=min(.60,sheetFresnel)*mix(.45,1.,uCockpitDepthTrial);
    float skyAlpha=mix(.035*grazing*smoothstep(.04,.30,R.y),reflectionWeight,uCockpitDepthTrial);
    // This probe is only 128px and refreshes every 1.5 seconds. Reflecting its
    // Fixed filtering retains soft cloud structure without derivative-driven
    // swimming. Crossfade completed snapshots instead of popping every 1.5s.
    float skyMip=mix(2.,1.5+surfaceRoughness*8.,uCockpitDepthTrial);
    vec3 skyNow=textureCubeLodEXT(uSky,R,skyMip).rgb;
    vec3 skyBefore=textureCubeLodEXT(uSkyPrevious,R,skyMip).rgb;
    vec3 sky=max(mix(skyBefore,skyNow,uSkyBlend),vec3(0.0));
    vec3 cockpit=vec3(0.0);float cockpitAlpha=0.0;
    if(uPanelReady>.5&&uCockpitDepthTrial>.5){
     vec3 origin=uWorldToAircraft*(vEyeOffset+uEyeFromProbe)+uCaptureEye;
     vec4 panel=panelReflection(origin,normalize(uWorldToAircraft*R),surfaceRoughness);
     // The panel is a stable local reflection: retain readable gauge detail
     // instead of applying the deliberately subdued sky-probe multiplier.
     if(uPanelDetailOnly>.5){
      // A front depth image cannot reliably occlude reflected sky on a curved
      // canopy. Use only positive detail radiance, never its broad alpha mask
      // as a dashboard-shaped transmission/sky cutout.
      sky+=panel.rgb*panel.a*.45;
      skyAlpha=reflectionWeight;
     }else{
      cockpit=panel.rgb;cockpitAlpha=reflectionWeight*panel.a;
      skyAlpha=reflectionWeight*(1.-panel.a);
     }
    }
    // The single-eye cockpit depth cube cannot reconstruct surfaces hidden
    // from its capture point. On a curved canopy it produces stretched dark
    // silhouettes and discontinuities. Keep it only in the legacy comparison;
    // the improved finish uses the actual environment, not guessed near-field
    // geometry. A future local reflection solution must pass this visual test.
    if(uStaticCockpit>.5&&uCockpitDepthTrial<.5){
     vec3 local=normalize(uWorldToAircraft*R);
     vec3 localPosition=uWorldToAircraft*(vEyeOffset+uEyeFromProbe)+uCaptureEye;
     vec4 projected=cockpitDepthLookup(uCockpitDepth,localPosition,local,uCaptureEye,uCockpitBoxMin,uCockpitBoxMax);
     local=projected.w>0.0?projected.xyz:local;
     // Native Three cube captured in aircraft-local coordinates. Transparent
     // empty space replaces the legacy map's guessed white-background mask.
     vec4 captured=textureCube(uCockpit,local,2.0);
     float occupied=clamp(captured.a,0.0,1.0);
     cockpit=captured.rgb/max(occupied,.001);
     // A reflected object changes reflected radiance, not the opacity of the
     // glass. Previously the cockpit mask added its own stronger opacity:
     // dark coaming became an oversized shadow/sticker on the landscape.
     // Split ONE Fresnel budget between environment and cockpit instead.
     float cockpitCoverage=occupied*projected.w;
     cockpitAlpha=mix(.045+.105*grazing,reflectionWeight,uCockpitDepthTrial)*cockpitCoverage;
     skyAlpha=mix(skyAlpha,reflectionWeight*(1.-cockpitCoverage),uCockpitDepthTrial);
    }
    // Project aircraft-relative airflow and gravity onto the actual glass.
    // Recover UV tangents from the surface Jacobian, including mirrored islands.
    float rainAlpha=0.0;vec3 rainColor=vec3(0.0);
    if(uRain>.001){
     vec3 dx=dFdx(vEyeOffset),dy=dFdy(vEyeOffset);vec2 ux=dFdx(vUv),uy=dFdy(vUv);
     float det=ux.x*uy.y-ux.y*uy.x;vec2 uvFlow=vec2(0.0);
     if(abs(det)>1e-12){
      vec3 U=(dx*uy.y-dy*ux.y)/det,W=(dy*ux.x-dx*uy.x)/det;
      float airspeed=length(uRainAirflow);
      vec3 drive=uRainAirflow*min(.002,airspeed*.000035)+vec3(0.0,-.008,0.0);
      drive-=N*dot(drive,N);
      float uu=dot(U,U),uw=dot(U,W),ww=dot(W,W),metric=uu*ww-uw*uw;
      if(metric>1e-12)uvFlow=vec2(dot(drive,U)*ww-dot(drive,W)*uw,dot(drive,W)*uu-dot(drive,U)*uw)/metric;
      uvFlow*=min(1.0,.018/max(length(uvFlow),.0001));
     }
     float height=rainHeight(vUv,uvFlow);
     vec2 slope=vec2(dFdx(height),dFdy(height));
     float coverage=smoothstep(.015,.13,height);
     vec2 bend=clamp(slope*16.0,vec2(-3.0),vec2(3.0))/max(uRainViewport,vec2(1.0));
     vec2 refractedUV=clamp(screenUV+bend,vec2(.001),vec2(.999));
     if(uRainTransmission&&texture2D(uRainDepth,refractedUV).r<gl_FragCoord.z)refractedUV=screenUV;
     vec3 transmitted=uRainTransmission?texture2D(uRainScene,refractedUV).rgb:vec3(.4,.5,.6);
     vec3 waterNormal=normalize(vec3(-slope*5.0,1.0));
     vec3 viewLight=normalize(mat3(viewMatrix)*L);
     float sparkle=pow(max(dot(waterNormal,normalize(viewLight+vec3(0.0,0.0,1.0))),0.0),70.0)*.20;
     float lip=clamp(length(slope)*2.0,0.0,.16);
     float edgeLight=clamp(dot(slope,vec2(-.5,.85))*1.8,-.10,.14);
     rainColor=max(vec3(0.0),transmitted*(1.0-lip)+vec3(.85,.93,1.0)*(lip*.5+sparkle+edgeLight));
     rainAlpha=coverage*.90;
    }
    // Forward scattering is confined to looking toward the sun, not a
    // permanent grey film. Surface-anchored mottling stays subtle and filtered.
    float solarVeil=uCockpitDepthTrial*clamp(uDirectSun,0.0,1.0)*pow(sunFacing,65.0)*.065;
    solarVeil*=.8+.2*dirtNoise(vUv*75.0);
    // Sparse short polishing marks fixed to the glass, not the screen. Fade
    // below pixel resolution to avoid sparkling/moire during head movement.
    // A faint sun-directed scatter accompanies scratches, no constant ink.
    float scratches=uCockpitDepthTrial*uDirectSun*pow(sunFacing,45.)*.045*microWear*wearZone;
    scratches+=uNativeCanopyUv*uCockpitDepthTrial*microWear*wearZone*
     (uDirectSun*(pow(reflectedSun,60.)*.10+pow(sunFacing,24.)*.11)+grazing*.016+.004);
    scratches+=uCockpitDepthTrial*visibleWear*mix(.45,1.,dirtZone)*
     (.09+grazing*.04+uDirectSun*(pow(sunFacing,12.)*.14+pow(reflectedSun,24.)*.10));
    // Local dirt/dust broadens the sun catch. No time modulation: it only
    // changes with the real light/view angle and remains fixed to the acrylic.
    float dirtySunScatter=uNativeCanopyUv*uCockpitDepthTrial*clamp(uDirectSun,0.,1.)*
     (pow(sunFacing,18.)*.10+pow(reflectedSun,40.)*.065)*clamp(dirt*.8+dust*2.+prints,0.,1.);
    // Thickness/edge absorption appears only beside the actual perimeter.
    // No global grey veil and no screen-space vignette.
    float edgeAbsorption=uNativeCanopyUv*uCockpitDepthTrial*edge*(.02+.035*grazing);
    // Optional restrained acrylic absorption: a nearly clear forward view,
    // slightly longer optical path at the curved sides. No animated film.
    float bodyAbsorption=uBodyAbsorption*uCockpitDepthTrial*(1.+2.*grazing+edge);
    float cueAlpha=rim+glint+grime+solarVeil+scratches+dirtySunScatter+edgeAbsorption+bodyAbsorption;
    float total=cueAlpha+skyAlpha+cockpitAlpha;
    float baseAlpha=min(.65,total),alpha=rainAlpha+(1.0-rainAlpha)*baseAlpha;
    if(alpha<.0005)discard;
    // Normal-incidence clean glass remains clear; combine in linear HDR.
    vec3 cues=vec3(.82,.84,.85)*rim+vec3(.12,.16,.17)*edgeAbsorption+vec3(1.8,1.63,1.35)*glint+vec3(.48,.46,.40)*grime+vec3(1.25,1.18,1.05)*(solarVeil+scratches+dirtySunScatter)+vec3(.08,.075,.065)*bodyAbsorption;
    vec3 baseColor=(cues+sky*skyAlpha+cockpit*cockpitAlpha)/max(total,.0001);
    gl_FragColor=vec4((rainColor*rainAlpha+baseColor*baseAlpha*(1.0-rainAlpha))/max(alpha,.0001),alpha);
   }
  `
 });
 // Keep sub-millimetre surface derivatives and cockpit reflection rays precise
 // even when the aircraft is tens of kilometres from the scene origin.
 material.uniforms.uEyeFromProbe={value:new Vector3()};
 material.onBeforeRender=(_renderer,_scene,camera)=>{
  const m=camera.matrixWorld.elements,p=material.uniforms.uProbeWorldPosition.value;
  material.uniforms.uEyeFromProbe.value.set(m[12]-p.x,m[13]-p.y,m[14]-p.z);
 };
 material.userData.sunDirection=sunDirection;
 material.uniforms.uSkyPrevious={value:skyReflection};material.uniforms.uSkyBlend={value:1};
 material.uniforms.uCockpitDepthTrial={value:0};material.uniforms.uDirectSun={value:1};
 material.uniforms.uNativeCanopyUv={value:nativeCanopyUv?1:0};
 material.uniforms.uScratchStrength={value:Clamp(scratchStrength,0,1)};
 material.uniforms.uDirtStrength={value:Clamp(dirtStrength,0,1)};
 material.uniforms.uBodyAbsorption={value:Clamp(bodyAbsorption,0,.01)};
 material.uniforms.uOpticalWearDepth={value:Clamp(opticalWearDepth,0,.000005)};
 material.uniforms.uPanelMaterialFilter={value:Clamp(panelMaterialFilter,0,1)};
 material.uniforms.uThinSheetReflection={value:thinSheetReflection?1:0};
 material.uniforms.uPanelDetailOnly={value:panelDetailOnly?1:0};
 material.uniforms.uRainScene={value:transmission?.color??null};material.uniforms.uRainDepth={value:transmission?.depth??null};material.uniforms.uRainViewport={value:transmission?.size??new Vector2(1,1)};material.uniforms.uRainTransmission={value:!!transmission};
 material.uniforms.uRain={value:0};material.uniforms.uRainTime={value:0};material.uniforms.uRainAirflow={value:new Vector3()};
 material.uniforms.uCockpitDepth={value:skyReflection};
 material.uniforms.uPanelReflection={value:null};material.uniforms.uAircraftToPanel={value:Matrix.Identity()};
 material.uniforms.uPanelRect={value:new Vector4()};material.uniforms.uPanelPlane={value:0};material.uniforms.uPanelReady={value:0};
 material.uniforms.uPanelDepth={value:null};material.uniforms.uPanelDepthRange={value:new Vector3()};
 material.userData.acceptsCockpitCapture=staticCockpit;
 return material;
}
