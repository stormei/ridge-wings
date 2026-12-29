import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {cockpitSurface} from '../as33/display-surface.js';
import {geometryCentre} from '../as33/control-pose.js';

// All dimensions derive from the fitted lenses in the approved mesh.
// A curved gauge, the compass window and the AR coated screens each have a
// different surface response. The optical tint is independent of the case.
const covers={
 speed:      [.052,1.00,.071,true],
 mechanical: [.054,1.00,.066,true],
 vario:      [.083, .78,.027,true],
 compass:    [.066, .96,.072,false],
 LX9070:     [.092, .59,.012,false],
 ACD57:      [.099, .60,.012,false],
 CU34:       [.112, .59,.010,false]
};

export function makeMasterLens(mesh,id,reflection){
 const [roughness,reflectance,sag,round]=covers[id];
 const display=['LX9070','ACD57','CU34','vario'].includes(id);
 const geometry=mesh.geometry;
 const centre=geometryCentre(geometry);
 const {min,max}=geometry.boundingBox;
 const size=new Vector3(max.x-min.x,max.y-min.y,max.z-min.z);
 const m=cockpitSurface({
  name:'AS 33 Me · '+id+' optical cover',color:Color3.Black(),metalness:0,roughness,
  ior:1.52,specularIntensity:reflectance,envMap:reflection,
  envMapIntensity:display ? .80 : 1.24,side:Mesh.FRONTSIDE,depthWrite:false,transparent:true
 });
 m.specularColor.set(...(display?[.74,.86,1]:[.96,.985,1]));
 m.userData={meLens:{id,centre,size,round,sag,reflectance},instrumentGlass:true,navigationGlass:id==='LX9070',displayGlass:display?id:null};
 // Draw the dashboard after opaque needles, before the separately rendered canopy.
 mesh.renderOrder=3;
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{
   uMeCentre:{value:new Vector2(centre.x,centre.y)},
   uMeRadius:{value:new Vector2(size.x*.5,size.y*.5)},uMePower:{value:reflectance},
   uMeSag:{value:sag}
  });
  shader.vertexShader=`
   uniform vec2 uMeCentre,uMeRadius;
   varying vec2 vMeP;
   varying vec3 vMeAxisX,vMeAxisY;
  `+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vMeP=(position.xy-uMeCentre)/uMeRadius;
   vMeAxisX=normalize(normalMatrix*vec3(1.,0.,0.));
   vMeAxisY=normalize(normalMatrix*vec3(0.,1.,.157));
  `);
  shader.fragmentShader=`
   uniform float uMePower,uMeSag;
   uniform vec2 uMeRadius;
   varying vec2 vMeP;
   varying vec3 vMeAxisX,vMeAxisY;
  `+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec2 margin=(1.-abs(vMeP))*uMeRadius;
    float seat=${round?'(1.-length(vMeP))*uMeRadius.x':'min(margin.x,margin.y)'};
    vec2 slope=${round?'vMeP':'sign(vMeP)*(1.-smoothstep(vec2(.0),vec2(.0013),margin))'};
    float lip=1.-smoothstep(.00003,.00135,seat);
    // The marine-style window curves primarily around the compass card.
    vec2 crown=${id==='compass'?'vec2(1.48,.42)':'vec2(1.)'};
    vec2 p=vMeP*uMeRadius*1000.;
    float coating=sin(dot(p,vec2(.71,.24)))*cos(dot(p,vec2(-.058,.31)));
    vec2 curve=vMeP*uMeSag*crown+slope*lip*.255;
    curve+=vec2(coating,sin(.48*p.y-.16*p.x))*.00081;
    normal=normalize(normal+vMeAxisX*curve.x+vMeAxisY*curve.y);
    vec3 dx=dFdx(normal),dy=dFdy(normal);
    roughnessFactor+=.04*lip+.004*coating;
    roughnessFactor=sqrt(roughnessFactor*roughnessFactor+min(.028,.21*(dot(dx,dx)+dot(dy,dy))));
   `)
   .replace('#include <opaque_fragment>',`
    // Use full dielectric Fresnel on the rolled edge, with a weaker front
    // reflection on anti-glare glass. Preserve shadowing from the real bezel.
    float facingMe=clamp(dot(normal,geometryViewDir),0.,1.);
    float grazing=pow(1.-facingMe,5.);
    float gasket=exp(-max(0.,seat)/.00110);
    float lensAlpha=clamp(mix(.080*uMePower,1.,grazing)+.30*gasket,.01,.98);
    // Retain linear specular energy before the aircraft cubemap compositor.
    vec3 highlight=reflectedLight.directSpecular;
    // Bound a direct solar glint in HDR before the final scene-wide
    // exposure pass. The weaker AR treatment still shows the sky.
    float directPeak=max(highlight.r,max(highlight.g,highlight.b));
    highlight/=1.+directPeak/(.95*uMePower*uMePower);
    float ar=clamp((1.-uMePower)*2.3,0.,1.);
    vec3 film=mix(vec3(1.),mix(vec3(.89,.96,1.),vec3(1.,.91,.98),1.-facingMe),ar);
    vec3 reflected=reflectedLight.indirectSpecular*film;
    highlight*=film;
    // Interior shadow at the rim follows the viewing angle.
    lensAlpha+=.10*exp(-max(.0,seat)/.00185)*(1.-facingMe);
    vec3 glint=lip*lip*uMePower*(.009+reflected*.43)*vec3(.82,.91,1.);
    outgoingLight=(highlight+reflected+glint)/lensAlpha;
    #include <opaque_fragment>
    // The added cockpit reflection has now replaced the appropriate sky
    // rays. Keep the dimmest coatings clear while giving bright sun flecks
    // enough coverage to survive tone mapping and ordinary alpha blending.
    float peak=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b));
    float coverage=mix(lensAlpha,.63,smoothstep(.40,4.5,peak));
    gl_FragColor.rgb*=lensAlpha/coverage;
    gl_FragColor.a=coverage;
   `);
 };
 m.customProgramCacheKey=()=>id==='compass'?'me-compass-2':round?'me-gauge-dome-2':'me-window-2';
 return m;
}

