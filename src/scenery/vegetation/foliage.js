import {Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {ForestTexture} from './forest-texture.js';
import {crownSize} from './crown-atlas.js';
import {groundColourShader} from './ground-colour.js';
import {NEAR,MIDDLE,SHIFT,phaseShader} from './forest-detail.js';

// Linear atlas samples. Automatic mipmaps suppress fine twig flicker. Padding
// is baked on all sides so neighbouring cells can never form a rectangular rim.
export async function loadPlantMaps(signal,cinematic=false,closeFlora=false,floraDetail=false,summer=false,leafDetail=false,botanical=false) {
  async function read(name,size,channels,height=size){
    const response=await fetch('/vegetation/'+name+'.bin',{signal});
    if(!response.ok)throw Error(name+' HTTP '+response.status);
    const data=new Uint8Array(await new Response(response.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    if(data.length!==size*height*channels)throw Error('Invalid foliage texture '+name);
    return new ForestTexture(data,size,height,channels);
  }
  const prefix=botanical?'botanical-':'';
  const maps=[read(prefix+(cinematic?'cinematic-crowns':'crowns'),cinematic?2*crownSize:768,4,cinematic?crownSize:botanical?1536:768),
    summer?read('sprays-m56',512,4):floraDetail?read(leafDetail?'enlb-leaves':'sprays-m55',256,4):read(closeFlora?'sprays-m54':'sprays',256,2)];
  if(cinematic)maps.push(read('cinematic-branches',128,4).then(map=>map.repeat()));
  if(cinematic)maps.push(read(prefix+'cinematic-depth',crownSize,1,crownSize/2));
  return Promise.all(maps);
}

const shared=`
 uniform vec3 sun;
 uniform float variation,shadowPower,lodScale,density,growth,debugLod;
 varying vec3 vTerrainWorldPosition;
 varying vec3 vNormal;
 varying vec2 vUv;
 varying vec4 vTree,vShade;
 varying vec2 vAspect;
 varying vec2 vStem;
 #if LEVEL!=4
 varying vec2 vCrownOffset;
 #endif
 #if LEVEL>=2 && LEVEL<=3
 varying vec3 vAcross,vVertical;
 varying vec2 vAtlas;
 #endif
`;
const vertexShader=shared+`
 attribute vec4 baseHeight,shape,ground;
 attribute float arrival;
 uniform float bankStart,streamClock;
 uniform float projection,rangeEnd,halfDensity;
 #if LEVEL<2
 attribute float part;
 #endif
 #include <common>
 #include <fog_pars_vertex>
 #include <logdepthbuf_pars_vertex>
 void main(){
   float height=baseHeight.w*growth;
   float seed=shape.y,kind=shape.z;
   vec3 base=baseHeight.xyz;
   vStem=base.xz;
   vec3 eye=cameraPosition-(base+vec3(0.,height*.5,0.));
   float d=max(length(eye),.01);
   vec3 view=eye/d;
   float effective=d/(lodScale*clamp(sqrt(height*projection/9800.),.62,1.22));
   float diameter=shape.x*growth;
   float rDensity=d/halfDensity;
   float rank=ground.w*(1.+rDensity*rDensity*rDensity)/max(.000001,density);
   float fade=(1.-smoothstep(mix(.965,.84,smoothstep(180.,1450.,d)),1.,rank))*(1.-smoothstep(.82*rangeEnd,rangeEnd,d));
   float age=streamClock-(arrival<0.?bankStart:arrival);
   if(arrival!=0.&&age<.48)fade*=smoothstep(.09*seed,.30+.18*seed,age);
   // Spread transitions through a stand so only a few crowns dissolve at
   // once. Both meshes for the same tree use the same transition window.
   float shift=fract(seed*${SHIFT});
   float nearPhase=${phaseShader(NEAR)};
   float midPhase=${phaseShader(MIDDLE)};
   #if LEVEL==0
     fade*=kind>=5.5?1.-smoothstep(42.,77.,d):1.-nearPhase;
   #elif LEVEL==1
     fade*=nearPhase*(1.-midPhase);
   #elif LEVEL==4
     fade*=1.-smoothstep(880.,1320.,d);
   #else
     fade*=midPhase;
   #endif
   // Whole instances in the motion reserve can skip vertex deformation,
   // rasterisation, texture lookups and per-fragment cloud shadows.
   if(fade<.001){gl_Position=vec4(2.,2.,2.,1.);return;}
   float layer=0.;
   vec3 world;
   vUv=uv;
   vNormal=vec3(0.,1.,0.);
   #if LEVEL==4
     // Draped tangent-plane shadow. Contact remains under the trunk while
     // the wider crown projects along the opposite solar azimuth.
     vec2 axis=length(sun.xz)>.001?-normalize(sun.xz):vec2(0.,1.);
     float reach=height*clamp(length(sun.xz)/max(.27,sun.y+length(sun.xz)*dot(ground.xy,axis)),.08,2.2);
     vec2 offset=axis*(vUv.y*(reach+diameter*1.55)-diameter*.77)
       +vec2(axis.y,-axis.x)*(vUv.x-.5)*diameter*1.64;
     world=base+vec3(offset.x,dot(offset,ground.xy)+.11,offset.y);
     vUv=vec2((vUv.x-.5)*1.64,dot(offset,axis)/diameter);
     layer=reach/diameter;
   #elif LEVEL>=2
     // A camera-facing projection of a 3D tree. Blend *elevation*, not
     // transparency-sorted planes. Four samples are baked per variation.
     // Use the same continuous envelope on both sides of the 3 km split.
     diameter*=1.+.55*smoothstep(3000.,7000.,d);
     float a=length(view.xz),b=max(0.,view.y);
     vAcross=a>.0001?vec3(view.z,0.,-view.x)/a:vec3(1.,0.,0.);
     vVertical=cross(view,vAcross);
     world=base+vec3(0.,height*.5,0.)
       +vAcross*((uv.x-.5)*diameter/.82)
       +vVertical*((uv.y-.5)*(a*height+b*diameter)/.82);
     // The atlas was projected in unit crown widths and unit heights.
     // Account for the aspect of this particular tree when blending views.
     vAtlas=vec2(floor(seed*2.)*4.,atan(b*diameter,max(.001,a*height))*1.909859);
     if(fract(seed*13.)>.5)vUv.x=1.-vUv.x;
   #else
     float theta=seed*6.283185;
     mat2 rot=mat2(cos(theta),sin(theta),-sin(theta),cos(theta));
     vec2 p=position.xz;
     float bark=1.-step(.5,part);
     float lean=(fract(seed*5.782)-.5)*.13;
     float branch=sin(dot(position,vec3(12.7,27.2,9.1))+theta*3.);
     p*=1.+bark*(fract(seed*19.)-.5)*.31+(1.-bark)*branch*.095;
     #if LEVEL==1
       // Vary the breadth and shoulder height of the shared envelope.
       // The taper stays pinned at the foot and at the terminal leader.
       float shoulder=position.y*(1.-position.y)*(1.-bark);
       p*=1.+vec2(1.,-.72)*shoulder*(fract(seed*23.4)-.5)*1.05;
     #endif
     p.x+=lean*position.y;
     p.y+=.033*sin(position.y*5.+theta)*position.y;
     vec2 r=rot*p*diameter, n=rot*normal.xz;
     float h=height*position.y;
     #if LEVEL==1
       h+=height*shoulder*(fract(seed*8.17)-.5)*.34;
     #endif
     world=base+vec3(r.x,h,r.y);
     vNormal=vec3(n.x,normal.y,n.y);
     layer=part;
   #endif
   vTree=vec4(kind,seed,shape.w,layer);
   vShade=vec4((world.y-base.y)/height,ground.z,fade,d);
   vAspect=vec2(clamp(dot(normalize(vec3(-ground.x,1.,-ground.y)),sun),0.,1.),height*projection/d);
   vTerrainWorldPosition=world;
   vec4 mvPosition=viewMatrix*vec4(world,1.);
   gl_Position=projectionMatrix*mvPosition;
   #if LEVEL!=4
     // Pixel offsets relative to the projected stem midpoint. Preserve
     // homogeneous w through interpolation, so two different surfaces
     // dissolve against the same mask along a given camera ray.
     vCrownOffset=vec2(0.);
     if(fade<.999){
       vec3 centre=-mat3(viewMatrix)*eye;
       vCrownOffset=projection*(mvPosition.xy-centre.xy*(mvPosition.z/min(-.1,centre.z)));
     }
   #endif
   #include <logdepthbuf_vertex>
   #include <fog_vertex>
 }`;

const fragmentShader=shared+`
 uniform sampler2D crownMap,sprayMap,branchMap;
 uniform vec3 palette[8];
 #include <common>
 #include <fog_pars_fragment>
 #include <logdepthbuf_pars_fragment>
 void main(){
   #include <logdepthbuf_fragment>
   float kind=vTree.x,seed=vTree.y,part=vTree.w;
   float fade=vShade.z;
   if(fade<.001)discard;
   #if LEVEL==4
     float contact=exp(-dot(vUv,vUv)*9.);
     vec2 p=vec2(vUv.x,(vUv.y-part*.58)/(.92+part*.84));
     float projected=1.-smoothstep(.045,.32,dot(p,p));
     float alpha=(.43*contact+.47*projected*smoothstep(.01,.28,sun.y))*fade*shadowPower;
     gl_FragColor=vec4(.009,.013,.016,min(.73,alpha));
   #else
     #if LEVEL>=2
       // Derivatives need all four neighbouring fragments before dithering.
       vec2 dx=dFdx(vUv),dy=dFdy(vUv);
       float mip=clamp(.5*log2(max(dot(dx,dx),dot(dy,dy))*9216.+.0001),0.,4.);
     #endif
     if(fade<.999){
       vec2 cell=floor(vCrownOffset*gl_FragCoord.w+vec2(seed,fract(seed*7.3)));
       float grain=fract(52.982*fract(dot(cell,vec2(.06711056,.00583715)))+seed);
       #if LEVEL==1
         grain=1.-grain;
       #endif
       if(grain>fade)discard;
     }
     vec3 n=vNormal;
     vec3 albedo=palette[int(kind+.5)];
     float local=1.,level=vShade.x;
     #if LEVEL>=2
       float row=min(floor(vAtlas.y),2.);
       // Limit the footprint to a single atlas cell. Deep automatic mips
       // otherwise leak unrelated silhouettes into distant, moving trees.
       vec2 base=vec2(kind,row+vAtlas.x);
       vec2 coord=(clamp(vUv,.084,.916)+base)*.125;
       vec4 texel=mix(textureLod(crownMap,coord,mip),textureLod(crownMap,coord+vec2(0.,.125),mip),vAtlas.y-row);
       if(texel.a<.215)discard;
       vec3 sampleData=texel.rgb/texel.a;
       vec2 normalXY=(sampleData.rg-.502)*2.48;
       if(fract(seed*13.)>.5)normalXY.x=-normalXY.x;
       n=vAcross*normalXY.x+vVertical*normalXY.y+cross(vAcross,vVertical)*sqrt(max(.03,1.-dot(normalXY,normalXY)));
       local=clamp(sampleData.b*1.44,.44,1.17);
       level=clamp(level,.32,1.);
     #else
       if(part<.5){
         vec2 grain=vTerrainWorldPosition.xz+vTerrainWorldPosition.y*vec2(.035,-.018);
         vec3 bark=texture2D(branchMap,grain*.087).rgb;
         bool birch=kind>=1.5&&kind<3.5;
         albedo=birch?vec3(.45,.42,.35):vec3(.119,.074,.043);
         // Birch scars and the orange upper bark of a mature pine.
         float markings=birch?1.-.58*smoothstep(.63,.81,bark.b):1.;
         if(kind==1.){
           float copper=smoothstep(.28,.78,level+.21*(bark.b-.5));
           albedo=mix(albedo,vec3(.215,.111,.059),copper*(.52+.42*fract(seed*13.2)));
         }
         albedo*=(.64+bark.b*.58)*markings;
         n.xz+=.36*(bark.rg-.5);
       }else if(part<1.5){
         vec2 leaf=texture2D(sprayMap,vUv).rg;
         local=kind<1.5?leaf.r:leaf.g;
         if(local<.205)discard;
         local=.48+local*.74;
       }else if(part<2.5){
         // Filter crown-scale clumps by screen footprint, even for steep views.
         vec2 p=vTerrainWorldPosition.xz+vTerrainWorldPosition.y*vec2(.83,1.13);
         vec3 coarse=texture2D(branchMap,p/159.).rgb;
         vec3 fine=texture2D(branchMap,(p.yx-vTerrainWorldPosition.y*1.64)/68.).rgb;
         float clump=coarse.b*.68+fine.b*.32;
         // Keep irregular, shaded pockets between sunlit clusters, with
         // less fine contrast once the crown is only a few pixels wide.
         float detail=smoothstep(7.,25.,vAspect.y);
         local=.96+(clump-.42)*mix(.62,1.05,detail);
         n.xz+=(coarse.rg-.5)*1.25+(fine.gr-.5)*.72;
         n.y+=.52*(clump-.42);
         float grazing=abs(dot(normalize(n),normalize(cameraPosition-vTerrainWorldPosition)));
         if(clump<.37-.36*grazing)discard;
       }else if(abs(vUv.x-.5)>.5-.46*vUv.y)discard;
     #endif
     // Match leaves at the stem, before direct light, cloud shade and fog.
     // Limit the influence of paths, snow, water and deep photographic shadows.
     vec3 stand=vec3(.046,.067,.034);
     if(part>=.5||LEVEL>=2){
       vec4 surface=standColour(vStem);
       vec3 colour=surface.rgb/max(surface.a,.001);
       const vec3 weights=vec3(.2126,.7152,.0722);
       float luma=dot(colour,weights);
       float green=colour.g-(colour.r+colour.b)*.5;
       float match=surface.a*smoothstep(-.012,.012,green)*(1.-smoothstep(.20,.34,luma));
       vec3 chroma=clamp(colour/max(luma,.01),vec3(.58,.90,.35),vec3(1.12,1.18,.94));
       float leaf=dot(albedo,weights);
       // Aerial images already include sunlight. Temper the yellow cast
       // before re-lighting them. The viewer supplies unlit class colours.
       if(terrainPhoto)chroma=mix(vec3(1.),min(chroma,vec3(.94,1.18,.80)),.52);
       float target=clamp(luma,terrainPhoto ? .054 : .040,kind>5.5 ? .21 : .105);
       // Preserve brighter tips where individual branches are visible. As
       // projected shadows fade, let the ground set more of the brightness.
       float influence=mix(terrainPhoto ? .51 : .38,.81,smoothstep(190.,920.,vShade.w));
       vec3 matched=mix(albedo,leaf*chroma,.74)*mix(1.,clamp(target/leaf,.30,1.20),influence);
       albedo=mix(albedo,matched,match);
       stand=mix(stand,chroma*target,.84*match);
     }
     n=normalize(n);
     vec3 eye=normalize(cameraPosition-vTerrainWorldPosition);
     float cloudLight=1.0;
     float day=smoothstep(-.12,.27,sun.y);
     float direct=max(0.,dot(n,sun)*.87+.13);
     float back=.15*pow(max(0.,dot(-eye,sun)),3.)*(1.-direct);
     float occlusion=1.-(.27+.29*vShade.y)*(1.-smoothstep(.10,.96,level));
     vec3 tint=mix(vec3(1.),vec3(.92+.21*seed,1.,1.10-.28*seed)*vTree.z,variation);
     float slopeLight=mix(.54,1.04,smoothstep(.0,.81,vAspect.x));
     vec3 light=vec3(.32,.38,.45)+vec3(1.11,1.04,.89)*(direct+back)*cloudLight*day*slopeLight;
     vec3 rgb=albedo*local*occlusion*tint*light*mix(.07,1.,day);
     #if LEVEL>=2
       // Narrow the contrast of subpixel crowns towards the shaded stand.
       // On the regional ring a filtered crown field supplies most of the
       // detail. Keep the sparse silhouettes for depth at ridgelines.
       float tiny=1.-smoothstep(1.,6.5,vAspect.y);
       float regional=smoothstep(3000.,6300.,vShade.w);
       stand*=(.50+vAspect.x*.71*cloudLight)*mix(.07,1.,day);
       rgb=mix(rgb,stand,min(.89,.68*tiny+.31*regional));
     #endif
     if(debugLod>.5)rgb=LEVEL==0?vec3(1.,.21,.07):LEVEL==1?vec3(.11,.84,.21):LEVEL==2?vec3(.08,.41,1.):vec3(.76,.15,.83);
     gl_FragColor=vec4(rgb,1.);
   #endif
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   #include <fog_fragment>
 }`;

export function foliageColour(hex){
  return Color3.FromInts(hex>>16,(hex>>8)&255,hex&255).toLinearSpace(true);
}

// Summer foliage in species order. Keep the same colours in each LOD,
// including the Norwegian showcase and the inland Vågå takeoff.
const summerNorway=[0x344e3b,0x495c37,0x607e3c,0x6c803e,0x57743e,0x586b36,0x656336,0x738043];
const temperate=[0x455c42,0x526443,0x72804c,0x7c824f,0x637744,0x686c39,0x6f713d,0x788047];
export function forestMaterials({sunDirection,applyCloudShade,groundColour,cinematicTrees=false,location}) {
  const site=location?.icao??'';
  const norway=site.startsWith('EN')||site==='VÅGÅ'||site==='SHOWCASE';
  const uniforms={
    ...groundColour?.uniforms,
    sun:{value:sunDirection??new Vector3(.45,.72,.53).normalize()},
    palette:{value:(norway?summerNorway:temperate).map(foliageColour)},
    branchMap:{value:null},crownDepth:{value:null},halfDensity:{value:1510},bankStart:{value:0},streamClock:{value:0},
    projection:{value:700},rangeEnd:{value:10000},density:{value:1},shadowPower:{value:1},lodScale:{value:1},
    growth:{value:1},variation:{value:1},debugLod:{value:0},crownMap:{value:null},sprayMap:{value:null}
  };
  const colourShader=groundColourShader(groundColour?.count);
  const materials=[0,1,2,3,4].map(level=>{
    const shader={uniforms,vertexShader,fragmentShader:level===4?fragmentShader:colourShader+fragmentShader};
    if(level!==4)applyCloudShade?.(shader);
    // The page template and the Babylon shader must agree on the crown topology.
    return Object.assign(new EventTarget(),{...shader,name:'RidgeWings vegetation '+level,defines:{LEVEL:level},
      userData:{cinematicTrees,norway},
      side:level===1?Mesh.FRONTSIDE:Mesh.DOUBLESIDE,
      forestLevel:level,colorWrite:true,depthTest:true,version:0,
      dispose(){this.dispatchEvent(new Event('dispose'));},
      fog:true,depthWrite:level!==4,transparent:level===4,forceSinglePass:true,
      polygonOffset:level===4,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  });
  return {uniforms,materials};
}
