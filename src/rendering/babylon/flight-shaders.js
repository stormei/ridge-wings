import {groundFunctions,groundMaps,groundWGSL,elevationWGSL,groundGrade} from './bjorli-ground.js';
import {Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {installMeShaders} from './as33-shaders.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {NEAR, MIDDLE, SHIFT} from '../../scenery/vegetation/forest-detail.js';
import {installCloudShadows,skyForScene} from './sky.js';
import {groundTransmissionWGSL} from './cloud-shadow.js';

// Extend Babylon PBR at its WGSL injection points. Each effect has a distinct
// class name so shader variants with different attributes get separate keys.
class SurfaceEffect extends MaterialPluginBase {
  constructor(material, name) { super(material, name, 210, {}, true, true); }
  getClassName() { return this.name; }
  isCompatible(language) { return language === ShaderLanguage.WGSL; }
}

// Draped road strips use transverse UV for their shoulders and camera-space
// depth for their distance fade. Euclidean distance clips the edges too soon.
class RoadFeather extends SurfaceEffect {
  getAttributes(attributes) {
    if (!attributes.includes('uv')) attributes.push('uv');
  }
  getCustomCode(stage) {
    if (stage === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: `
        #ifndef UV1
        attribute uv: vec2f;
        #endif
        varying roadProfile: vec2f;`,
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        vertexOutputs.roadProfile = vec2f(vertexInputs.uv.y, -(scene.view * worldPos).z);`
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying roadProfile: vec2f;',
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
        let road = fragmentInputs.roadProfile;
        let roadEdge = smoothstep(0., .16, road.x) * (1. - smoothstep(.84, 1., road.x));
        alpha *= roadEdge * (1. - smoothstep(1800., 4500., road.y));`
    };
  }
}

// The same edge and time weights drive photographic ground and crown tint.
// A zero-area prior rectangle denotes a completely new ring.
const detailWeightWGSL=`
 fn incomingWeight(stem:vec2f,oldBox:vec4f,transition:vec2f)->f32{
  let fromEdge=min(stem-oldBox.xy,oldBox.zw-stem);
  return max(transition.x,smoothstep(0.,max(1.,transition.y),min(fromEdge.x,fromEdge.y)));
 }`;
class Terrain extends SurfaceEffect {
  getUniforms() {
    return {ubo: ['tileClip', 'runwayFrame', 'runwaySize','lakeBounds','forestSun','terrainFog','elevationBox','photoParentGrid','photoOldBox','photoBlend'].map(name => ({name, size: 4, type: 'vec4'}))};
  }
  getSamplers(names){
    if(this.lake)names.push('lakeMask');
    if(this.ground)names.push('crownRelief',...groundMaps.map(n=>'field_'+n));
    if(this.slope)names.push('fieldSlope');
    if(this.blend)names.push('photoParent');
  }
  bindForSubMesh(buffer,scene) {
    if(this.blend){
      const t=this.blend,b=t.parent?.bounds,prev=t.prior;
      const parent=b&&t.mix<1?this.texture(t.parent.mesh.material.map):null;
      if(parent){
        const dx=1/(b.maxX-b.minX),dz=-1/(b.maxZ-b.minZ);
        buffer.updateFloat4('photoParentGrid',dx,dz,-b.minX*dx,1-b.minZ*dz);
        buffer.updateFloat4('photoOldBox',prev?.minX??0,prev?.minZ??0,prev?.maxX??0,prev?.maxZ??0);
      }
      buffer.updateFloat4('photoBlend',parent?t.mix:1,t.edge??1,0,0);
      buffer.setTexture('photoParent',parent??this._material.albedoTexture);
    }
    const fog=scene.fogColor;
    const linear=this.fogLinear??=fog.clone();
    fog.toLinearSpaceToRef(linear,true);
    buffer.updateFloat4('terrainFog',linear.r,linear.g,linear.b,this.noFog?0:scene.fogDensity);
    if(this.slope){
      const b=this.data.elevationNormals.bounds;
      buffer.updateFloat4('elevationBox',b.minX,b.minZ,b.maxX-b.minX,b.maxZ-b.minZ);
      buffer.setTexture('fieldSlope',this.slope);
    }
    if(this.lake){
      const v=this.data.lake.bounds;
      buffer.updateFloat4('lakeBounds',v.x,v.y,v.z,v.w);
      buffer.setTexture('lakeMask',this.lake);
    }
    if(this.ground){
      // The ground scan can still be decoding when the first tile arrives.
      // The five scans and the mask are immutable once ready. Reuse the
      // resolved textures for the flight, reflection and mirror draws.
      const maps=this.maps??groundMaps.map(name=>this.texture(this.ground[name].value));
      if(this.ground.ready.value && !this.maps && maps.every(Boolean))this.maps=maps;
      for(let i=0;i<maps.length;i++)buffer.setTexture('field_'+groundMaps[i],maps[i]??this.crown);
      const sun=this.data.forestRelief.sun;
      buffer.updateFloat4('forestSun',sun.x,sun.y,sun.z,this.ground.ready.value?1:0);
      buffer.setTexture('crownRelief',this.crown);
    }
    const {clipMin, clipMax, runway} = this.data;
    const a = (runway?.headingDeg ?? 0) * Math.PI / 180;
    buffer.updateFloat4('tileClip', clipMin?.x ?? 1, clipMin?.y ?? 1, clipMax?.x ?? -1, clipMax?.y ?? -1);
    buffer.updateFloat4('runwayFrame', runway?.centerX ?? 0, runway?.centerZ ?? 0, Math.sin(a), -Math.cos(a));
    buffer.updateFloat4('runwaySize', (runway?.widthM ?? 0) / 2 - .05, (runway?.lengthM ?? 0) / 2 - .05, this.data.aerialStrength??1,this.data.reliefEnabled?.value??1);
  }
  getAttributes(attributes) { attributes.push('biome'); }
  getCustomCode(stage) {
    if (stage === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute biome: f32;\nvarying landClass: f32;',
      CUSTOM_VERTEX_MAIN_BEGIN: 'vertexOutputs.landClass = vertexInputs.biome;'
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying landClass: f32;
        ${this.blend?detailWeightWGSL+'var photoParentSampler:sampler; var photoParent:texture_2d<f32>;':''}
        ${this.lake?'var lakeMaskSampler:sampler; var lakeMask:texture_2d<f32>;':''}
        ${this.slope?'var fieldSlopeSampler:sampler; var fieldSlope:texture_2d<f32>;':''}
        ${this.ground?'var crownReliefSampler:sampler; var crownRelief:texture_2d<f32>;'+groundFunctions:''}`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        let ground = fragmentInputs.vPositionW.xz;
        ${this.lake?`
        let lakeUV=(ground-uniforms.lakeBounds.xy)*uniforms.lakeBounds.zw;
        if(all(abs(lakeUV-.5)<vec2f(.5)) && textureSampleLevel(lakeMask,lakeMaskSampler,lakeUV,0.).r>.5){discard;}`:''}
        let strip = ground - uniforms.runwayFrame.xy;
        let axis = uniforms.runwayFrame.zw;
        let localStrip = vec2f(dot(strip,vec2f(-axis.y,axis.x)), dot(strip,axis));
        if (all(abs(localStrip) < uniforms.runwaySize.xy) ||
            (all(ground > uniforms.tileClip.xy) && all(ground < uniforms.tileClip.zw))) { discard; }
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        let distanceFade = 1.0 - smoothstep(900.0,4200.0,1./fragmentInputs.position.w);
        let footprint = max(length(dpdx(fragmentInputs.vPositionW)),length(dpdy(fragmentInputs.vPositionW)));
        ${this.blend?`
        if(uniforms.photoBlend.x<1.){
          let photoUV=ground*uniforms.photoParentGrid.xy+uniforms.photoParentGrid.zw;
          let weight=incomingWeight(ground,uniforms.photoOldBox,uniforms.photoBlend.xy);
          let photoDx=dpdx(photoUV);
          let photoDy=dpdy(photoUV);
          if(weight<1.&&all(abs(photoUV-.5)<vec2f(.5))){
            let coarse=textureSampleGrad(photoParent,photoParentSampler,photoUV,photoDx,photoDy);
            surfaceAlbedo=mix(coarse.rgb,surfaceAlbedo,weight);
          }
        }
        let terrainPhotoRGB=surfaceAlbedo;`:''}
        var tint = vec3f(1.0);
        switch i32(fragmentInputs.landClass+.5) {
          case 1: { tint = vec3f(.955,.984,.955); }
          case 2: { tint = vec3f(.989,.995,.97); }
          case 3: { tint = vec3f(.992,1.01,.977); }
          case 4: {
            if(max(abs(ground.x),abs(ground.y))>1600.){
              let rows = sin((ground.x+ground.y*.24)*.48)*(1.0-smoothstep(1.0,4.0,footprint));
              let fieldTint=mix(vec3f(.93,.98,.79),vec3f(1.04,1.01,.82),.5+.5*rows);
              tint=mix(vec3f(1.),fieldTint,.18);
            }
          }
          case 5: { tint = vec3f(.944,.972,.964); }
          case 6: { tint = vec3f(.983,.983,.98); }
          default: {}
        }
        ${this.slope?elevationWGSL:''}
        ${this.ground?groundWGSL:''}
        var biomeGrade=vec3f(1.);
        if(distanceFade>0.){
          let noise = sin(ground.x*.037+sin(ground.y*.021))*sin(ground.y*.043);
          var fine=0.;
          if(footprint<4.){
            fine=(sin(ground.x*.41)*sin(ground.y*.37)+sin((ground.x-ground.y)*.17))*(1.-smoothstep(1.,4.,footprint));
          }
          let variation=.025*noise*(1.-smoothstep(10.,40.,footprint))+.012*fine;
          biomeGrade=mix(vec3f(1.),tint,distanceFade)*(1.+variation*distanceFade);
        }
        surfaceAlbedo *= ${this.ground?'.418':'.408*biomeGrade'};
      `,
      ...(this.blend?{
        '!var finalEmissive: vec3f=uniforms\\.vEmissiveColor;':
          'var finalEmissive: vec3f=uniforms.vEmissiveColor*terrainPhotoRGB;'
      }:{}),
      ...(this.ground?{
        '!var roughness: f32=reflectivityOut\\.roughness;':`
          var roughness: f32=reflectivityOut.roughness;
          roughness=mix(mix(roughness,mix(.86,.98,grass),detail*.55),arm.g,scan*.6);
          let pbrBiome=i32(fragmentInputs.landClass+.5);
          switch pbrBiome {
            case 5: { roughness=mix(roughness,.72,.55); }
            case 4: { roughness=mix(roughness,.86,.45); }
            case 6: { roughness=mix(roughness,.82,.40); }
            default: { if(pbrBiome>0){roughness=mix(roughness,.97,.50);} }
          }
          microSurface=1.-roughness;`,
        CUSTOM_FRAGMENT_BEFORE_FOG:`finalColor=vec4f(finalColor.rgb*biomeGrade,finalColor.a);
${groundGrade}`
      }:{})
    };
  }
}

class Display extends SurfaceEffect {
  getUniforms() {
    return {ubo: [{name:'backlight', size:4, type:'vec4'}, {name:'meContrast', size:1, type:'float'}]};
  }
  bindForSubMesh(buffer) {
    const {light, power, contrast} = this.data;
    buffer.updateFloat4('backlight', light.x, light.y, light.z, power.value);
    buffer.updateFloat('meContrast', contrast);
  }
  getCustomCode(stage) {
    if (stage !== 'fragment') return null;
    return {CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
      #ifdef ALBEDO
        let lamp = uniforms.backlight;
        let pixel = fragmentInputs.vAlbedoUV;
        let edge = min(pixel, vec2f(1.0)-pixel);
        let guide = 1.0-.32*exp(-min(edge.x,edge.y)*90.0)-.048*exp(-pixel.y*19.0);
        // LCDs are planar. Adjacent world positions can round to the same
        // float at cruising distances, making a derivative normal undefined.
        let faceNormal=geometricNormalW;
        let offAxis = pow(1.0-saturate(abs(dot(faceNormal,viewDirectionW))),1.48);
        // Albedo sampling has already converted the display primaries to linear.
        let rgb=surfaceAlbedo;
        let lcd = rgb*(vec3f(1.0)-uniforms.meContrast*(vec3f(1.0)-rgb));
        let polarizer = mix(vec3f(1.0),vec3f(.40,.47,.53),offAxis);
        let floorLight = vec3f(.64,.80,1.0)*(.0014+.006*offAxis)*lamp.x;
        let veil = lamp.y*(.011+.039*offAxis);
        let litPixel=lcd*guide*lamp.x/max(.8,lamp.z)*polarizer*lamp.w;
        surfaceAlbedo = litPixel+floorLight+veil*vec3f(1.0,.93,.84);
      #endif
    `};
  }
}

// The sun, panel skylight and canopy point source are direct terms.
// Apply the baked indirect visibility only to light two, the hemisphere.
function balance(sample,dial=false,panel=false){
  return {
    CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
      let meLight=${sample};
      let nearLight=saturate(meLight.r);
      let skyAccess=smoothstep(.005,.86,meLight.g);
      let bounceMe=min(.35,meLight.b*1.72);
      let contact=mix(.29,1.,pow(nearLight,1.45));
      let diffuseSky=mix(vec3f(.16,.157,.155),vec3f(1.02),skyAccess);
      // Atlas alpha stores tint. Scale the cabin return into the same
      // irradiance units as the baked bounce, sharing its energy ceiling.
      let returned=vec3f(bounceMe)+${panel
        ? 'vec3f(.67,0.,-.67)*clamp(meLight.a,-bounceMe,bounceMe)'
        : 'vec3f(min(.35-bounceMe,1.72*meLight.a*(1.-skyAccess)))'};
      let indirectMe=contact*(diffuseSky+returned)${dial?'*meOcclusion.y':''};
      let specularMe=contact*mix(.27,1.,skyAccess)${dial?'*meOcclusion.w':''};
      `,
    '!diffuseBase\\+=info\\.diffuse\\*shadow;':`
      diffuseBase+=info.diffuse*shadow*select(indirectMe,vec3f(mix(.76,1.,contact)${dial?'*meOcclusion.x':''}),numLights!=2.);
      `,
    '!specularBase\\+=info\\.specular\\*shadow;':`
      specularBase+=info.specular*shadow*select(specularMe,mix(.70,1.,nearLight),numLights!=2.);
      `,
    CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION:`
      #ifdef UNLIT
       finalDiffuse*=mix(.57,1.,smoothstep(.02,.92,meLight.r));
      #else
       // Balance the recessed panel’s indirect light after applying
       // sky access and the baked contact term.
       finalAmbient*=specularMe${panel?'*vec3f(1.64,1.37,1.16)':''};
      #endif`
  };
}

// The authored light atlas uses millimetres in panel space. Its placement
// is independent of the UV set used for a gauge face or live display.
class PanelLight extends SurfaceEffect {
  getUniforms() { return {ubo:[{name:'panelTile',size:4,type:'vec4'}]}; }
  getSamplers(samplers) { samplers.push('panelLight'); }
  bindForSubMesh(buffer) {
    const {x,y,z,w} = this.placement;
    buffer.updateFloat4('panelTile', x,y,z,w);
    buffer.setTexture('panelLight', this.texture);
  }
  getCustomCode(stage) {
    if (stage === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'varying panelUV: vec2f;',
      CUSTOM_VERTEX_MAIN_BEGIN: 'vertexOutputs.panelUV = vertexInputs.position.xy * uniforms.panelTile.xy + uniforms.panelTile.zw;'
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        varying panelUV: vec2f;
        var panelLightSampler: sampler;
        var panelLight: texture_2d<f32>;
      `,
      ...balance('textureSample(panelLight,panelLightSampler,fragmentInputs.panelUV)',this.name==='MeDialLight',true)
    };
  }
}

class CabinLight extends SurfaceEffect {
  getAttributes(attributes) { attributes.push('meDaylight'); }
  getCustomCode(stage) {
    if (stage === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute meDaylight: vec3f;\nvarying access: vec3f;',
      CUSTOM_VERTEX_MAIN_BEGIN: 'vertexOutputs.access = vertexInputs.meDaylight;'
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying access: vec3f;',
      ...balance('vec4f(1.,fragmentInputs.access)')
    };
  }
}

export function installSurfaceEffects(material, source, object, getTexture) {
  if (material.shaderLanguage !== ShaderLanguage.WGSL) return;
  const data = source.userData;
  if (object?.name?.endsWith('_ROADS') && source.customProgramCacheKey().endsWith('-road-feather-v1')) {
    new RoadFeather(material, 'FlightRoadFeather');
  }
  if (data.clipMin || data.runway) {
    // Babylon caches PBR effects by defines, including the plugin name.
    // Each sampler layout must have its own key across near and far tiles.
    const variant=(data.groundTextures?'Ground':'')+(data.elevationNormals?'Slope':'')+(data.lake?'Lake':'');
    const terrain=new Terrain(material,'FlightTerrain'+variant+(data.terrainBlend?'Blend':''));
    terrain.blend=data.terrainBlend;
    terrain.data=data;
    terrain.noFog=source.fog===false;
    terrain.lake=getTexture(data.lake?.texture);
    terrain.crown=getTexture(data.forestRelief?.map);
    terrain.ground=data.groundTextures;
    terrain.texture=getTexture;
    terrain.slope=getTexture(data.elevationNormals?.texture);
    installCloudShadows(material);
  } else if (material.getScene().sceneryShadows && object?.receiveShadow && !material.unlit) {
    // Only world-space receivers, never the locally translated airframe.
    let parent=object.parent;
    while(parent && parent.userData.sceneryShadowRevision===undefined)parent=parent.parent;
    if(parent||data.sceneryReceiver)installCloudShadows(material);
  }
  installMeShaders(material,source,object,getTexture);
  if (data.meDisplay) new Display(material,'MeDisplay').data = data.meDisplay;
  if (data.meVisibility) {
    const panel = new PanelLight(material,data.mePointer?'MeDialLight':'MePanelLight');
    panel.texture = getTexture(data.meVisibility.map);
    panel.placement = data.meVisibility.placement;
  } else if (object?.geometry?.attributes.meDaylight) {
    new CabinLight(material,'MeCabinLight');
  }
}


const instanceInputs = `
  attribute position: vec3f;
  attribute world0: vec4f;
  attribute world1: vec4f;
  attribute world2: vec4f;
  attribute world3: vec4f;
  uniform viewProjection: mat4x4f;
`;

function shader(scene, source, attributes, uniforms, vertexSource, fragmentSource) {
  return new ShaderMaterial(source.name || 'Flight effect', scene, {vertexSource, fragmentSource}, {
    attributes, uniforms, shaderLanguage:ShaderLanguage.WGSL, needAlphaBlending:source.transparent
  });
}

// The streamer packs one vec4 for the stem and height, one for shape, one
// for ground slope and rank. The last slot carries the page arrival time.
// The same distance windows drive CPU selection and GPU LOD transitions.
function forest(scene, source, getTexture) {
  const u = source.uniforms, level = source.defines.LEVEL;
  const empty=new Vector4(),lods=new Vector4(),photoWeights=new Vector4(),oldBoxes=[new Vector4(),new Vector4()];
  const close = level < 2, shadow = level === 4;
  const field=!shadow&&skyForScene(scene);
  const attributes = close ? ['position','normal','uv','part'] : ['position','uv'];
  const varyings = `
    varying tree: vec4f;
    varying crownOffset: vec2f;
    varying treePosition: vec3f;
    varying stand: vec4f;
    varying viewRay: vec3f;
    varying texcoord: vec2f;
    varying lighting: vec3f;
    varying shade: vec4f;
    uniform sunlight: vec3f;
  `;
  const vertex = instanceInputs + varyings + `
    attribute uv: vec2f;
    ${close ? 'attribute normal: vec3f;\nattribute part: f32;' : ''}
    uniform cameraPosition: vec3f;
    uniform view:mat4x4f;
    uniform projection:mat4x4f;
    uniform pixels: f32;
    uniform lodScale: f32;
    uniform growth: f32;
    uniform rangeEnd: f32;
    uniform density: f32;
    uniform halfDensity: f32;
    uniform bankStart: f32;
    uniform streamClock: f32;
    @vertex
    fn main(input: VertexInputs) -> FragmentInputs {
      let base = vertexInputs.world0.xyz;
      let shape = vertexInputs.world1;
      let ground = vertexInputs.world2;
      let arrival = vertexInputs.world3.x;
      let h = vertexInputs.world0.w * uniforms.growth;
      let seed = shape.y;
      let kind = shape.z;
      let centre = base + vec3f(0.0,h*.5,0.0);
      let eye = uniforms.cameraPosition - centre;
      let d = max(length(eye),.01);
      let dir = eye/d;
      var diameter = shape.x*uniforms.growth;
      let effective = d/(uniforms.lodScale*clamp(sqrt(h*uniforms.pixels/9800.0),.62,1.22));
      let r = d/uniforms.halfDensity;
      let rank = ground.w*(1.0+r*r*r)/max(.000001,uniforms.density);
      var fade = (1.0-smoothstep(mix(.965,.84,smoothstep(180.0,1450.0,d)),1.0,rank))
        *(1.0-smoothstep(.82*uniforms.rangeEnd,uniforms.rangeEnd,d));
      let age = uniforms.streamClock-select(arrival,uniforms.bankStart,arrival<0.0);
      if (arrival != 0.0) { fade *= smoothstep(.09*seed,.30+.18*seed,age); }
      let shift = fract(seed*${SHIFT});
      let nearStart = ${NEAR.start}.0 + shift*${NEAR.spread}.0;
      let midStart = ${MIDDLE.start}.0 + shift*${MIDDLE.spread}.0;
      let nearPhase = smoothstep(nearStart,nearStart+${NEAR.width}.0,effective);
      let midPhase = smoothstep(midStart,midStart+${MIDDLE.width}.0,effective);
      fade *= ${level === 0 ? 'select(1.0-nearPhase,1.0-smoothstep(42.0,77.0,d),kind>=5.5)' :
        level === 1 ? 'nearPhase*(1.0-midPhase)' : shadow ? '1.0-smoothstep(880.0,1320.0,d)' : 'midPhase'};
      if(fade<.001){
        vertexOutputs.position=vec4f(2.,2.,2.,1.);
        return vertexOutputs;
      }
      var uv = vertexInputs.uv;
      var world: vec3f;
      var layer = 0.0;
      var n = vec3f(0.0,1.0,0.0);
      ${shadow ? `
        let sun = uniforms.sunlight;
        let axis = select(vec2f(0.,1.),-normalize(sun.xz),length(sun.xz)>.001);
        let reach = h*clamp(length(sun.xz)/max(.27,sun.y+length(sun.xz)*dot(ground.xy,axis)),.08,2.2);
        let offset = axis*(uv.y*(reach+diameter*1.55)-diameter*.77)
          +vec2f(axis.y,-axis.x)*(uv.x-.5)*diameter*1.64;
        world = base+vec3f(offset.x,dot(offset,ground.xy)+.11,offset.y);
        uv = vec2f((uv.x-.5)*1.64,dot(offset,axis)/diameter);
        layer = reach/diameter;` : close ? `
        let angle = seed*6.283185;
        let rot = mat2x2f(cos(angle),sin(angle),-sin(angle),cos(angle));
        let p = vertexInputs.position;
        let bark=select(0.,1.,vertexInputs.part<.5);
        let branch=sin(dot(p,vec3f(12.7,27.2,9.1))+angle*3.);
        var radius=p.xz*(1.+bark*(fract(seed*19.)-.5)*.31+(1.-bark)*branch*.095);
        var treeHeight=p.y*h;
        ${level===1?`
        let shoulder=p.y*(1.-p.y)*(1.-bark);
        radius*=1.+vec2f(1.,-.72)*shoulder*(fract(seed*23.4)-.5)*1.05;
        treeHeight+=h*shoulder*(fract(seed*8.17)-.5)*.34;`:''}
        let radial = rot*(radius+vec2f((fract(seed*5.782)-.5)*.13,.033*sin(p.y*5.0+angle))*p.y)*diameter;
        world = base+vec3f(radial.x,treeHeight,radial.y);
        let outward = rot*vertexInputs.normal.xz;
        n = vec3f(outward.x,vertexInputs.normal.y,outward.y);
        layer = vertexInputs.part;` : `
        diameter *= 1.0+.55*smoothstep(3000.0,7000.0,d);
        let a = length(dir.xz);
        let b = max(0.0,dir.y);
        let across = select(vec3f(1.,0.,0.),vec3f(dir.z,0.,-dir.x)/max(a,.0001),a>.0001);
        let vertical = cross(dir,across);
        world = centre+across*((uv.x-.5)*diameter/.82)+vertical*((uv.y-.5)*(a*h+b*diameter)/.82);
        layer = atan2(b*diameter,max(.001,a*h))*1.909859;
        if (fract(seed*13.0)>.5) { uv.x = 1.0-uv.x; }
        n = dir;`}
      let slope=clamp(dot(normalize(vec3f(-ground.x,1.,-ground.y)),uniforms.sunlight),0.,1.);
      vertexOutputs.stand=vec4f(base.xz,slope,h*uniforms.pixels/d);
      vertexOutputs.viewRay=uniforms.cameraPosition-world;
      vertexOutputs.tree = vec4f(kind,seed,shape.w,layer);
      vertexOutputs.texcoord = uv;
      vertexOutputs.lighting = n;
      vertexOutputs.shade = vec4f((world.y-base.y)/h,ground.z,fade,d);
      vertexOutputs.treePosition=world;
      // Keep the source view-space rounding for stem-relative dithering
      // and projected coverage at the 1-pixel crown boundary.
      let mv=uniforms.view*vec4f(world,1.);
      vertexOutputs.position=uniforms.projection*mv;
      vertexOutputs.crownOffset=vec2f(0.);
      ${shadow?'':`
      if(fade<.999){
        // Keep the transition anchored to this stem at both LODs.
        let mid=uniforms.view*vec4f(-eye,0.);
        vertexOutputs.crownOffset=uniforms.pixels*(mv.xy-mid.xy*(mv.z/min(-.1,mid.z)));
      }`}
    }
  `;
  const fragment = varyings + (shadow ? `
    uniform shadowPower: f32;
    uniform crownShadows: f32;
    @fragment
    fn main(input: FragmentInputs) -> FragmentOutputs {
      let uv = input.texcoord;
      let contact = exp(-dot(uv,uv)*9.0);
      let p = vec2f(uv.x,(uv.y-input.tree.w*.58)/(.92+input.tree.w*.84));
      let projected = 1.0-smoothstep(.045,.32,dot(p,p));
      let longShadow=1.-uniforms.crownShadows*(1.-smoothstep(115.,150.,input.shade.w));
      let alpha = (.43*contact+.47*projected*longShadow*smoothstep(.01,.28,uniforms.sunlight.y))*input.shade.z*uniforms.shadowPower;
      fragmentOutputs.color = vec4f(.009,.013,.016,min(.73,alpha));
    }` : `
    ${field?`
    uniform shadowNear:mat4x4f;
    uniform shadowFar:mat4x4f;
    uniform groundEye:vec4f;
    uniform shadowParams:vec4f;
    uniform cloudSolar:vec4f;
    uniform cameraPosition:vec3f;
    ${groundTransmissionWGSL}`:''}
    ${detailWeightWGSL}
    uniform crownWeights:vec4f;
    uniform priorGrid0:vec4f;
    uniform priorGrid1:vec4f;
    uniform groundGrid0:vec4f;
    uniform groundGrid1:vec4f;
    uniform groundMip:vec4f;
    var stand0Sampler:sampler;
    var stand0:texture_2d<f32>;
    var stand1Sampler:sampler;
    var stand1:texture_2d<f32>;
    fn standColour(stem:vec2f)->vec4f{
      var result=vec4f(0.);
      ${[0,1].map(i=>`{
       let grid=uniforms.groundGrid${i};
       let uv=stem*grid.xy+grid.zw;
       let edge=min(uv,1.-uv);
       if(result.a<1. && min(edge.x,edge.y)>0.){
        let transition=uniforms.crownWeights.${i?'zw':'xy'};
        let incoming=incomingWeight(stem,uniforms.priorGrid${i},transition);
        let weight=(1.-result.a)*smoothstep(0.,uniforms.groundMip.z,min(edge.x,edge.y))*incoming;
        let sample=textureSampleLevel(stand${i},stand${i}Sampler,uv,uniforms.groundMip[${i}]).rgb;
        result+=vec4f(sample,1.)*weight;
       }
      }`).join('')}
      return result;
    }
    uniform variation: f32;
    uniform debugLod: f32;
    uniform fogDensity: f32;
    uniform haze: vec3f;
    ${close?`var branchMapSampler:sampler;
    var branchMap:texture_2d<f32>;`:''}
    var treesSampler: sampler;
    var trees: texture_2d<f32>;
    @fragment
    fn main(input: FragmentInputs) -> FragmentOutputs {
      let palette = array<vec3f,8>(${u.palette.value.map(c=>`vec3f(${c.r},${c.g},${c.b})`).join(',')});
      let kind = i32(input.tree.x+.5);
      let seed = input.tree.y;
      let layer = input.tree.w;
      let uv = input.texcoord;
      var albedo = palette[clamp(kind,0,7)];
      var n = normalize(input.lighting);
      var variation = 1.0;
      ${close ? `
        let spray = textureSample(trees,treesSampler,uv).rg;
        let world=input.treePosition;
        let grainUV=world.xz+world.y*vec2f(.035,-.018);
        let bark=textureSample(branchMap,branchMapSampler,grainUV*.087).rgb;
        let cluster=world.xz+world.y*vec2f(.83,1.13);
        let coarse=textureSample(branchMap,branchMapSampler,cluster/159.).rgb;
        let fine=textureSample(branchMap,branchMapSampler,(cluster.yx-world.y*1.64)/68.).rgb;
        if (layer<.5) {
          let birch=kind==2 || kind==3;
          albedo=select(vec3f(.119,.074,.043),vec3f(.45,.42,.35),birch);
          if(kind==1){
            let copper=smoothstep(.28,.78,input.shade.x+.21*(bark.b-.5));
            albedo=mix(albedo,vec3f(.215,.111,.059),copper*(.52+.42*fract(seed*13.2)));
          }
          albedo*=(.64+bark.b*.58)*select(1.,1.-.58*smoothstep(.63,.81,bark.b),birch);
          n+=.36*vec3f(bark.r-.5,0.,bark.g-.5);
        } else if (layer<1.5) {
          let leaf = select(spray.r,spray.g,kind>=2);
          if (leaf<.205) {discard;}
          variation = .48+leaf*.74;
        } else if(layer<2.5){
          let clump=coarse.b*.68+fine.b*.32;
          variation=.96+(clump-.42)*mix(.62,1.05,smoothstep(7.,25.,input.stand.w));
          let bump=(coarse.rg-.5)*1.25+(fine.gr-.5)*.72;
          n+=vec3f(bump.x,.52*(clump-.42),bump.y);
          let grazing=abs(dot(normalize(n),normalize(input.viewRay)));
          if(clump<.37-.36*grazing){discard;}
        } else if (abs(uv.x-.5)>.5-.46*uv.y) {discard;}` : `
        let dx=dpdx(uv);
        let dy=dpdy(uv);
        let mip=clamp(.5*log2(max(dot(dx,dx),dot(dy,dy))*9216.+.0001),0.,4.);
        let row = min(floor(layer),2.0);
        let base = vec2f(f32(kind),row+floor(seed*2.0)*4.0);
        let coord = (clamp(uv,vec2f(.084),vec2f(.916))+base)*.125;
        let tree = mix(textureSampleLevel(trees,treesSampler,coord,mip),
          textureSampleLevel(trees,treesSampler,coord+vec2f(0.0,.125),mip),layer-row);
        if (tree.a<.215) {discard;}
        var normalXY = (tree.rg/tree.a-vec2f(.502))*2.48;
        if(fract(seed*13.)>.5){normalXY.x=-normalXY.x;}
        let across = select(vec3f(1.,0.,0.),normalize(vec3f(n.z,0.,-n.x)),length(n.xz)>.0001);
        n = across*normalXY.x+cross(n,across)*normalXY.y+n*sqrt(max(.03,1.0-dot(normalXY,normalXY)));
        variation = clamp(tree.b/tree.a*1.44,.44,1.17);`}
      let cell=floor(input.crownOffset*input.position.w+vec2f(seed,fract(seed*7.3)));
      let grain = fract(52.982*fract(dot(cell,vec2f(.06711056,.00583715)))+seed);
      if (input.shade.z<.999 && ${level===1?'1.0-grain':'grain'} > input.shade.z) {discard;}
      var stand=vec3f(.046,.067,.034);
      if(${close?'layer>=.5':'true'}){
       let surface=standColour(input.stand.xy);
       let colour=surface.rgb/max(surface.a,.001);
       let weights=vec3f(.2126,.7152,.0722);
       let luma=dot(colour,weights);
       let green=colour.g-(colour.r+colour.b)*.5;
       let confidence=surface.a*smoothstep(-.012,.012,green)*(1.-smoothstep(.20,.34,luma));
       var chroma=clamp(colour/max(luma,.01),vec3f(.58,.90,.35),vec3f(1.12,1.18,.94));
       let photo=uniforms.groundMip.w>0.;
       if(photo){chroma=mix(vec3f(1.),min(chroma,vec3f(.94,1.18,.80)),.52);}
       let leaf=dot(albedo,weights);
       let luminance=clamp(luma,select(.040,.054,photo),select(.105,.21,kind>5));
       let influence=mix(select(.38,.51,photo),.81,smoothstep(190.,920.,input.shade.w));
       let matched=mix(albedo,leaf*chroma,.74)*mix(1.,clamp(luminance/leaf,.30,1.20),influence);
       albedo=mix(albedo,matched,confidence);
       stand=mix(stand,chroma*luminance,.84*confidence);
      }
      n=normalize(n);
      let daylight = smoothstep(-.12,.27,uniforms.sunlight.y);
      let direct = max(0.0,dot(n,uniforms.sunlight)*.87+.13);
      let back = .15*pow(max(0.,dot(-normalize(input.viewRay),uniforms.sunlight)),3.)*(1.-direct);
      let level = ${close?'input.shade.x':'clamp(input.shade.x,.32,1.)'};
      let ao = 1.0-(.27+.29*input.shade.y)*(1.0-smoothstep(.10,.96,level));
      let tint = mix(vec3f(1.0),vec3f(.92+.21*seed,1.0,1.10-.28*seed)*input.tree.z,uniforms.variation);
      let cloudLight=${field?'groundCloudTransmission(input.treePosition,uniforms.cameraPosition)':'1.'};
      let slopeLight=mix(.54,1.04,smoothstep(0.,.81,input.stand.z));
      let irradiance = vec3f(.32,.38,.45)+vec3f(1.11,1.04,.89)*(direct+back)*cloudLight*daylight*slopeLight;
      var rgb = albedo*variation*ao*tint*irradiance*mix(.07,1.0,daylight);
      ${close?'':`
       let tiny=1.-smoothstep(1.,6.5,input.stand.w);
       let regional=smoothstep(3000.,6300.,input.shade.w);
       stand*=(.50+input.stand.z*.71*cloudLight)*mix(.07,1.,daylight);
       rgb=mix(rgb,stand,min(.89,.68*tiny+.31*regional));`}
      if (uniforms.debugLod>.5) { rgb = vec3f(${['1.0,.21,.07','.11,.84,.21','.08,.41,1.0','.76,.15,.83'][level]}); }
      let depth = uniforms.fogDensity/input.position.w;
      let color = mix(pow(uniforms.haze,vec3f(2.2)),max(vec3f(0.),rgb),exp(-depth*depth));
      fragmentOutputs.color = vec4f(color,1.0);
    }`);
  const material = shader(scene,source,attributes,['viewProjection','view','projection','cameraPosition'],vertex,fragment);
  return {material, update() {
    material.setVector3('sunlight',u.sun.value).setFloat('pixels',u.projection.value);
    for (const name of ['lodScale','growth','rangeEnd','density','halfDensity','bankStart','streamClock']) {
      material.setFloat(name,u[name].value);
    }
    if (shadow) material.setFloat('shadowPower',u.shadowPower.value)
      .setFloat('crownShadows',scene.sceneryShadows?.trees?scene.sceneryShadows.power:0);
    else {
      material.setFloat('variation',u.variation.value).setFloat('debugLod',u.debugLod.value);
      material.setFloat('fogDensity',scene.fogDensity).setColor3('haze',scene.fogColor);
      const trees=getTexture(close ? u.sprayMap.value : u.crownMap.value);
      material.setTexture('trees',trees);
      if(field?.atlas){
        material.setTexture('cloudAtlas',field.atlas)
          .setMatrix('shadowNear',field.matrices[0]).setMatrix('shadowFar',field.matrices[1])
          .setVector4('cloudSolar',field.solar).setVector4('shadowParams',field.params).setVector4('groundEye',field.groundEye);
      }
      if(close)material.setTexture('branchMap',getTexture(u.branchMap?.value)??trees);
      const maps=u.terrainColourMaps?.value,grids=u.terrainColourGrids?.value,mip=u.terrainColourMip?.value;
      for(let i=0;i<2;i++){
        const grid=grids?.[i],map=getTexture(maps?.[i]);
        const t=maps?.[i]?.userData?.terrainBlend,b=t?.prior;
        if(i===0){photoWeights.x=t?.mix??1;photoWeights.y=t?.edge??1;}
        else{photoWeights.z=t?.mix??1;photoWeights.w=t?.edge??1;}
        material.setVector4('priorGrid'+i,b?oldBoxes[i].set(b.minX,b.minZ,b.maxX,b.maxZ):empty);
        material.setTexture('stand'+i,map??trees);
        material.setVector4('groundGrid'+i,map&&grid?grid:empty);
      }
      material.setVector4('crownWeights',photoWeights);
      material.setVector4('groundMip',lods.set(mip?.[0]??0,mip?.[1]??0,u.terrainColourFeather?.value??.045,u.terrainPhoto?.value?1:0));
    }
  }};
}

function airflow(scene, source) {
  const varyings = `
    varying tint: vec4f;
    varying trail: vec2f;
    varying distant: f32;
  `;
  const vertex = instanceInputs + varyings + `
    uniform viewport: vec2f;
    uniform aircraftPosition: vec3f;
    @vertex fn main(input: VertexInputs) -> FragmentInputs {
      let startPoint = vertexInputs.world0;
      let endPoint = vertexInputs.world1;
      let p = vertexInputs.position.xy;
      let tail = uniforms.viewProjection*vec4f(startPoint.xyz,1.0);
      let head = uniforms.viewProjection*vec4f(endPoint.xyz,1.0);
      let progress = mix(vertexInputs.world3.x,vertexInputs.world3.y,p.x);
      let far = smoothstep(550.0,1500.0,distance((startPoint.xyz+endPoint.xyz)*.5,uniforms.aircraftPosition));
      vertexOutputs.tint = vertexInputs.world2;
      vertexOutputs.trail = vec2f(progress,p.y);
      vertexOutputs.distant = far;
      let direction = (head.xy/max(head.w,.0001)-tail.xy/max(tail.w,.0001))*uniforms.viewport;
      let normal = vec2f(-direction.y,direction.x)/max(length(direction),.01);
      let width = mix(1.25,3.1,vertexInputs.world2.w)*mix(.56,1.0,progress)*startPoint.w*mix(1.10,.88,far);
      let clip = mix(tail,head,p.x);
      vertexOutputs.position = select(vec4f(2.0,2.0,2.0,1.0),
        clip+vec4f(p.y*normal*width*clip.w/uniforms.viewport,0.0,0.0),tail.w>0.0 && head.w>0.0);
    }`;
  const fragment = varyings + `
    uniform farBrightness: f32;
    @fragment fn main(input: FragmentInputs) -> FragmentOutputs {
      let side = abs(input.trail.y);
      let head = smoothstep(.70,1.0,input.trail.x);
      let leading = mix(input.tint.rgb,vec3f(1.0),head*.27);
      let edge = mix(vec3f(.022,.035,.062),input.tint.rgb,.40);
      let color = mix(edge,leading,1.0-smoothstep(.20,.74,side));
      let gap = smoothstep(.80,.98,fract(input.trail.x*3.15));
      let sink = smoothstep(.12,.34,input.tint.b-input.tint.g)*smoothstep(.12,.44,input.tint.b-input.tint.r);
      let contrast = mix(1.0,uniforms.farBrightness*(1.16+.34*sink),input.distant);
      let opacity = min(1.0,input.tint.a*contrast);
      let alpha = smoothstep(0.0,.44,input.trail.x)*(1.0-smoothstep(.53,1.0,side))*opacity*
        mix(.54,1.0,head)*(1.0-input.distant*gap*.54);
      fragmentOutputs.color = vec4f(color,alpha);
    }`;
  const material = shader(scene,source,['position'],['viewProjection'],vertex,fragment);
  const u = source.uniforms;
  return {material,update() {
    material.setVector2('viewport',u.viewport.value).setVector3('aircraftPosition',u.aircraftPosition.value)
      .setFloat('farBrightness',u.farBrightness.value);
  }};
}

function propeller(scene, source) {
  const vertex = `
    attribute position: vec3f;
    attribute uv: vec2f;
    varying disc: vec2f;
    uniform worldViewProjection: mat4x4f;
    @vertex fn main(input: VertexInputs) -> FragmentInputs {
      vertexOutputs.disc = vertexInputs.uv*2.0-vec2f(1.0);
      vertexOutputs.position = uniforms.worldViewProjection*vec4f(vertexInputs.position,1.0);
    }`;
  const fragment = `
    varying disc: vec2f;
    uniform blend: f32;
    uniform sweep: f32;
    uniform disk: f32;
    uniform bladeCount: f32;
    uniform widths: vec2f;
    uniform baseColor: vec3f;
    uniform tipColor: vec3f;
    @fragment fn main(input: FragmentInputs) -> FragmentOutputs {
      let p = input.disc;
      let r = length(p);
      let edge = max(fwidth(r),.003);
      let radial = smoothstep(.13,.21,r)*(1.0-smoothstep(.96-edge,1.0,r));
      let phase = atan2(p.y,p.x)*uniforms.bladeCount;
      let distanceToBlade = abs(atan2(sin(phase),cos(phase)))/uniforms.bladeCount;
      let width = mix(uniforms.widths.x,uniforms.widths.y,smoothstep(.2,.95,r));
      let sweep = uniforms.sweep*.5+width;
      let arc = 1.0-smoothstep(sweep,sweep+.035,distanceToBlade);
      let coverage = mix(arc*width/max(sweep,.01),width*uniforms.bladeCount/3.141593,uniforms.disk);
      let color = mix(uniforms.baseColor,uniforms.tipColor,smoothstep(.91,.94,r));
      fragmentOutputs.color = vec4f(color,radial*uniforms.blend*coverage*.72);
    }`;
  const material = shader(scene,source,['position','uv'],['worldViewProjection'],vertex,fragment);
  const u = source.uniforms;
  return {material,update() {
    material.setVector2('widths',u.widths.value).setColor3('baseColor',u.baseColor.value).setColor3('tipColor',u.tipColor.value);
    for (const name of ['blend','sweep','disk','bladeCount']) material.setFloat(name,u[name].value);
  }};
}

// The source widths and flow vectors follow the mapped banks. Horizon samples
// describe the valley ridges reflected at grazing angles in eight directions.
function river(scene, source) {
  const varyings = `
    varying point: vec3f;
    varying channel: vec4f;
    varying speed: vec3f;
    varying ridgeA: vec4f;
    varying ridgeB: vec4f;
  `;
  const vertex = varyings + `
    attribute position: vec3f;
    attribute uv: vec2f;
    attribute flowDirection: vec2f;
    attribute riverSlope: f32;
    attribute channelWidth: f32;
    attribute reachEnd: f32;
    attribute horizonA: vec4f;
    attribute horizonB: vec4f;
    uniform world: mat4x4f;
    uniform viewProjection: mat4x4f;
    @vertex fn main(input: VertexInputs) -> FragmentInputs {
      let p = uniforms.world*vec4f(vertexInputs.position,1.0);
      vertexOutputs.point = p.xyz;
      vertexOutputs.channel = vec4f(vertexInputs.uv,vertexInputs.channelWidth,vertexInputs.reachEnd);
      vertexOutputs.speed = vec3f(vertexInputs.flowDirection,vertexInputs.riverSlope);
      vertexOutputs.ridgeA = vertexInputs.horizonA;
      vertexOutputs.ridgeB = vertexInputs.horizonB;
      vertexOutputs.position = uniforms.viewProjection*p;
    }`;
  const fragment = varyings + `
    uniform cameraPosition: vec3f;
    uniform sun: vec3f;
    uniform sky: vec3f;
    uniform seconds: f32;
    @fragment fn main(input: FragmentInputs) -> FragmentOutputs {
      let uv = input.channel.xy;
      let width = input.channel.z;
      let bank = min(uv.x,1.0-uv.x)*width;
      let across = (uv.x-.5)*width;
      let depth = smoothstep(.2,min(22.0,width*.46),bank);
      let flow = normalize(input.speed.xy);
      let downstream = uv.y-uniforms.seconds*(.6+min(input.speed.z*18.0,1.4));
      let bend = 3.0*sin(downstream*.046)*cos(across*.083);
      let ripple = vec2f(.052*cos(.2*downstream+across*.12+bend),.038*cos(across*.31-.72*downstream+2.0*bend));
      let tilt = flow*ripple.x + vec2f(-flow.y,flow.x)*ripple.y;
      let n = normalize(vec3f(tilt.x,1.0,tilt.y));
      let view = normalize(uniforms.cameraPosition-input.point);
      let reflected = reflect(-view,n);
      let az = fract(atan2(reflected.z,reflected.x)/6.2831853)*8.0;
      let ridge = array<vec4f,2>(input.ridgeA,input.ridgeB);
      let k = i32(az);
      let j = (k+1)%8;
      let skyline = mix(ridge[k/4][k%4],ridge[j/4][j%4],fract(az));
      let skyWeight = smoothstep(skyline-.035,skyline+.035,asin(clamp(reflected.y,-1.0,1.0)));
      let fresnel = .021+.979*pow(1.0-clamp(dot(view,n),0.0,1.0),5.0);
      let reflectedColor = mix(vec3f(.22,.28,.26),uniforms.sky,skyWeight);
      let bed = mix(vec3f(.42,.42,.33),vec3f(.17,.35,.33),depth);
      let glint = 1.7*pow(max(dot(n,normalize(view+uniforms.sun)),0.0),140.0)*max(0.0,uniforms.sun.y);
      let color = mix(bed,reflectedColor,fresnel)+vec3f(1.0,.86,.63)*glint;
      let d = distance(uniforms.cameraPosition,input.point);
      let edge = smoothstep(0.0,clamp(width*.16,1.0,16.0),bank);
      let ends = smoothstep(0.0,clamp(width*.55,5.0,90.0),input.channel.w);
      let coverage = mix(mix(.32,.77,depth),.16+.36*fresnel,smoothstep(130.0,1000.0,d));
      fragmentOutputs.color = vec4f(color,edge*ends*coverage*(1.0-smoothstep(6500.0,9000.0,d)));
    }`;
  const material = shader(scene,source,
    ['position','uv','flowDirection','riverSlope','channelWidth','reachEnd','horizonA','horizonB'],
    ['world','viewProjection','cameraPosition'],vertex,fragment);
  return {material,update() {
    material.setFloat('seconds',source.uniforms.time.value).setVector3('sun',source.uniforms.sunDirection.value)
      .setColor3('sky',scene.fogColor);
  }};
}

export function createFlightShader(scene, source, object, getTexture) {
  if (source.name.startsWith('RidgeWings vegetation ')) return forest(scene,source,getTexture);
  if (object?.name === 'soaring airflow') return airflow(scene,source);
  if (object?.name === 'PROPELLER_EXPOSURE') return propeller(scene,source);
  if (object?.geometry?.attributes.riverSlope) return river(scene,source);
  return null;
}