export function makeMasterCanopy(source,reflection){
 const {r,g,b}=source.color;
 const m=cockpitSurface({name:source.name,color:new Color3(r,g,b),metalness:0,
  transmission:1,defines:{},attenuationColor:Color3.White(),attenuationDistance:Infinity,userData:{...source.userData,discusCanopy:true}});
 m.envMap=reflection;m.roughness=.028;m.thickness=.003;m.ior=1.49;
 m.side=Mesh.DOUBLESIDE;m.specularIntensity=.95;
 m.userData.interiorReflectionStrength=.55;
 // Replace more of the reflected sky with the captured sill and panel as
 // the sheet turns edge-on. Use a separate shader key from other aircraft.
 m.userData.meGrazingReflection=true;
 m.userData.meComposite=true;
 m.userData.pathMetres=m.thickness;
 m.specularColor.set(.92,.975,1.);
 m.envMapIntensity=1.17;
 // A slight optical variation in the moulded acrylic, attached to the
 // canopy rather than the camera. Keep the view through its centre clear.
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 vMeAcrylic;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n vMeAcrylic=position;');
  shader.fragmentShader='varying vec3 vMeAcrylic;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   float ripple=sin(dot(vMeAcrylic,vec3(21.,16.,6.)))*sin(dot(vMeAcrylic,vec3(-8.,4.,18.)));
   float edge=1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
   edge*=edge;
   roughnessFactor+=.006+.0035*ripple+.012*edge;
   // The small curvature ripple is strongest near the bond line.
   normal=normalize(normal+.00052*(.12+edge)*mat3(viewMatrix)*vec3(ripple,-ripple,.22*ripple));
  `).replace('#include <opaque_fragment>',`
   // Wispy arcs tied to the formed sheet. Sub-pixel marks fade out and
   // the broad forward view stays clear when looking away from sunlight.
   #if NUM_DIR_LIGHTS > 0
    vec3 eye=normalize(vViewPosition);
    vec3 lamp=directionalLights[0].direction;
    float glimmer=pow(max(0.,dot(eye,-lamp)),22.);
    float halo=pow(max(0.,dot(eye,-lamp)),85.);
    outgoingLight+=directionalLights[0].color*halo*(.0022+.009*edge);
    vec2 sheet=vec2(vMeAcrylic.x+.21*vMeAcrylic.z,vMeAcrylic.y-.28*vMeAcrylic.z);
    float stroke=length(sheet-vec2(-.20,.22))*510.;
    float fine=pow(max(0.,cos(stroke+.19*sin(2.7*stroke))),10.);
    float marks=fine*(1.-smoothstep(.75,2.4,fwidth(stroke)))*(.5+.5*ripple);
    outgoingLight+=directionalLights[0].color*glimmer*(.0005+.0048*marks);
   #endif
   #include <opaque_fragment>
  `);
 };
 m.customProgramCacheKey=()=> 'me-formed-acrylic-3';
 return m;
}

// Approximate the tub, seat and headrest with an ellipsoid fitted to the
// glider. Correct that smooth intersection with measured cube depth only
// on coherent hits. This avoids hard jumps at the edge of the headrest.
export const lensSampler={
 key:'-me-lens-4',
 glsl:`
 vec4 sampleInstrumentInterior(vec3 origin,vec3 direction,float roughness){
  vec3 point=(uDiscusViewToInterior*vec4(origin,1.)).xyz;
  vec3 ray=normalize(mat3(uDiscusViewToInterior)*direction);
  vec3 radii=vec3(.337,.435,.652);
  vec3 start=(point-vec3(0.,.639,-1.28))/radii;
  vec3 dir=ray/radii, offset=point-uDiscusInteriorEye;
  float a=dot(dir,dir),b=dot(start,dir);
  float exitT=(-b+sqrt(max(0.,b*b-a*(dot(start,start)-1.))))/a;
  vec3 hint=offset+ray*max(.025,exitT);
  vec3 lookup=normalize(hint);
  float depth=textureLod(uDiscusInterior,lookup,0.).a;
  float radius=max(.0,(depth-.25)*3.33333);
  float bb=dot(offset,ray);
  float det=bb*bb+radius*radius-dot(offset,offset);
  float t=-bb+sqrt(max(0.,det));
  float confidence=smoothstep(.002,.05,det)*smoothstep(.01,.12,t)*
                   (1.-smoothstep(.045,.19,abs(length(hint)-radius)));
  lookup=normalize(mix(hint,offset+ray*t,.75*confidence));
  float lod=clamp(log2(256.*roughness*roughness*10.),2.9,5.1);
  vec4 current=textureLod(uDiscusInterior,lookup,lod);
  vec4 hit=current;
  if(uDiscusInteriorBlend<1.)hit=mix(textureLod(uDiscusInteriorPrevious,lookup,lod),current,uDiscusInteriorBlend);
  // Sky is zero. RGB is already weighted by surface coverage.
  float coverage=smoothstep(.0,clamp(.25+.30*length(hint),.32,.47),hit.a);
  return vec4(hit.rgb,coverage);
 }`
};

// Side-window mouldings are seen through the large sheet. Composite their
// highlights with the scenery before the canopy copies the opaque depth.
// One pass per moulding avoids stacking two refraction captures at the vent.
export function makeVentGuide(source,reflection){
 const m=cockpitSurface({
  name:source.name+' · clear',color:Color3.FromInts(224,243,246).toLinearSpace(true),specularIntensity:1,roughness:source.roughness,metalness:0,
  ior:source.userData.ior??1.58,envMap:reflection,envMapIntensity:.94,
  transparent:true,depthWrite:false,side:Mesh.DOUBLESIDE
 });
 m.userData.meVent=true;
 m.userData.pathMetres=source.userData.pathMetres??.005;
 m.forceSinglePass=true;
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float rim=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.);
   float veil=mix(.05,.43,rim);
   vec3 scatter=(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse)*.30;
   outgoingLight=scatter+(reflectedLight.directSpecular+reflectedLight.indirectSpecular)/veil;
   diffuseColor.a=veil;
   #include <opaque_fragment>
  `);
 };
 m.customProgramCacheKey=()=> 'me-vent-guide-1';
 return m;
}
