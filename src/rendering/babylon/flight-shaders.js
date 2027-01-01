import {terrain9} from './m9-terrain.js';
import {m9PhotoWGSL} from './m9-photo.js';
import {pavement83} from '../../scenery/bjorli/m83-pavement.js';
import {yardsWGSL} from './bjorli-yards.js';
import {surveyVertexDeclarations,surveyVertexSample,surveyFragmentDeclaration} from './te2-ground.js';
import {scanDeclarations,scanSamplers,terrainGrainShader} from './terrain-grain.js';
import {VergeFade} from './verge-fade.js';
import {localBranches,localCrowns,crownLobes,botanicalOutline,atlasOutline,atlasWhorls,branchOptics,coniferResponse} from './bjorli-forest.js';
import {installLandmarkRoof} from './landmark-roof.js';
import {mappedVertex,mappedFragment,urbanFragment} from './urban-buildings.js';
import {GroundMap} from '../../scenery/airfield/ground.js';
import {field as enlb} from '../../scenery/bjorli/field-features.js';
import {m79} from '../../scenery/bjorli/m79.js';
import {m78} from '../../scenery/bjorli/m78.js';
import {grove} from './m78-land.js';
import {m77,fieldWind} from '../../scenery/bjorli/m77.js';
import {crownWind,crownColour} from './m77-light.js';
import {m76} from '../../scenery/bjorli/m76.js';
import {m75} from '../../scenery/bjorli/m74-profile.js';
import {landmarkGlass,joineryVertex,joineryFragment} from './bjorli-glass.js';
import {clubGlass} from './m75-shading.js';
import {valleyDaylight,ledgeVegetation} from './soaring-daylight.js';
import {rockSurfaceWGSL} from './rock-surface.js';
import {bindHorizon,horizonWGSL} from './horizon.js';
import {roadVertex,roadFragment} from './norwegian-roads.js';
import {norwegianVertex,norwegianFragment} from './norwegian-buildings.js';
import {clearingLightWGSL,photoReconstructionWGSL,valleyFloorWGSL} from '../../scenery/terrain/terrain-photo-reconstruction.js';
import {currentWGSL} from './bjorli-river.js';
import {coastNames,coastDeclarations,coastDiscard,bindCoast} from './coast.js';
import {lakeBankWGSL} from './lake-bank.js';
import {terrainDetailEnabled} from './terrain-mosaic.js';
import {enlbMaterials,materialExtent} from '../../scenery/bjorli/te3-trial.js';
import {raumaBankWGSL,sculptedBankWGSL,materialBankWGSL} from './rauma-banks.js';
import {channelWGSL} from './bjorli-banks.js';
import {forestFloorLight,neighbourLight} from './canopy-light.js';
import {scenery21,terrainRealism,groundFunctions,groundMaps,groundShader,elevationWGSL,groundGrade,groundPhotoGrade,canopyWGSL,photoDetailWGSL,groundNoiseWGSL} from './bjorli-ground.js';
import {aerialShader,aerosolPerKm,scenery19} from './aerial-perspective.js';
import {atmosphereTier,regionalLight,norwegianDaylight,mountainDaylight,dynamicSun} from './atmosphere-profile.js';
import {Vector2,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {installMeShaders} from './as33-shaders.js';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {MaterialPluginBase} from '@babylonjs/core/Materials/materialPluginBase.js';
import {NEAR, MIDDLE, SHIFT, GRASS_FADE, LOCAL_GRASS, LOCAL_MEADOW, DEBRIS_FADE} from '../../scenery/vegetation/forest-detail.js';
import {installCloudShadows,skyForScene} from './sky.js';
import {groundTransmissionWGSL,cloudShadeWGSL} from './cloud-shadow.js';
import {ridgeWGSL} from './ridge-light.js';
import {crownBase,crownCutoff,crownTile} from '../../scenery/vegetation/crown-atlas.js';

// Extend Babylon PBR at its WGSL injection points. Each effect has a distinct
// class name so shader variants with different attributes get separate keys.
const materialTrial=terrainDetailEnabled&&enlbMaterials();
const sculptBanks=new URLSearchParams(globalThis.location?.search).get('terrainM2')==='1';
class SurfaceEffect extends MaterialPluginBase {
  constructor(material, name) { super(material, name, 210, {}, true, true); }
  getClassName() { return this.name; }
  isCompatible(language) { return language === ShaderLanguage.WGSL; }
}

// Installed after Terrain, only on world-space receivers using the cloud
// shadow uniforms. The cockpit and other aircraft-relative passes keep
// their own colour paths. Use the actual active eye for mirrors and probes.
const layered=scenery19();
const aerialWGSL=aerialShader(atmosphereTier===3,false);
const valleyAir=aerialShader(atmosphereTier===3,true);
const useValleyAir=field=>layered&&field?.localBudget;
// Sky-lit faces receive bluer diffuse light than sunlit rock. Fade this
// difference with the direct beam as the sun sets or the deck closes.
const slopeColour=`fn slopeColour(beam:f32,up:f32,y:f32)->vec3f{
 let day=smoothstep(-.04,.16,up);
 let warm=1.-smoothstep(.08,.55,up);
 // Preserve diffuse blue skylight on sheltered faces and warm the
 // sunlit side. The existing daylight and deck weights limit contrast.
 ${norwegianDaylight?`// Use receiver elevation, so a ridge keeps its lighting as the eye moves.
 let alpine=smoothstep(650.,1750.,y+uniforms.groundEye.w)*(1.-warm)*uniforms.skyContrast;
 let shade=vec3f(.76,.865,1.025)-vec3f(.065,.045,.065)*alpine;
 let lit=mix(vec3f(1.095,1.055,1.004),vec3f(1.12,1.02,.89),warm)+vec3f(.095,.059,-.018)*alpine;`:
 `let shade=${regionalLight?'vec3f(.76,.865,1.025)':'vec3f(.86,.945,1.075)'};
 let lit=mix(${regionalLight?'vec3f(1.095,1.055,1.004)':'vec3f(1.04,1.017,.994)'},vec3f(1.12,1.02,.89),warm);`}
 ${mountainDaylight?`// A sheltered slope sees cooler sky. Keep direct grazing light
 // warm and avoid deepening shadows under a solid cloud deck.
 let sunlit=clamp(beam,0.,1.);
 let bounce=mix(${valleyDaylight?'vec3f(.73,.83,.93),vec3f(1.38,1.26,1.02)':'vec3f(.79,.84,.94),vec3f(1.14,1.10,1.04)'},sunlit);
 return mix(vec3f(1.),mix(shade,lit,sunlit)*bounce,day*uniforms.skyContrast);`:
 'return mix(vec3f(1.),mix(shade,lit,clamp(beam,0.,1.)),day*uniforms.skyContrast);'}
}`;
class SceneryAir extends SurfaceEffect {
  prepareDefines(defines){defines.FOG=false;}
  getUniforms(){
    return {ubo:[{name:'aerialLight',size:4,type:'vec4'}]};
  }
  bindForSubMesh(buffer,scene){
    const haze=this.linear??=scene.fogColor.clone();
    scene.fogColor.toLinearSpaceToRef(haze,true);
    buffer.updateFloat4('aerialLight',haze.r,haze.g,haze.b,aerosolPerKm(scene.fogDensity));
  }
  getCustomCode(stage){
    if(stage!=='fragment')return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:this.layered?valleyAir:aerialWGSL,
      CUSTOM_FRAGMENT_BEFORE_FOG:`
        finalColor=vec4f(sceneryAir(finalColor.rgb,scene.vEyePosition.xyz,
          fragmentInputs.vPositionW,uniforms.groundEye.w,uniforms.cloudSolar.xyz,uniforms.aerialLight),finalColor.a);`
    };
  }
}

function installWorldLighting(material,source,terrain=false){
  installCloudShadows(material,terrain);
  const field=skyForScene(material.getScene());
  if(field&&source.fog!==false&&(atmosphereTier>0||useValleyAir(field))){
    const air=new SceneryAir(material,'FlightSceneryAir');
    air.layered=useValleyAir(field);
    return air;
  }
}

// Draped road strips use transverse UV for their shoulders and camera-space
// depth for their distance fade. Euclidean distance clips the edges too soon.
class NorwegianBuildings extends SurfaceEffect {
  getAttributes(attributes){
    for(const key of ['uv','facadeDetail','roofDetail'])if(!attributes.includes(key))attributes.push(key);
  }
  getCustomCode(stage){return stage==='vertex'?norwegianVertex:norwegianFragment;}
}

class MappedWalls extends SurfaceEffect {
  getCustomCode(stage){return stage==='vertex'?mappedVertex:mappedFragment;}
}

// Flight uses a hemispheric light without a reflection cube. Recover the
// broad sky reflection missing from rough roofing, using the same live
// irradiance as the diffuse pass. The sun already has its own GGX lobe.
class RoofDaylight extends SurfaceEffect {
  getUniforms(){
    return {ubo:['roofSky','roofLayer'].map(name=>({name,size:4,type:'vec4'}))};
  }
  bindForSubMesh(buffer,scene){
    const sky=skyForScene(scene),fit=sky?.roofSky,layer=sky?.layer;
    buffer.updateFloat4('roofSky',fit?.x??0,fit?.y??0,fit?.z??0,fit?.w??0);
    buffer.updateFloat4('roofLayer',layer?.x??0,layer?.y??0,layer?.z??0,sky?.atlas?1:0);
  }
  getCustomCode(stage){
    if(stage!=='fragment')return null;
    const clouds=this._material.pluginManager.getPlugin('FlightCloudShadows');
    const mask=this.name==='NorwegianRoofLight'
      ?'step(9.,fragmentInputs.rwEave.x)*step(.5,abs(fragmentInputs.rwCover.z-3.))'
      :this.name==='UrbanRoofLight'?'step(.5,fragmentInputs.rwCover.z)':'1.';
    return {
      '!diffuseBase\\+=info\\.diffuse\\*shadow;':`
        diffuseBase+=info.diffuse*shadow;
        #if defined(SPECULARTERM) && defined(HEMILIGHT1) && !defined(REFLECTION)
        if(numLights==2.){
          let roof=${this.name==='FoldedRoofLight'
            ?'smoothstep(-.55,-.05,geometricNormalW.y)'
            :'smoothstep(.38,.70,geometricNormalW.y)*'+mask};
          let view=clamp(dot(normalW,viewDirectionW),0.,1.);
          let reflectedSky=reflect(-viewDirectionW,normalW);
          let mirrorY=reflectedSky.y;
          var skyView=mix(smoothstep(-.35,.45,mirrorY),.5+.5*normalW.y,roughness);
          ${this.name==='FoldedRoofLight'?`
          // Raised zinc ribs share the sky of the surrounding sheet. At
          // subpixel widths their vertical sides otherwise flash black.
          let unresolved=smoothstep(20.,65.,distance(fragmentInputs.vPositionW,scene.vEyePosition.xyz));
          skyView=mix(skyView,max(.64,skyView),unresolved);`:''}
          let f0=reflectivityOut.colorReflectanceF0;
          // Smooth the transition into the roughness limit without
          // damping the entire grazing lobe on pitched roofs.
          let slope=.70*roughness;
          let delta=view-slope;
          let cosine=.5*(view+slope+sqrt(delta*delta+.0016));
          let grazing=pow(max(0.,1.-cosine),5.);
          let fresnel=f0+(max(vec3f(1.-roughness),f0)-f0)*grazing;
          // Broaden the reflected lobe on weathered sheets. Preserve the
          // hemispheric mean and suppress the clear-sky tint under clouds.
          let fit=uniforms.roofSky;
          let width=1.-roughness*roughness;
          let ray=mix(reflectedSky,normalW,1.-width);
          let gradient=dot(fit.xyz,ray-vec3f(0.,.666667,0.));
          var cloud=0.;
          ${clouds?`
          // Project the reflected ray onto the low deck in world space.
          // The outer shadow cascade is already filtered in solar space.
          // This estimates broad cloud cover, without a second sky render.
          let deck=uniforms.roofLayer;
          let height=deck.x+.4*deck.y-fragmentInputs.vPositionW.y;
          if(roof>0. && deck.w>.5 && height>0. && ray.y>.08 && uniforms.cloudSolar.w>0.){
            let point=fragmentInputs.vPositionW+ray*(height/ray.y);
            let clip=uniforms.shadowFar*vec4f(point,1.);
            let uv=clip.xy/clip.w*.5+.5;
            let edge=.5-max(abs(uv.x-.5),abs(uv.y-.5));
            if(edge>0.){
              let gap=cascadeTransmission(uv,1.,100000.);
              cloud=(1.-gap)*smoothstep(0.,.08,edge)*smoothstep(.08,.32,ray.y)
                *smoothstep(0.,150.,height)*uniforms.cloudSolar.w;
            }
          }`:''}
          let directional=mix(clamp(gradient,-.58,.85),.19,cloud);
          let blueSky=fit.w*(1.-cloud)*smoothstep(.0,.55,ray.y);
          // The hemisphere already includes blue fill. Desaturate the
          // reflected component toward grey on the underside of clouds.
          let grey=vec3f(dot(info.diffuse,vec3f(.2126,.7152,.0722)));
          let incident=mix(grey,info.diffuse,.25+.75*blueSky);
          let skyColour=incident*(vec3f(1.)+vec3f(-.09,.012,.15)*blueSky*width);
          let skyLight=skyColour*(1.+directional*width*.72);
          let returnLight=aoOut.ambientOcclusionColor*skyView*roof*skyLight;
          specularBase+=returnLight*fresnel*(1.-.45*roughness*roughness);
        }
        #endif`
    };
  }
}
class UrbanBuildings extends NorwegianBuildings {
  getUniforms(){return {ubo:[0,1].map(i=>({name:'roofRect'+i,size:4,type:'vec4'}))};}
  getSamplers(samplers){samplers.push('roofMap0','roofMap1');}
  bindForSubMesh(buffer){
    for(let i=0;i<2;i++){
      const layer=this.layers?.[i];
      const rect=layer?.rect.value;
      if(layer?.enabled.value)buffer.updateFloat4('roofRect'+i,rect.x,rect.y,rect.z,rect.w);
      else buffer.updateFloat4('roofRect'+i,0,0,0,0);
      buffer.setTexture('roofMap'+i,this.lookup(layer?.map.value??this.blank));
    }
  }
  getCustomCode(stage){return stage==='vertex'?norwegianVertex:urbanFragment;}
}

// Recover individual fracture planes from screen derivatives. Blend with
// rounded vertex normals so a chipped edge still catches skylight.
class WeatheredStone extends SurfaceEffect {
  getCustomCode(stage){
    if(stage!=='fragment')return null;
    const slabs=this.name==='ENLBRiverStone';
    return {...(slabs?{CUSTOM_FRAGMENT_DEFINITIONS:groundNoiseWGSL}:{}),CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
      let rockP=fragmentInputs.vPositionW;
      let rockDx=dpdx(rockP);
      let rockDy=dpdy(rockP);
      let rockScale=max(length(rockDx),length(rockDy));
      let rockPlane=cross(rockDx,rockDy);
      let facet=rockPlane*sign(dot(rockPlane,normalW))*inverseSqrt(max(dot(rockPlane,rockPlane),1e-18));
      let detail=1.-smoothstep(.035,.28,rockScale);
      ${slabs?`
      let stoneZone=smoothstep(0.,35.,${materialExtent}.-max(abs(rockP.x),abs(rockP.z)));
      let originalMineral=surfaceAlbedo;
      let originalFacet=normalW;
      if(stoneZone<1.){`:''}
      let band=dot(rockP,vec3f(4.7,16.4,-2.9))+1.5*sin(rockP.x*4.+rockP.z*6.);
      let speckle=sin(rockP.z*33.+rockP.y*25.)*sin(rockP.x*47.-rockP.y*19.);
      let quartz=smoothstep(.86,.99,sin(band+.46*speckle));
      surfaceAlbedo*=1.+detail*(.14*speckle+.077*sin(band*.46)-.22*smoothstep(.76,.97,cos(band)));
      surfaceAlbedo+=vec3f(.062,.057,.05)*quartz*detail;
      normalW=normalize(mix(normalW,facet,.54)+detail*.085*vec3f(speckle,quartz,-speckle));
      ${slabs?`
      }
      if(stoneZone>0.){
       // Different oblique projections keep veins from lining up across
       // river stones. Attenuate the smaller inclusions before aliasing.
       let mineralUV=rockP.xz+rockP.y*vec2f(.68,-1.08);
       let inclusion=groundNoise(mineralUV*2.7);
       let chipFade=1.-smoothstep(.012,.055,rockScale);
       let chip=(groundNoise((rockP.xy-.58*rockP.zy)*11.+inclusion)-.5)*chipFade;
       let mica=smoothstep(.61,.89,inclusion+.52*chip);
       let mineral=originalMineral*mix(vec3f(.76,.784,.82),vec3f(1.08,1.04,.94),inclusion);
       let grain=mix(originalMineral,mineral*(1.+.56*chip)+vec3f(.027,.025,.022)*mica,detail);
       surfaceAlbedo=mix(surfaceAlbedo,grain,stoneZone);
       let chipped=mix(originalFacet,facet,.52)+.09*chip*vec3f(1.,.36,-.81);
       normalW=normalize(mix(normalW,chipped,stoneZone));
      }`:''}`};
  }
}

class NorwegianRoads extends SurfaceEffect {
  getAttributes(attributes){if(!attributes.includes('uv'))attributes.push('uv');}
  getCustomCode(stage){return stage==='vertex'?roadVertex:roadFragment;}
}

// Keep the survey-scale wear map independent of the repeating asphalt UVs.
class AirfieldPavement extends SurfaceEffect {
  getAttributes(attributes){if(!attributes.includes('uv'))attributes.push('uv');}
  getSamplers(samplers){samplers.push('pavementWear');}
  bindForSubMesh(buffer){buffer.setTexture('pavementWear',this.texture);}
  getCustomCode(stage){
    const apron=this.name==='BjorliApron';
    const scanned=pavement83&&this.name!=='MoldeStrip';
    if(stage==='vertex')return {
      CUSTOM_VERTEX_DEFINITIONS:`
        #ifndef UV1
        attribute uv: vec2f;
        #endif
        varying pavementUV: vec2f;`,
      CUSTOM_VERTEX_MAIN_BEGIN:apron
        ? 'vertexOutputs.pavementUV=(vertexInputs.uv*3.+vec2f(46.,-10.))/vec2f(79.,59.);'
        : 'vertexOutputs.pavementUV=vertexInputs.uv;'
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS:`
        varying pavementUV: vec2f;
        var pavementWearSampler: sampler;
        var pavementWear: texture_2d<f32>;`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS:`
        let wearUV=fragmentInputs.pavementUV;
        let wear=textureSample(pavementWear,pavementWearSampler,wearUV);
        ${this.name==='MoldeStrip'?`
        let along=min(wearUV.y,1.-wearUV.y);
        let track=(abs(wearUV.x-.5)-.07)/.055;
        let rubber=exp(-track*track)*smoothstep(.025,.07,along)*(1.-smoothstep(.16,.28,along));
        surfaceAlbedo=mix(surfaceAlbedo*(1.-rubber*.23),wear.rgb,wear.a);`:`
        let aggregate=clamp((surfaceAlbedo-vec3f(.063))*2.25+vec3f(.063),vec3f(.018),vec3f(.16));
        let worn=aggregate*(.18+1.04*wear.r+.22*(wear.b-.5));
        surfaceAlbedo=worn*${apron?'vec3f(1.42,1.38,1.29)':'vec3f(.86,.89,.92)'}*
          mix(vec3f(1.),vec3f(1.28,1.15,.88),wear.g);
        ${scanned?`// The diffuse map is linear here. Keep aggregate contrast at the
        // scale of the stone and use the unique wear map for larger patterns.
        let sealedFilm=${apron?'0.':'1.-wear.a'};
        let aggregateContrast=clamp((aggregate.g-.063)*4.,-.15,.22);
        let dryFines=wear.g*wear.g;
        let exposure=clamp(1.+(wear.r-.76)*.95+aggregateContrast+.09*(wear.b-.5),.51,1.37);
        surfaceAlbedo*=exposure*(1.-.31*sealedFilm);
        surfaceAlbedo=mix(surfaceAlbedo,vec3f(.171,.146,.109),dryFines*.72);`:
        enlb.m79?`let across79=abs(wearUV.x-.5);
        let wheel79=1.-smoothstep(.012,.087,abs(across79-.092));
        let touchdown79=smoothstep(.012,.095,wearUV.y)*(1.-smoothstep(.16,.34,wearUV.y))
          +smoothstep(.66,.84,wearUV.y)*(1.-smoothstep(.905,.988,wearUV.y));
        let exposed79=smoothstep(.38,.51,across79);
        let grit79=clamp(1.+(wear.r-.52)*.85+(aggregate.g-.064)*3.8,.61,1.42);
        surfaceAlbedo*=grit79*${apron?'vec3f(.81,.84,.85)':'mix(vec3f(.52,.59,.64),vec3f(1.14,1.05,.91),exposed79)*(1.-wheel79*(.14+.31*touchdown79))'};`:''}`}`,
      ...(scanned?{
        '!var roughness: f32=reflectivityOut\\.roughness;':`
          var roughness: f32=clamp(reflectivityOut.roughness+.08*dryFines-.24*sealedFilm+.045*(wear.b-.5),.52,.98);
          microSurface=1.-roughness;`
      }:{})
    };
  }
}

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
const focusClips=['focusClip','focusClip1','focusClip2','focusClip3'];
function groundCode(detail,arrival,survey,materials){
  const code=groundShader(detail,survey,materials);
  return arrival?code.replaceAll('fragmentInputs.vPositionW.y','(fragmentInputs.vPositionW.y-uniforms.siteFrame.w)'):code;
}
class Terrain extends SurfaceEffect {
  getUniforms() {
    return {ubo: [...(this.substrate?[{name:'substrateReady',size:1,type:'float'}]:[]),{name:'airfieldPhoto',size:1,type:'float'},{name:'sceneryJitter',size:2,type:'vec2'},...(this.mountain?[{name:'skyContrast',size:1,type:'float'}]:[]),...['tileClip',...(this.data?.siteFrame?['siteFrame']:[]),...(this.coast?[...coastNames.map(n=>n+'Box'),'lakePixels']:[]),...focusClips,'canopyBox', 'runwayFrame', 'runwaySize','lakeBounds',...(this.bank?['shoreBox']:[]),'forestSun','terrainFog','elevationBox','photoParentGrid','photoOldBox','photoBlend'].map(name => ({name, size: 4, type: 'vec4'}))]};
  }
  getSamplers(names){
    if(this.coast||this.lake)names.push('lakeMask');
    if(this.ground)names.push('crownRelief',...groundMaps.map(n=>'field_'+n));
    else if(this.scans)names.push(...scanSamplers);
    if(this.substrate&&!this.ground)names.push('substrate');
    if(this.ground?.rocks)names.push('rockMap');
    if(this.survey)names.push('field_survey');
    if(this.slope)names.push('fieldSlope');
    if(this.blend)names.push('photoParent');
  }
  bindForSubMesh(buffer,scene) {
    const jitter=scene.activeCamera?.sceneryJitter;
    buffer.updateFloat2('sceneryJitter',jitter?.x??0,jitter?.y??0);
    if(this.mountain)buffer.updateFloat('skyContrast',this.mountain.slopeContrast??1);
    if(this.blend){
      const t=this.blend,focus=this.data.focusParent;
      const coarse=focus??t.parent,b=coarse?.bounds,prev=t.prior;
      const parent=b&&(focus||t.mix<1)?this.texture(coarse.mesh.material.map):null;
      if(parent){
        const dx=1/(b.maxX-b.minX),dz=-1/(b.maxZ-b.minZ);
        buffer.updateFloat4('photoParentGrid',dx,dz,-b.minX*dx,1-b.minZ*dz);
        buffer.updateFloat4('photoOldBox',prev?.minX??0,prev?.minZ??0,prev?.maxX??0,prev?.maxZ??0);
      }
      buffer.updateFloat4('photoBlend',parent?t.mix:1,t.edge??1,focus&&parent?1:0,0);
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
    if(this.coast)bindCoast(buffer,this.coast,this.data.lake,scene);
    if(this.bank){
      const b=this.bank.window;
      buffer.updateFloat4('shoreBox',b.x,b.y,b.z,b.w);
    }
    if(this.lake){
      const v=this.data.lake.bounds;
      buffer.updateFloat4('lakeBounds',v.x,v.y,v.z,v.w);
      if(!this.coast)buffer.setTexture('lakeMask',this.lake);
    }
    const detail=this.substrate?.failed?this.substrate.standard:this.substrate;
    const detailMap=detail?.ready?this.texture(detail.value):null;
    if(this.ground){
      // The ground scan can still be decoding when the first tile arrives.
      // The five scans and the mask are immutable once ready. Reuse the
      // resolved textures for the flight, reflection and mirror draws.
      if(this.maskSource!==this.ground.mask.value){
        this.maskSource=this.ground.mask.value;
        this.maps=null;
      }
      if(this.ground.rocks)buffer.setTexture('rockMap',this.texture(this.ground.rocks.value));
      if(this.survey){
        buffer.setTexture('field_survey',this.texture(this.survey.value));
        if(this.survey.state==='ready'){
          this.survey.bound=true;
          if(this.materials&&detailMap&&!this.survey.materialBound){
            this.survey.materialBound=true;
            const size=detailMap.getSize?.();
            if(size)this.survey.atlasSize=size.width+'x'+size.height;
          }
        }
      }
      const maps=this.maps??groundMaps.map(name=>this.texture(this.ground[name].value));
      if(this.ground.ready.value && !this.maps && maps.every(Boolean))this.maps=maps;
      // The full terrain pipeline already has 16 fragment textures. Reuse
      // the close soil slot once the packed linear field has decoded.
      // Switch only the M4 material variant, after both atlases are resident.
      // Keep the standard map for arrivals, failed scans and legacy shaders.
      let surface;
      if(this.materials&&detailMap&&!this.substrate.failed&&this.survey?.state==='ready'){
        const survey=this.survey;
        if(survey.surfaceState==='ready'){
          const page=this.texture(survey.surface);
          const size=page?.getSize?.();
          if(size){
            if(size.width===8192&&size.height===4096){
              survey.surfaceMap=page;
              survey.surfaceState='bound';
            }else survey.surfaceState='fallback';
          }
        }
        surface=survey.surfaceMap;
      }
      for(let i=0;i<maps.length;i++){
        const name=groundMaps[i];
        if(name==='normal'&&surface){buffer.setTexture('field_normal',surface);continue;}
        buffer.setTexture('field_'+name,name==='arm'&&detailMap?detailMap:maps[i]??this.crown);
      }
      const sun=this.data.forestRelief.sun;
      buffer.updateFloat4('forestSun',sun.x,sun.y,sun.z,this.ground.ready.value?1:0);
      const c=this.data.forestRelief.canopy;
      buffer.updateFloat4('canopyBox',c?.x??0,c?.z??0,c?.scale??0,c?.power??0);
      buffer.setTexture('crownRelief',c?this.texture(c.map):this.crown);
    }else if(this.scans){
      // Bind a valid placeholder until all scans are usable. No colour
      // or normal contribution while the loader is still decoding.
      if(this.scans.ready&&!this.maps){
        this.maps=[this.texture(this.scans.grass.value),this.texture(this.scans.gravel.value),this.texture(this.scans.color.value)];
      }
      buffer.updateFloat4('forestSun',0,0,0,this.maps?1:0);
      for(let i=0;i<scanSamplers.length;i++){
        buffer.setTexture(scanSamplers[i],this.maps?.[i]??this._material.albedoTexture);
      }
    }
    if(this.substrate){
      if(!this.ground)buffer.setTexture('substrate',detailMap??this._material.albedoTexture);
      buffer.updateFloat('substrateReady',detailMap?1:0);
    }
    buffer.updateFloat('airfieldPhoto',this.data.airfieldPhoto?.value??0);
    const {clipMin,clipMax,runway,siteFrame}=this.data;
    if(siteFrame)buffer.updateFloat4('siteFrame',siteFrame.x,siteFrame.z,1/siteFrame.sx,siteFrame.y);
    for(const name of focusClips){
      const f=this.data[name];
      buffer.updateFloat4(name,f?.minX??1,f?.minZ??1,f?.maxX??-1,f?.maxZ??-1);
    }
    const a = (runway?.headingDeg ?? 0) * Math.PI / 180;
    buffer.updateFloat4('tileClip', clipMin?.x ?? 1, clipMin?.y ?? 1, clipMax?.x ?? -1, clipMax?.y ?? -1);
    buffer.updateFloat4('runwayFrame', runway?.centerX ?? 0, runway?.centerZ ?? 0, Math.sin(a), -Math.cos(a));
    buffer.updateFloat4('runwaySize', (runway?.widthM ?? 0) / 2 - .05, (runway?.lengthM ?? 0) / 2 - .05, this.data.aerialStrength??1,this.data.reliefEnabled?.value??1);
  }
  getAttributes(attributes) { attributes.push('biome'); }
  getCustomCode(stage) {
    if (stage === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute biome: f32;\nvarying landPlants: vec4f; varying landUse: vec4f; varying terrainForm: vec2f;'+
        (this.survey?surveyVertexDeclarations:'')+
        (this.ground?.rocks?'\nvarying rockEvidence: vec4f;\nvar rockMapSampler:sampler; var rockMap:texture_2d<f32>;':''),
      ...(this.ground?.rocks||this.survey?{CUSTOM_VERTEX_UPDATE_WORLDPOS:
        (this.ground?.rocks?'vertexOutputs.rockEvidence=textureSampleLevel(rockMap,rockMapSampler,worldPos.xz/224000.+.5,0.);':'')+
        (this.survey?surveyVertexSample:'')}:{}),
      // Interpolate coverage, never category numbers. In particular a
      // forest/farm boundary contains no intervening heath or meadow.
      CUSTOM_VERTEX_MAIN_BEGIN: `
        let packedLand=u32(vertexInputs.biome);
        let zone=f32(packedLand&7u);
        let margins=vec2f(f32((packedLand>>3u)&255u),f32((packedLand>>11u)&255u))/255.;
        let formCode=f32(packedLand>>19u);
        vertexOutputs.terrainForm=vec2f(max(-1.,(formCode-16.)/15.),1.)*min(formCode,1.);
        vertexOutputs.landPlants=max(vec4f(0.),1.-abs(vec4f(1.,2.,3.,4.)-zone));
        vertexOutputs.landUse=vec4f(max(vec2f(0.),1.-abs(vec2f(5.,6.)-zone)),margins);`,
      CUSTOM_VERTEX_MAIN_END: horizonWGSL
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `varying landPlants: vec4f; varying landUse: vec4f; varying terrainForm: vec2f;
        ${this.survey?surveyFragmentDeclaration:''}
        ${this.mountain?slopeColour:''}
        ${this.coast?coastDeclarations:''}
        ${this.blend?detailWeightWGSL+'var photoParentSampler:sampler; var photoParent:texture_2d<f32>;':''}
        ${this.lake&&!this.coast?'var lakeMaskSampler:sampler; var lakeMask:texture_2d<f32>;':''}
        ${this.ground?.rocks?'varying rockEvidence: vec4f;':''}
        ${this.slope?'var fieldSlopeSampler:sampler; var fieldSlope:texture_2d<f32>;':''}
        ${this.substrate&&!this.ground?'var substrateSampler:sampler; var substrate:texture_2d<f32>;':''}
        ${this.ground?'var crownReliefSampler:sampler; var crownRelief:texture_2d<f32>;'+groundFunctions:this.scans?scanDeclarations:''}`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        ${this.data?.siteFrame?'var':'let'} ground = fragmentInputs.vPositionW.xz;
        ${this.coast?coastDiscard:''}
        ${this.lake?`
        let lakeUV=(ground-uniforms.lakeBounds.xy)*uniforms.lakeBounds.zw;
        ${this.coast?'let lakeSize=maskSize; let lakeST=lakeUV*uniforms.lakePixels.xy/lakeSize;':this.bank?'let lakeSize=vec2f(textureDimensions(lakeMask)); let lakeST=lakeUV*vec2f(1.,1.-1024./lakeSize.y);':'let lakeST=lakeUV;'}
        if(all(abs(lakeUV-.5)<vec2f(.5)) && textureSampleLevel(lakeMask,lakeMaskSampler,lakeST,0.).r>.5){discard;}`:''}
        ${this.ground&&atmosphereTier===3?focusClips.map(name=>`
        if(all(ground>uniforms.${name}.xy)&&all(ground<uniforms.${name}.zw)){discard;}`).join(''):''}
        let strip = ground - uniforms.runwayFrame.xy;
        let axis = uniforms.runwayFrame.zw;
        let localStrip = vec2f(dot(strip,vec2f(-axis.y,axis.x)), dot(strip,axis));
        if ((uniforms.airfieldPhoto<.5 && all(abs(localStrip) < uniforms.runwaySize.xy)) ||
            (all(ground > uniforms.tileClip.xy) && all(ground < uniforms.tileClip.zw))) { discard; }
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        let distanceFade = 1.0 - smoothstep(900.0,4200.0,1./fragmentInputs.position.w);
        let footprint = max(length(dpdx(fragmentInputs.vPositionW)),length(dpdy(fragmentInputs.vPositionW)));
        var photoWeight=1.;
        ${this.blend?`
        if(uniforms.photoBlend.x<1.||uniforms.photoBlend.z>0.){
          let photoUV=ground*uniforms.photoParentGrid.xy+uniforms.photoParentGrid.zw;
          var weight=incomingWeight(ground,uniforms.photoOldBox,uniforms.photoBlend.xy);
          if(uniforms.photoBlend.z>0.){
            let local=ground-uniforms.elevationBox.xy;
            let edge=min(local,uniforms.elevationBox.zw-local);
            weight*=smoothstep(12.,max(48.,uniforms.elevationBox.z*.075),min(edge.x,edge.y));
          }
          // If even the outer ring has only partial coverage, bring the
          // child to full weight before the parent sample becomes invalid.
          let parentEdge=(vec2f(.5)-abs(photoUV-.5))/abs(uniforms.photoParentGrid.xy);
          weight=max(weight,1.-smoothstep(0.,uniforms.photoBlend.y,min(parentEdge.x,parentEdge.y)));
          let photoDx=dpdx(photoUV);
          let photoDy=dpdy(photoUV);
          if(weight<1.&&all(abs(photoUV-.5)<vec2f(.5))){
            let coarse=textureSampleGrad(photoParent,photoParentSampler,photoUV,photoDx,photoDy);
            surfaceAlbedo=mix(coarse.rgb,surfaceAlbedo,weight);
            photoWeight=weight;
          }
        }`:''}
        ${clearingLightWGSL}
        // Carry only local, signed texture contrast into the diffuse
        // light. Suppress tile borders, replacement imagery and deep
        // baked shadows repaired above. Keep the direct beam untouched.
        var shadeDetail=0.;
        var groundCanopy=vec2f(0.);
${terrain9.photo?m9PhotoWGSL:`        #ifdef ALBEDO
        {
          let photo=fragmentInputs.vAlbedoUV+uvOffset;
          let dx=dpdx(photo);
          let dy=dpdy(photo);
          let inset=min(photo,1.-photo)-4.*(abs(dx)+abs(dy));
          if(footprint<2.5 && min(inset.x,inset.y)>0. && uniforms.airfieldPhoto<.5){
            let low=textureSampleGrad(albedoSampler,albedoSamplerSampler,photo,dx*4.,dy*4.);
            let luma=vec3f(.2126,.7152,.0722);
            let centre=dot(albedoTexture.rgb,luma);
            let average=dot(low.rgb,luma);
            let residual=(centre-average)/max(.06,average);
            let support=smoothstep(.035,.10,centre)*smoothstep(.94,1.,min(low.a,albedoTexture.a));
            shadeDetail=.36*clamp(residual,-.18,.18)*support*photoWeight
              *(1.-smoothstep(.22,.55,abs(residual)))*(1.-smoothstep(.7,2.5,footprint));
          }
        }
        #endif` }
        ${this.blend?'var terrainPhotoRGB=surfaceAlbedo;':''}
        ${this.ground?'let originalField=surfaceAlbedo;':''}
        ${this.data?.siteFrame?'ground=(ground-uniforms.siteFrame.xy)*vec2f(uniforms.siteFrame.z,1.);':''}
        let plants=fragmentInputs.landPlants;
        let useMask=fragmentInputs.landUse;
        let wildCover=saturate(1.-plants.w-useMask.x-useMask.y);
        let woodyCover=saturate(wildCover-plants.z);
        var tint=vec3f(1.)-plants.x*vec3f(.045,.016,.045)-plants.y*vec3f(.011,.005,.030)
          +plants.z*vec3f(-.008,.01,-.023)-useMask.x*vec3f(.056,.028,.036)-useMask.y*vec3f(.017,.017,.020);
        if(plants.w>0. && max(abs(ground.x),abs(ground.y))>1600.){
          let rows=sin((ground.x+ground.y*.24)*.48)*(1.-smoothstep(1.,4.,footprint));
          let fieldTint=mix(vec3f(.93,.98,.79),vec3f(1.04,1.01,.82),.5+.5*rows);
          tint+=.18*plants.w*(fieldTint-1.);
        }
        ${this.slope?elevationWGSL:this.ground&&atmosphereTier===3?'let slopeShelter=0.;':''}
        ${terrain9.lighting?'let landscapeNormal9=normalW;':''}
        ${terrainRealism&&(this.ground||this.scans)?'let terrainNormal=normalW;':''}
        ${this.ground?groundCode(this.substrate,this.data?.siteFrame,this.survey,this.materials):''}
        ${this.ground?.rocks?rockSurfaceWGSL:''}
        ${this.ground&&this.blend&&atmosphereTier===3?'terrainPhotoRGB=mix(terrainPhotoRGB,surfaceAlbedo,recovery);':''}
        ${this.ground&&this.blend&&scenery21?'terrainPhotoRGB=mix(terrainPhotoRGB,surfaceAlbedo,wallCover);':''}
        ${this.ground&&this.blend&&ledgeVegetation?'terrainPhotoRGB=mix(terrainPhotoRGB,surfaceAlbedo,scrubCover);':''}
        ${this.ground?photoDetailWGSL:''}
        ${this.ground?photoReconstructionWGSL+valleyFloorWGSL:''}
        ${this.ground?.yards?yardsWGSL:''}
        ${terrainRealism&&(this.ground||this.scans)?terrainGrainShader(this.substrate,this.ground,this.materials):''}
        ${this.ground&&atmosphereTier===3?forestFloorLight:''}
        ${this.ground&&this.lake&&this.data.lake.rauma?(this.materials?materialBankWGSL:this.survey&&sculptBanks?sculptedBankWGSL:raumaBankWGSL):''}
        ${this.ground&&this.lake&&this.data.lake.banks?channelWGSL:''}
        ${this.bank?(this.coast?lakeBankWGSL.replace('vec2f(0.,lakeSize.y-1024.)','vec2f(uniforms.lakePixels.x,0.)'):lakeBankWGSL):''}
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
        ${this.ground?`if(uniforms.airfieldPhoto>.5){
          surfaceAlbedo=originalField;
          ${this.blend?'terrainPhotoRGB=originalField;':''}
        }`:''}
        surfaceAlbedo *= ${this.ground?'.418':'.408*biomeGrade'};
        ${this.ridge&&!terrain9.lighting?'surfaceAlbedo*=fragmentInputs.ridgeLight.y;':''}
        ${this.mountain&&!terrain9.lighting?'surfaceAlbedo*=slopeColour(fragmentInputs.ridgeLight.x*smoothstep(-.08,.55,dot(normalW,uniforms.cloudSolar.xyz)),uniforms.cloudSolar.y,fragmentInputs.vPositionW.y);':''}
      `,
      ...(this.blend?{
        '!var finalEmissive: vec3f=uniforms\\.vEmissiveColor;':
          'var finalEmissive: vec3f=uniforms.vEmissiveColor*terrainPhotoRGB;'
      }:{}),
      ...(this.scans?{
        '!var roughness: f32=reflectivityOut\\.roughness;':`
          var roughness: f32=clamp(reflectivityOut.roughness+grainRoughness,.58,1.);
          microSurface=1.-roughness;`
      }:{}),
      ...(this.ground?{
        '!var roughness: f32=reflectivityOut\\.roughness;':`
          var roughness: f32=reflectivityOut.roughness;
          roughness=mix(mix(roughness,mix(.86,.98,grass),detail*.55),arm.g,scan*.6*scanFade);
          let nativeWeight=dot(plants.xyz,vec3f(.50));
          let landFinish=vec4f(nativeWeight,.45*plants.w,.55*useMask.x,.55*useMask.y);
          roughness+=dot(landFinish,vec4f(.97,.86,.72,.82)-roughness);
          ${atmosphereTier===3?'roughness=mix(roughness,alpineRoughness,alpineCoverage); roughness=mix(roughness,.55,wetSoil);':''}
          ${terrainRealism?'roughness=clamp(roughness+grainRoughness,.3,1.);':''}
          ${terrainRealism?'roughness=mix(roughness,mix(.925,.695,cliff),rockyArea*.72);':''}
          ${scenery21?'roughness=mix(roughness,clamp(.74-.13*weathering+.12*cutting,.58,.89),wallCover);':''}
          ${this.survey?'roughness=mix(roughness,.61,surveyDamp);':''}
          ${this.lake&&this.data.lake.banks?'roughness=mix(roughness,.32,channelWet);':''}
          ${this.bank?'roughness=mix(roughness,.29,lakeDamp);':''}
          microSurface=1.-roughness;`,
        CUSTOM_FRAGMENT_BEFORE_FOG:`finalColor=vec4f(finalColor.rgb*biomeGrade,finalColor.a);
${this.air?groundPhotoGrade+'finalColor=vec4f(landRGB,finalColor.a);':groundGrade}`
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
        let floorLight = vec3f(.79,.87,1.0)*(.0011+.007*offAxis)*lamp.x*lamp.w;
        // Oblique light raises black levels before the reflective cover.
        let wash=saturate(lamp.y)*(.018+.053*offAxis);
        let veil = lamp.y*(.006+.024*offAxis)+.63*wash;
        // Transflective return follows the incoming light without
        // raising dark map pixels or energising a switched-off display.
        let daylightLCD=1.+.16*saturate(lamp.y)*(1.-offAxis);
        let litPixel=lcd*guide*lamp.x*daylightLCD/max(.8,lamp.z)*polarizer*lamp.w;
        surfaceAlbedo = litPixel*(1.-wash*2.)+floorLight+veil*vec3f(1.0,.93,.84);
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
        : 'vec3f(1.18,1.04,.91)*min(.35-bounceMe,1.72*meLight.a*(1.-skyAccess))'};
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
  getUniforms() { return {ubo:[{name:'meRailSun',size:4,type:'vec4'},{name:'meBentSky',size:4,type:'vec4'}]}; }
  bindForSubMesh(buffer,scene) {
    const r=scene.mePass?.railSun;
    const d=scene.mePass?.localSky;
    buffer.updateFloat4('meBentSky',d?.x??0,d?.y??1,d?.z??0,0);
    buffer.updateFloat4('meRailSun',r?.x??0,r?.y??0,r?.z??0,r?.w??0);
  }
  getAttributes(attributes) { attributes.push('meDaylight','meBent'); }
  getCustomCode(stage) {
    if (stage === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'attribute meDaylight: vec4f;\nattribute meBent: vec4f;\nvarying access: vec4f;',
      CUSTOM_VERTEX_MAIN_BEGIN: `// Project before interpolation to stay within the 16 WebGPU varying slots.
        let momentBits=round(vertexInputs.meDaylight.w*65535.);
        let highByte=floor(momentBits/256.);
        let opening=(vec2f(momentBits-256.*highByte,highByte)-128.)/127.;
        // The bent normal follows the open sky in aircraft space. Modulate
        // broad access only. The direct beam retains its own shadow test.
        let aperture=(vertexInputs.meBent*255.-128.)/127.;
        let skyDir=uniforms.meBentSky.xyz;
        let facing=dot(aperture.xyz,skyDir);
        let transfer=vertexInputs.meDaylight.xyz;
        let cavity=1.-saturate(aperture.w);
        let gain=1.+.46*(facing-.38*length(aperture.xyz))-.23*cavity;
        // Project the horizontal moment and the opening toward the
        // sun separately, so a port recess and its opposite respond
        // differently even with the same ambient occlusion.
        let sunDir=uniforms.meRailSun.xyz;
        let beam=.72*dot(opening,sunDir.xz)+.28*dot(aperture.xz,sunDir.xz);
        vertexOutputs.access=vec4f(saturate(transfer.x*gain),transfer.y*(1.-.20*cavity),transfer.z,beam);`
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: 'varying access: vec4f;',
      ...balance('vec4f(1.,fragmentInputs.access.xyz)')
    };
  }
}

class VillageGlass extends SurfaceEffect {
  getCustomCode(stage){
    if(this.name==='ENLBJoinery')return stage==='vertex'?joineryVertex:joineryFragment;
    return stage==='fragment'?landmarkGlass:null;
  }
}

class ClubGlazing extends SurfaceEffect {
  getCustomCode(stage){
    return stage==='fragment'?{CUSTOM_FRAGMENT_BEFORE_LIGHTS:clubGlass}:null;
  }
}

export function installSurfaceEffects(material, source, object, getTexture) {
  if (material.shaderLanguage !== ShaderLanguage.WGSL) return;
  const data = source.userData;
  if(data.vergeFade)new VergeFade(material,data.vergeFade);
  if(data.moldeRoofPhoto||data.roofSplit)installLandmarkRoof(material,data,getTexture);
  if(data.bjorliGlass)new VillageGlass(material,'ENLBWindow');
  else if(data.bjorliJoinery)new VillageGlass(material,'ENLBJoinery');
  else if(enlb.m75&&source.name?.startsWith('Blue grey glazing'))new ClubGlazing(material,'BjorliClubGlass');
  if(data.moldePaint){
    const pavement=new AirfieldPavement(material,'MoldeStrip');
    pavement.texture=getTexture(data.moldePaint);
  }
  if(data.bjorliPavementWear){
    const pavement=new AirfieldPavement(material,data.bjorliApron?'BjorliApron':'BjorliStrip');
    pavement.texture=getTexture(data.bjorliPavementWear);
  }
  if(data.weatheredStone)new WeatheredStone(material,data.te2Stone?'ENLBRiverStone':'WeatheredStone');
  if(data.norwegianRoads)new NorwegianRoads(material,'NorwegianRoads');
  if(data.mappedWalls)new MappedWalls(material,'MappedWalls');
  if(data.urban){
    const plugin=new UrbanBuildings(material,'UrbanBuildings');
    plugin.layers=data.roofLayers;
    plugin.lookup=getTexture;
    plugin.blank=new GroundMap(new Uint8Array(4),1,1);
    material.onDisposeObservable.addOnce(()=>plugin.blank.dispose());
  }
  if(data.norwegian)new NorwegianBuildings(material,'NorwegianBuildings');
  if (data.roadFeather || (object?.name?.endsWith('_ROADS') && source.customProgramCacheKey?.().endsWith('-road-feather-v1'))) {
    new RoadFeather(material, 'FlightRoadFeather');
  }
  const scans=terrainRealism&&!data.groundTextures&&data.groundScans;
  if (data.clipMin || data.runway || data.coast || scans) {
    // Babylon caches PBR effects by defines, including the plugin name.
    // Each sampler layout must have its own key across near and far tiles.
    const bank=data.groundTextures&&data.lake?.detail;
    const substrate=terrainRealism&&(scans||data.groundTextures)&&data.groundDetail;
    const variant=(substrate?'Substrate':'')+(data.groundTextures?.yards?'Yards':'')+(data.siteFrame?'Arrival':'')+(data.groundTextures?.rocks?'Rock':'')+(data.coast?'Coast':'')+(bank?'Shore':'')+(data.groundTextures?'Ground':'')+(data.elevationNormals?'Slope':'')+(data.lake?'Lake':'');
    const survey=data.siteFrame?null:data.groundTextures?.survey;
    const materials=!!(materialTrial&&survey&&substrate);
    const terrain=new Terrain(material,'FlightTerrain'+variant+(scans?'Scans':'')+(data.terrainBlend?'Blend':'')+(survey?'Survey':'')+(materials?'M3':''));
    terrain.materials=materials;
    terrain.survey=survey;
    terrain.scans=scans;
    terrain.substrate=materials?substrate:substrate?.standard??substrate;
    terrain.coast=data.coast;
    terrain.bank=bank;
    terrain.blend=data.terrainBlend;
    terrain.data=data;
    terrain.noFog=source.fog===false;
    terrain.lake=bank?.texture??getTexture(data.lake?.texture);
    terrain.crown=getTexture(data.forestRelief?.map);
    terrain.ground=data.groundTextures;
    terrain.texture=getTexture;
    terrain.slope=getTexture(data.elevationNormals?.texture);
    terrain.air=installWorldLighting(material,source,true);
    const field=skyForScene(material.getScene());
    terrain.ridge=field?.ridge;
    terrain.mountain=terrain.ridge&&useValleyAir(field)?field:null;
  } else if (material.getScene().sceneryShadows && object?.receiveShadow && !material.unlit) {
    // Only world-space receivers, never the locally translated airframe.
    let parent=object.parent;
    while(parent && parent.userData.sceneryShadowRevision===undefined)parent=parent.parent;
    if(parent||data.sceneryReceiver)installWorldLighting(material,source);
  }
  if(data.roofSurface||data.urban||data.norwegian||data.moldeRoofPhoto||data.roofSplit){
    const folded=data.roofSurface&&source.metalness>0;
    new RoofDaylight(material,data.norwegian?'NorwegianRoofLight':data.urban?'UrbanRoofLight':folded?'FoldedRoofLight':'RoofDaylight');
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
const departureForest={m76,m77,m78,m79};
export function createForestShader(scene, source, getTexture) {
  const {m76,m77,m78,m79}=source.userData?.fieldFeatures??departureForest;
  const u = source.uniforms, level = source.defines.LEVEL;
  const empty=new Vector4(),lods=new Vector4(),photoWeights=new Vector4(),oldBoxes=[new Vector4(),new Vector4()];
  const close = level < 2, shadow = level === 4;
  const billboard=level===2||level===3;
  const windState=m77&&close?new Vector4():null;
  const field=!shadow&&skyForScene(scene);
  const ridge=field?.ridge;
  const cinematic=atmosphereTier===3 && field?.localBudget;
  // The atlas layout belongs to these pages even during sky warm-up.
  const cinematicTrees=source.userData?.cinematicTrees===true;
  const rockPlants=source.userData?.rockPlants===true;
  const floraDetail=source.userData?.floraDetail===true;
  const summer=source.userData?.summer===true;
  const closeFlora=source.userData?.closeFlora===true;
  const bjorliForest=source.userData?.bjorliForest===true;
  const botanical=source.userData?.botanical===true;
  // Optical depth and the botanical textures are properties of the pack.
  // Only legacy regional prototypes need the Bjorli boundary blend.
  const regionalForest=!shadow&&(botanical||(materialExtent===5000&&source.userData?.te3Forest===true));
  const naturalFlora=botanical||bjorliForest||source.userData?.naturalFlora===true;
  const photoFir=(naturalFlora||m79)&&level===0;
  // The baked card bounds require the same twig frame at all distances.
  const firMirror=botanical?'layer>1.02':'fract(seed*31.77+layer*6.31)>.54';
  const normalFir=photoFir&&(botanical||(bjorliForest&&materialExtent===5000));
  const layeredStand=source.userData?.forestRealism===true&&!cinematic;
  const canopy=cinematic&&source.userData?.canopy;
  const canopyBox=canopy?new Vector4():null;
  const clustered=cinematicTrees&&level===1;
  const lateralBranches=botanical&&level===1;
  const parallax=cinematicTrees&&level===2;
  const mountainForest=dynamicSun&&field?.localBudget&&layered;
  const forestDaylight=field?new Vector2():null;
  const valley=useValleyAir(field);
  const aerial=field&&(atmosphereTier>0||valley);
  const linearHaze=aerial?scene.fogColor.clone():null;
  const aerialLight=aerial?new Vector4():null;
  const attributes = close ? ['position','normal','uv','part'] : ['position','uv'];
  const volumeOptics=regionalForest&&naturalFlora;
  const crownVolume=volumeOptics&&close;
  // One instance supplies all vertices of a stem. Keep the bough arm and
  // normals perspective-correct on meshes. The atlas faces share both the
  // stem-to-eye direction and elevation row across the entire primitive.
  const varyings = shadow?`
    flat varying tree: vec4f;
    flat varying shade: vec4f;
    varying texcoord: vec2f;
    uniform sunlight: vec3f;`:`
    ${billboard?'flat ':''}varying tree: vec4f;
    varying crownOffset: vec2f;
    varying treePosition: vec3f;
    ${canopy?'flat varying crownHeight: f32;':''}
    flat varying stand: vec4f;
    varying texcoord: vec2f;
    ${billboard?'flat ':''}varying lighting: ${crownVolume?'vec4f':'vec3f'};
    varying shade: vec4f;
    uniform sunlight: vec3f;
    ${cinematicTrees?`
    // Each pair of atlas forms has a low and a high living crown.
    // Favour lower limbs on open edges and tall clear trunks in dense
    // stands. Keep the tree seed for rotation, dithering and LOD selection.
    fn crownForm(seed:f32,abundance:f32)->u32{
      let pair=min(seed*3.,2.99999);
      return u32(pair)*2u+select(0u,1u,fract(pair)>mix(.76,.24,clamp(abundance,0.,1.)));
    }`:''}
  `;
  const fadeDiscard=`
      if (input.shade.z<.999) {
        let cell=floor(input.crownOffset+vec2f(seed,fract(seed*7.3)));
        let grain = fract(52.982*fract(dot(cell,vec2f(.06711056,.00583715)))+seed);
        if (${level===1?'1.0-grain':'grain'} > input.shade.z) {discard;}
      }
`;
  // A standard detailed mesh uses one of three mutually exclusive
  // surfaces. Derive coordinates before discard and only fetch the maps
  // that contribute to this fragment. Keep the original spray mip bias.
  const splitMaps=close&&naturalFlora&&!cinematicTrees&&!summer;
  const earlyCluster=botanical&&clustered;
  const splitNear=botanical&&cinematicTrees&&level===0&&!summer;
  // Resolve derivatives before divergent control flow. Needles use their
  // own photo and relief maps, so neither of these samplers contributes.
  const nearSamples=splitNear?`
        let nearDx=dpdx(uv);let nearDy=dpdy(uv);
        ${fadeDiscard}
        if(kind==7&&uv.x<0.&&(input.stand.w*input.shade.w<uniforms.pixels*.16||seed<.92)){discard;}
        var bark=vec3f(0.);
        var spray=vec4f(0.);
        if(layer<.5){
          let fissure=textureSampleGrad(branchMap,branchMapSampler,uv,nearDx,nearDy).a;
          bark=vec3f(fissure,1.-fissure,fissure);
        }else if(layer<1.5&&kind>=2){
          let biasScale:f32=${2**(floraDetail?-.65:closeFlora?-.85:0)};
          spray=textureSampleGrad(trees,treesSampler,uv,nearDx*biasScale,nearDy*biasScale);
        }`:'';
  const atlasCut=botanical&&!cinematicTrees?'coverageCut':cinematicTrees?crownCutoff:.215;
  const branchSamples=splitMaps?`
        let world=input.treePosition;
        let grainUV=(world.xz+world.y*vec2f(.035,-.018))*.087;
        let cluster=world.xz+world.y*vec2f(.83,1.13);
        let broad=cluster/159.;
        let twig=(cluster.yx-world.y*1.64)/68.;
        let barkDx=dpdx(grainUV);let barkDy=dpdy(grainUV);
        let broadDx=dpdx(broad);let broadDy=dpdy(broad);
        let twigDx=dpdx(twig);let twigDy=dpdy(twig);
        let sprayScale:f32=${2**(floraDetail?-.65:closeFlora?-.85:0)};
        let sprayDx=dpdx(uv)*sprayScale;let sprayDy=dpdy(uv)*sprayScale;
        ${fadeDiscard}
        var bark=vec3f(0.);
        var coarse=vec3f(0.);
        var fine=vec3f(0.);
        var spray=vec4f(0.);
        if(layer<.5){
          bark=textureSampleGrad(branchMap,branchMapSampler,grainUV,barkDx,barkDy).rgb;
        }else if(layer<1.5){
          ${photoFir?'if(kind>=2){':''}
          ${regionalForest&&level===0?`// A grazing card can average the entire crown mask into one
          // opaque triangle. Bound the resolved leaf filter to four percent
          // of the shoot, releasing it as the tree approaches the next LOD.
          let footprint2=max(dot(sprayDx,sprayDx),dot(sprayDy,sprayDy));
          let preserve=select(0.,smoothstep(42.,120.,input.stand.w),kind>=2&&kind<5);
          let span=mix(1.,min(1.,.04*inverseSqrt(max(1e-10,footprint2))),preserve);
          spray=textureSampleGrad(trees,treesSampler,uv,sprayDx*span,sprayDy*span);`:
          'spray=textureSampleGrad(trees,treesSampler,uv,sprayDx,sprayDy);'}
          ${photoFir?'}':''}
        }else if(layer<2.5){
          coarse=textureSampleGrad(branchMap,branchMapSampler,broad,broadDx,broadDy).rgb;
          fine=textureSampleGrad(branchMap,branchMapSampler,twig,twigDx,twigDy).rgb;
        }`:'';
  const vertex = instanceInputs + varyings + `
    attribute uv: vec2f;
    ${close ? 'attribute normal: vec3f;\nattribute part: f32;' : ''}
    uniform cameraPosition: vec3f;
    uniform view:mat4x4f;
    uniform projection:mat4x4f;
    uniform pixels: f32;
    ${billboard?'uniform sceneryJitter: vec2f;':''}
    uniform lodScale: f32;
    uniform growth: f32;
    uniform rangeEnd: f32;
    uniform density: f32;
    uniform halfDensity: f32;
    uniform bankStart: f32;
    uniform streamClock: f32;
    ${windState?'uniform plantWind: vec4f;':''}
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
      ${(cinematicTrees||field?.localBudget)&&level>=1&&!shadow?`
      // The CPU keeps a padded turn reserve. Cull a complete stem only
      // when its conservative view-space box misses a lateral clip plane.
      // Include the fan depth, growth, stem lean and distant widening.
      let stemView=uniforms.view*vec4f(centre,1.);
      let stemClip=uniforms.projection*stemView;
      let extent=2.*h+4.*diameter+2.;
      let axes=abs(vec2f(uniforms.projection[0].x,uniforms.projection[1].y));
      let shiftXY=abs(vec2f(uniforms.projection[2].xy));
      if(any(abs(stemClip.xy)>vec2f(stemClip.w)+extent*(axes+shiftXY+1.))){
        vertexOutputs.position=vec4f(2.,2.,2.,1.);
        return vertexOutputs;
      }`:''}
      let effective = d/(uniforms.lodScale*clamp(sqrt(h*uniforms.pixels/9800.0),.62,1.22));
      let r = d/uniforms.halfDensity;
      let rank = ground.w*(1.0+r*r*r)/max(.000001,uniforms.density);
      // A wide rank dissolve leaves nearby retained trees permanently
      // stippled. Keep the normal distance ramp beyond the near stand.
      let rankEdge=mix(.965,.84,smoothstep(180.0,1450.0,d));
      ${regionalForest?`let standEdge=mix(rankEdge,.9995,select(0.,1.-smoothstep(90.,210.,d),kind<5.));`:''}
      var fade = (1.0-smoothstep(${regionalForest?'standEdge':'rankEdge'},1.0,rank))
        *(1.0-smoothstep(.82*uniforms.rangeEnd,uniforms.rangeEnd,d));
      let age = uniforms.streamClock-select(arrival,uniforms.bankStart,arrival<0.0);
      if (arrival != 0.0) { fade *= smoothstep(.09*seed,.30+.18*seed,age); }
      let shift = fract(seed*${SHIFT});
      let nearStart = ${NEAR.start}.0 + shift*${NEAR.spread}.0;
      let midStart = ${MIDDLE.start}.0 + shift*${MIDDLE.spread}.0;
      let nearPhase = smoothstep(nearStart,nearStart+${NEAR.width}.0,effective);
      let midPhase = smoothstep(midStart,midStart+${MIDDLE.width}.0,effective/(1.+vertexInputs.world3.y));
      ${regionalForest?`let valleyTree=select(0.,${botanical?'1.':'1.-smoothstep(4952.,5000.,max(abs(base.x),abs(base.z)))'},kind<5.);`:''}
      ${level===0&&naturalFlora?`// Stagger the horizon by root, never by 64 m page.
      let grassEnd=${LOCAL_GRASS.end}.*(.78+.22*fract(seed*39.71));
      let grassPhase=smoothstep(${LOCAL_GRASS.start}.,grassEnd,d);
      let closePhase=smoothstep(${LOCAL_MEADOW.start}.,${LOCAL_MEADOW.end}.,d);
      let floorPhase=select(select(grassPhase,closePhase,vertexInputs.world3.y>.5),
        smoothstep(${DEBRIS_FADE.start}.,${DEBRIS_FADE.end}.,d),kind>=7.5);`:''}
      let lodCoverage = ${level===0&&naturalFlora?'1.-select(nearPhase,floorPhase,kind>=5.5)':level===0&&cinematicTrees ? `select(1.-nearPhase,1.-select(
        smoothstep(${GRASS_FADE.start}.,${GRASS_FADE.end}.,d),
        smoothstep(${DEBRIS_FADE.start}.,${DEBRIS_FADE.end}.,d),kind>=7.5),kind>=5.5)` :
        level === 0 ? 'select(1.0-nearPhase,1.0-smoothstep(42.0,77.0,d),kind>=5.5)' :
        level === 1 ? 'nearPhase*(1.0-midPhase)' : shadow ? '1.0-smoothstep(880.0,1320.0,d)' : 'midPhase'};
      ${regionalForest?`// Thin twigs, closed boughs and projected cuts cover different
      // pixels. Keep a small overlap through handoff, preserving the
      // original arrival, range and stand density factors in fade.
      fade *= lodCoverage*(1.+.46*valleyTree*(1.-lodCoverage));`:'fade *= lodCoverage;'}
      ${!naturalFlora&&(cinematicTrees||summer)&&level===0?`if(kind==7.&&vertexInputs.world3.y>.5){fade*=1.-smoothstep(12.,23.,d);}`:''}
      if(fade<.001){
        vertexOutputs.position=vec4f(2.,2.,2.,1.);
        return vertexOutputs;
      }
      ${ledgeVegetation?`// The same seed and species drive mesh, atlas and ground shadow.
      // Preserve the original stem height and the original fade windows.
      if(kind<6.){
       let spread=select(select(.78,.95,kind==1.),1.12,kind>=2.);
       diameter*=spread*(.79+.42*fract(seed*37.27));
      }`:''}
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
        world = base+vec3f(offset.x,dot(offset,ground.xy)+${cinematicTrees?'select(.11,.018,kind==7.)':'.11'},offset.y);
        uv = vec2f((uv.x-.5)*1.64,dot(offset,axis)/diameter);
        layer = reach/diameter;` : close ? `
        let angle = seed*6.283185;
        let rot = mat2x2f(cos(angle),sin(angle),-sin(angle),cos(angle));
        let p = vertexInputs.position;
        ${lateralBranches?`// UV.y is axial distance along the measured conifer bough.
        // Keep its root on the stem through widening and whorl motion.
        let lateral=kind<2.&&vertexInputs.part>1.5;
        let secondary=lateral&&vertexInputs.part>2.5;
        // A secondary begins at the same shoulder station as its parent.
        // Sharing the arm coordinate keeps both vertices coincident in wind.
        let joint=select(.58,.62,vertexInputs.part>3.02);
        let progress=select(vertexInputs.uv.y,mix(joint,1.,vertexInputs.uv.y),secondary);
        let arm=select(1.,progress,lateral);
        let bark=select(1.-arm,1.,vertexInputs.part<.5);`:
        'let bark=select(0.,1.,vertexInputs.part<.5);'}
        let branch=sin(dot(p,vec3f(12.7,27.2,9.1))+angle*3.);
        var radius=p.xz*(1.+bark*(fract(seed*19.)-.5)*.31+(1.-bark)*branch*.095);
        var treeHeight=p.y*h;
        ${m78&&!botanical?`if(kind<5.){
         let fork78=(fract(seed*47.51)-.5)*p.y*p.y;
         radius+=vec2f(.16,-.09)*fork78;
         radius*=1.+(1.-bark)*(.19*branch*(1.-p.y)+.13*fork78);
        }`:''}
        ${m77&&!botanical?'if(kind<5.){radius*=vec2f(1.)+(1.-bark)*vec2f(.13,-.09)*branch*(1.-p.y*.48);}':''}
        ${cinematicTrees?`
        // Keep the same variation in crown height across both mesh LODs
        // and the baked views. Ground cover has a separate profile.
        let form=crownForm(seed,ground.z);
        let baseShift=array<f32,6>(${crownBase.join(',')})[form];
        let openEdge=(1.-smoothstep(.26,.87,ground.z))*(1.-smoothstep(.32,.89,p.y));
        if(kind<6.){
          treeHeight+=h*(baseShift-.48*openEdge)*max(0.,p.y*(1.-p.y));
          radius*=1.+openEdge*(.24+.13*branch)*(1.-bark);
        }
        if(vertexInputs.part<.5){uv=uv*vec2f(.41,1.82)+vec2f(seed);}`:''}
        ${regionalForest&&level===1&&naturalFlora?'var lobeNormal=vertexInputs.normal.xz;':''}
        ${clustered?`
        // Project branch clumps in the tree frame, so neighbouring crowns
        // never share the same diagonal stripe across the hillside.
        if(vertexInputs.part>1.5){
          if(kind<5.){
            let whorl=vertexInputs.uv.x;
            ${lateralBranches?`// Needle UVs are independent of the whorl id. A continuous
            // position field gives parent and child the same deformation.
            let jitter=select(fract(seed*17.39+whorl*.38197)-.5,.5*branch,lateral);
            let twist=.12*arm*select(fract(seed*7.15+whorl*.726)-.5,.5*branch,lateral);`:
            `let jitter=fract(seed*17.39+whorl*.38197)-.5;
            let twist=.69*(fract(seed*7.15+whorl*.726)-.5);`}
            let spin=mat2x2f(cos(twist),sin(twist),-sin(twist),cos(twist));
            radius=spin*radius*(1.+${botanical?'.09*arm':'.46'}*jitter);
            ${regionalForest&&naturalFlora?'lobeNormal=mix(lobeNormal,spin*lobeNormal,valleyTree);':''}
            treeHeight+=h*p.y*(1.-p.y)*${botanical?'arm*':''}(${botanical?'.12':'.65'}*jitter-.23*openEdge);
          }
          uv=(p.xz+vec2f(seed,fract(seed*8.))+
             p.y*vec2f(.8+fract(seed*7.),-.9-fract(seed*3.)))*.71;
        }`:''}
        ${lateralBranches?`// Primary U encodes the whorl number and a signed lateral
        // coordinate. Remap to the independent shoots' normalized frame.
        // A constant layer per triangle routes both through the same
        // photo samplers and skips the two opaque lobe-relief lookups.
        if(secondary){
          uv=vertexInputs.uv;
        }else if(lateral){
          let whorlId=round(vertexInputs.uv.x);
          uv=vec2f(.5+2.*(vertexInputs.uv.x-whorlId),arm);
          layer=3.5+.046875*fract(whorlId*.5)*2.;
        }`:''}
        ${level===1&&!botanical?`
        let shoulder=p.y*(1.-p.y)*(1.-bark);
        radius*=1.+vec2f(1.,-.72)*shoulder*(fract(seed*23.4)-.5)*1.05;
        treeHeight+=h*shoulder*(fract(seed*8.17)-.5)*.34;`:''}
        ${naturalFlora&&level===1&&!clustered&&!botanical?crownLobes(regionalForest):''}
        ${naturalFlora&&level===0?`if(kind==7.||kind==6.){
          treeHeight*=1.-.67*floorPhase;
          radius*=1.-.19*floorPhase;
        }`:''}
        ${naturalFlora&&!botanical?localBranches:''}
        let radial = rot*(radius+vec2f((fract(seed*5.782)-.5)*.13,.033*sin(p.y*5.0+angle))*p.y)*diameter;
        world = base+vec3f(radial.x,treeHeight,radial.y);
        ${windState?crownWind:''}
        ${rockPlants||naturalFlora?`// Seat shrub stems on their sampled tangent plane. Let
        // upper branches rise upright and leave ground litter untouched.
        if(kind==5.){world.y+=dot(radial,ground.xy)*(1.-smoothstep(.04,.79,p.y));}
        ${level===0&&!cinematicTrees?(summer||naturalFlora?'if(kind>=5.5){world.y+=dot(radial,ground.xy);}':'if(kind==6.){world.y+=dot(radial,ground.xy);}') :''}`:''}
        ${cinematicTrees&&level===0?`
        // Follow the local tangent plane at the base of each tuft or pebble.
        if(kind>=5.5){world.y+=dot(radial,ground.xy);}`:''}
        let outward = rot*${regionalForest&&level===1&&naturalFlora?'lobeNormal':'vertexInputs.normal.xz'};
        n = vec3f(outward.x,vertexInputs.normal.y,outward.y);
        layer = ${lateralBranches?'select(vertexInputs.part,layer,lateral&&!secondary)':'vertexInputs.part'};` : `
        diameter *= 1.0+.55*smoothstep(3000.0,7000.0,d);
        let a = length(dir.xz);
        let b = max(0.0,dir.y);
        let across = select(vec3f(1.,0.,0.),vec3f(dir.z,0.,-dir.x)/max(a,.0001),a>.0001);
        let vertical = cross(dir,across);
        world = centre+across*((uv.x-.5)*diameter/.82)+vertical*((uv.y-.5)*(a*h+b*diameter)/.82);
        ${cinematicTrees&&level===2?`
        // The fifth vertex brings the crown forward between the outer
        // branches. Account for the height seen along the viewing ray
        // when looking down, where a flat plane intersects the hillside.
        let middle=vertexInputs.position.z;
        let row=(uv.y-.5)/.82;
        let span=max(.01,a*h+b*diameter);
        let depth=(row*a*b*(h*h-diameter*diameter)+middle*.39*h*diameter)/span;
        // Match the LOD 1 stem lean and shoulder variation. The regional
        // quad takes over at 3 km, so unwind the offset well before then.
        let lean=(fract(seed*5.782)-.5)*.13*(row+.5);
        let width=(fract(seed*23.4)-.5)*.24*(uv.x-.5);
        let arch=middle*(fract(seed*8.17)-.5)*.085;
        let shapeWeight=1.-smoothstep(1900.,2850.,d);
        world+=shapeWeight*(dir*depth+across*(diameter*(lean+width))+vertical*(span*arch));`:''}
        layer = atan2(b*diameter,max(.001,a*h))*1.909859;
        if (fract(seed*13.0)>.5) { uv.x = 1.0-uv.x; }
        n = dir;`}
      vertexOutputs.tree = vec4f(kind,seed,shape.w,layer);
      vertexOutputs.texcoord = uv;
      ${shadow?'vertexOutputs.shade=vec4f(0.,0.,fade,d);':`
      let slope=clamp(dot(normalize(vec3f(-ground.x,1.,-ground.y)),uniforms.sunlight),0.,1.);
      vertexOutputs.stand=vec4f(base.xz,slope,h*uniforms.pixels/d);
      ${crownVolume?`// Estimate how far a sunward ray travels under adjacent whorls.
      // Use the true branch offset, before the camera transform. Exposed
      // tips retain the sky and beam while the core sees scattered light.
      let crownRadius=length(radius);
      let sunward=dot(rot*radius,uniforms.sunlight.xz);
      let mantle=select(.46,.55-.31*p.y,kind==0.);
      let canopyDepth=saturate((mantle-crownRadius)*2.1);
      let lee=saturate(.46-1.6*sunward-.48*p.y*uniforms.sunlight.y);
      let exposedLeader=smoothstep(.78,1.,p.y);
      let depth=valleyTree*(1.-exposedLeader)*(.58*canopyDepth+.42*lee);
      ${lateralBranches?`// Track exposure along an actual stem-to-tip path. The
      // terminal needles see more sky than the sheltered inner whorl.
      let boughDepth=mix(depth,1.-arm,.38*(1.-exposedLeader));
      vertexOutputs.lighting=vec4f(n,select(depth,boughDepth,lateral));`:
      'vertexOutputs.lighting=vec4f(n,depth);'}`:'vertexOutputs.lighting = n;'}
      vertexOutputs.shade = vec4f((world.y-base.y)/h,ground.z,fade,d);
      vertexOutputs.treePosition=world;
      ${canopy?'vertexOutputs.crownHeight=h;':''}`}
      let mv=uniforms.view*vec4f(world,1.);
      vertexOutputs.position=uniforms.projection*mv;
      ${billboard?`
      // A subpixel crown can disappear on alternating landscape samples.
      // Centre its raster footprint before the 3 km fan-to-quad handoff.
      // Both banks use the same stem distance, even during a delayed repack.
      let stableCrown=smoothstep(2200.,3000.,d);
      vertexOutputs.position+=vec4f(uniforms.sceneryJitter*(vertexOutputs.position.w*stableCrown),0.,0.);`:''}
      ${shadow?'':`
      vertexOutputs.crownOffset=vec2f(0.);
      if(fade<.999){
        // Project onto the stem-to-eye plane, independent of camera yaw,
        // roll and clip W. Mesh and fan share the same dissolve cells.
        let spanXZ=length(dir.xz);
        let tangent=select(vec3f(1.,0.,0.),vec3f(dir.z,0.,-dir.x)/max(spanXZ,.0001),spanXZ>.0001);
        let local=world-centre;
        vertexOutputs.crownOffset=(uniforms.pixels/d)*vec2f(dot(local,tangent),dot(local,cross(dir,tangent)));
      }`}
    }
  `;
  const fragment = varyings + (shadow ? `
    uniform shadowPower: f32;
    uniform crownShadows: f32;
    @fragment
    fn main(input: FragmentInputs) -> FragmentOutputs {
      let uv = input.texcoord;
      // Keep a narrow root contact inside a shallower sky-occlusion skirt.
      // Fade the core before its diameter falls below a few screen pixels.
      let radial=dot(uv,uv);
      let skirt=exp(-radial*13.);
      let core=exp(-radial*165.);
      let contact=mix(skirt,.55*skirt+1.02*core,
        (1.-smoothstep(40.,112.,input.shade.w))*select(0.,1.,input.tree.x<5.));
      let p = vec2f(uv.x,(uv.y-input.tree.w*.58)/(.92+input.tree.w*.84));
      let projected = 1.0-smoothstep(.045,.32,dot(p,p));
      let longShadow=1.-uniforms.crownShadows*(1.-smoothstep(115.,150.,input.shade.w));
      let alpha = (${m79?'.59*contact+.69':'.43*contact+.47'}*projected*longShadow*smoothstep(.01,.28,uniforms.sunlight.y))*input.shade.z*uniforms.shadowPower;
      ${cinematicTrees?`if(input.tree.x==7.){
        let root=.21*contact+.12*projected*smoothstep(.01,.28,uniforms.sunlight.y);
        let shortRange=1.-smoothstep(8.,16.,input.shade.w);
        fragmentOutputs.color=vec4f(.016,.022,.008,root*shortRange*input.shade.z*uniforms.shadowPower);
        return fragmentOutputs;
      }`:''}
      fragmentOutputs.color = vec4f(.009,.013,.016,min(.73,alpha));
    }` : `
    uniform cameraPosition:vec3f;
    ${field?`
    uniform shadowNear:mat4x4f;
    uniform shadowFar:mat4x4f;
    uniform groundEye:vec4f;
    uniform shadowParams:vec4f;
    uniform cloudSolar:vec4f;
    ${ridge?ridgeWGSL(dynamicSun):''}
    ${cinematic||ledgeVegetation?canopyWGSL:''}${forestDaylight?'uniform forestDaylight:vec2f;':''}
    ${groundTransmissionWGSL}${cloudShadeWGSL}`:''}
    ${detailWeightWGSL}
    ${canopy?'uniform canopyBox:vec4f; var canopyFieldSampler:sampler; var canopyField:texture_2d<f32>;':''}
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
        if(weight>0.){
         let sample=textureSampleLevel(stand${i},stand${i}Sampler,uv,uniforms.groundMip[${i}]).rgb;
         result+=vec4f(sample,1.)*weight;
        }
       }
      }`).join('')}
      return result;
    }
    uniform variation: f32;
    uniform debugLod: f32;
    ${aerial?`
    uniform directionalSky: vec4f;
    uniform skyTint: vec3f;
    uniform aerialLight: vec4f;
    ${valley?valleyAir:aerialWGSL}
    ${valley&&ridge?"uniform skyContrast:f32;"+slopeColour:""}`:`
    uniform fogDensity: f32;
    uniform haze: vec3f;`}
    ${close?`var branchMapSampler:sampler;
    var branchMap:texture_2d<f32>;`:''}
    ${parallax?`var crownDepthSampler:sampler;
    var crownDepth:texture_2d<f32>;`:''}
    ${photoFir||lateralBranches?`var firPhotoSampler:sampler;
    var firPhoto:texture_2d<f32>;
    var firMaskSampler:sampler;
    var firMask:texture_2d<f32>;`:''}
    ${photoFir?`var firBarkSampler:sampler;
    var firBark:texture_2d<f32>;`:''}
    var treesSampler: sampler;
    var trees: texture_2d<f32>;
    @fragment
    fn main(input: FragmentInputs) -> FragmentOutputs {
      let palette = array<vec3f,8>(${u.palette.value.map(c=>`vec3f(${c.r},${c.g},${c.b})`).join(',')});
      let kind = i32(input.tree.x+.5);
      let seed = input.tree.y;
      let layer = input.tree.w;
      let uv = input.texcoord;
      // Reuse interpolated world position rather than exporting another
      // three perspective-correct components at every foliage vertex.
      let viewRay=uniforms.cameraPosition-input.treePosition;
      var albedo = palette[clamp(kind,0,7)];
      var n = normalize(input.lighting.xyz);
      var variation = 1.0;
      ${normalFir?`// Reconstruct the shoot axes before fade and alpha rejection.
      let twigDxUV=dpdx(uv);
      let twigDyUV=dpdy(uv);
      let twigDxWorld=dpdx(input.treePosition);
      let twigDyWorld=dpdy(input.treePosition);`:''}
      ${volumeOptics?`let standRegion:f32=${botanical?'1.':'1.-smoothstep(4952.,5000.,max(abs(input.stand.x),abs(input.stand.y)))'};
      var twigMass=.72;`:''}
      ${close ? `
        ${lateralBranches?'let sprayDetail=smoothstep(18.,65.,input.stand.w);':''}
        ${splitNear?nearSamples:splitMaps?branchSamples:clustered?'':summer?`
        // Three leaf sets and a bark tile share the existing mask lookup.
        // Keep the selector constant per shoot and bound the mip footprint.
        let choice=floor(fract(seed*13.71+layer*7.31)*3.);
        let tile=select(vec2f(choice-2.*floor(choice*.5),floor(choice*.5)),vec2f(1.),layer<.5);
        let leaves=vec2f(select(uv.x,1.-uv.x,fract(seed*41.)>.5),uv.y);
        let trunk=abs(fract(vec2f(uv.x*.88,input.shade.x*2.5)+vec2f(seed))*2.-1.);
        let local=clamp(select(leaves,trunk,layer<.5),vec2f(.012),vec2f(.988));
        let spray=textureSampleBias(trees,treesSampler,(local+tile)*.5,-.65);`:floraDetail?
         'let spray = textureSampleBias(trees,treesSampler,uv,-.65);':closeFlora?
         'let spray = textureSampleBias(trees,treesSampler,uv,-.85).rg;':
         'let spray = textureSample(trees,treesSampler,uv).rg;'}
        ${splitMaps||splitNear?'':cinematicTrees?`
        // Bark and crown clusters have separate vertex UVs. One lookup
        // supplies both the fissures and coarse branch relief.
        ${earlyCluster?`// Keep derivatives uniform, even on dissolving mid crowns. Bark
        // needs the fissure channel only, never the second relief tap.
        let fineUV=uv.yx*vec2f(-2.59,2.59);
        let baseDx=dpdx(uv);let baseDy=dpdy(uv);
        let fineDx=dpdx(fineUV);let fineDy=dpdy(fineUV);
        ${fadeDiscard}
        var clusterPattern=vec4f(0.);
        if(layer<2.5){
         let pattern=textureSampleGrad(branchMap,branchMapSampler,uv,baseDx,baseDy);
         clusterPattern=pattern;
        }`:
        'let pattern=textureSample(branchMap,branchMapSampler,uv);'}
        let fissure=${earlyCluster?'clusterPattern':'pattern'}.a;
        let bark=vec3f(fissure,1.-fissure,fissure);
        ${clustered?`
        let coarse=${earlyCluster?'clusterPattern':'pattern'}.rgb;
        ${earlyCluster?`var fine=vec3f(0.);
        if(layer>=.5&&layer<2.5){
         fine=textureSampleGrad(branchMap,branchMapSampler,fineUV,fineDx,fineDy).rgb;
        }`:'let fine=textureSample(branchMap,branchMapSampler,uv.yx*vec2f(-2.59,2.59)).rgb;'}`:''}`:`
        let world=input.treePosition;
        let grainUV=world.xz+world.y*vec2f(.035,-.018);
        let bark=textureSample(branchMap,branchMapSampler,grainUV*.087).rgb;
        let cluster=world.xz+world.y*vec2f(.83,1.13);
        let coarse=textureSample(branchMap,branchMapSampler,cluster/159.).rgb;
        let fine=textureSample(branchMap,branchMapSampler,(cluster.yx-world.y*1.64)/68.).rgb;`}
        if (layer<.5) {
          let birch=kind==2 || kind==3;
          albedo=select(vec3f(.119,.074,.043),vec3f(.45,.42,.35),birch);
          if(kind==1){
            let copper=smoothstep(.28,.78,input.shade.x+.21*(bark.b-.5));
            albedo=mix(albedo,vec3f(.215,.111,.059),copper*(.52+.42*fract(seed*13.2)));
          }
          albedo*=(.64+bark.b*.58)*select(1.,1.-.58*smoothstep(.63,.81,bark.b),birch);
          n+=.36*vec3f(bark.r-.5,0.,bark.g-.5);
          ${summer?`
          let grooves=smoothstep(.15,.68,spray.r);
          let timber=mix(vec3f(.055,.044,.034),albedo,select(.83,1.,kind==1));
          let silver=mix(vec3f(.51,.48,.405),vec3f(.079,.068,.048),spray.b);
          albedo=select(timber*(.44+.79*grooves),silver*(.81+.32*spray.r),birch)*(.78+.4*spray.a);
          n+=vec3f(n.z,0.,-n.x)*(spray.g-.5)*select(.64,.22,birch);`:''}
          ${photoFir?`if(kind<2){
            let wood79=textureSampleLevel(firBark,firBarkSampler,uv*vec2f(1.,3.),clamp(log2(5400./max(input.stand.w,1.)),0.,6.)).rgb;
            albedo=wood79*wood79*.72;
          }`:''}
        }${clustered?'':` else if (layer<1.5) {
          ${floraDetail?`let treeLeaf=select(spray.r,spray.g,kind>=2);
          let sedge=layer>1.125;
          let leaf=select(select(treeLeaf,spray.b,kind==6),spray.a,sedge);
          if(sedge){albedo=vec3f(.13,.16,.048);}`:
          'let leaf = select(spray.r,spray.g,kind>=2);'}
          ${photoFir?`if(kind<2){
            // Upper-right branch in the Poly Haven fir atlas.
            let st79=${naturalFlora?`select(vec2f(.81+.36*(uv.x-.5),.395-.39*uv.y),
              vec2f(.82-.32*(uv.x-.5),.798-.346*uv.y),${firMirror})`:
              'vec2f(.81+.36*(uv.x-.5),.395-.39*uv.y)'};
            let mip79=clamp(log2(${normalFir?'1820.':naturalFlora?'910.':'1480.'}/max(input.stand.w,1.)),0.,${normalFir?'6.':'5.'});
            ${normalFir?`let needles79=textureSampleLevel(firMask,firMaskSampler,st79,mip79).rgb;
            let mask79=needles79.r;`:'let mask79=textureSampleLevel(firMask,firMaskSampler,st79,mip79).r;'}
            if(mask79<${naturalFlora?'mix(.145,.29,smoothstep(65.,310.,input.stand.w))':'.145'}){discard;}
            let fir79=textureSampleLevel(firPhoto,firPhotoSampler,st79,mip79).rgb;
            albedo=${naturalFlora?'mix(albedo,fir79*fir79*vec3f(.62,.84,.72),.72)':'fir79*fir79*vec3f(.58,.77,.62)'};
            ${naturalFlora?`// Needle tufts turn out from the spine and admit light
            // through the thinner tips, including at grazing angles.
            ${crownVolume?'twigMass=saturate(mask79*(1.12-.42*uv.y));':''}
            ${normalFir?`// The OpenGL map points +Y toward the top of the PNG.
            // Both samples decrease atlas V along the shoot. Only the
            // second sample mirrors U. Avoid NaNs on degenerate UVs.
            let orient=sign(twigDxUV.x*twigDyUV.y-twigDxUV.y*twigDyUV.x);
            let armU=twigDxWorld*twigDyUV.y-twigDyWorld*twigDxUV.y;
            let armV=twigDyWorld*twigDxUV.x-twigDxWorld*twigDyUV.x;
            let normUV=vec2f(dot(armU,armU),dot(armV,armV));
            let flipU=select(1.,-1.,${firMirror});
            let bump79=(needles79.gb*2.-1.)*vec2f(flipU,1.)*orient*
              inverseSqrt(max(normUV,vec2f(1e-18)));
            let detail79=armU*bump79.x+armV*bump79.y;
            n+=.84*smoothstep(.18,.72,mask79)*(detail79-n*dot(n,detail79));`:
            `let tuft=(uv.x-.5)*.85+(mask79-.62)*.54;
            n+=vec3f(n.z,.26,-n.x)*tuft;`}
            variation=(.48+.58*mask79)*(.74+.49*uv.y);`:'variation=.52+.58*mask79;'}
          }else{`:''}
          ${regionalForest&&level===0?`let rim=smoothstep(.24,.49,abs(uv.x-.5));
          let leafCut=.205+select(0.,(.078+.19*rim)*smoothstep(35.,118.,input.stand.w),kind>=2&&kind<5);
          if(leaf<leafCut){discard;}`:'if (leaf<.205) {discard;}'}
          variation = .48+leaf*.74;
          ${crownVolume?'twigMass=saturate(leaf*(1.08-.36*uv.y));':''}
          ${naturalFlora&&level===0?`if(kind>=2){
            let exposed=clamp(uv.y,0.,1.);
            let leaflet=clamp((leaf-.45)*1.8,-.4,.8);
            n+=vec3f(n.z,.34,-n.x)*leaflet*.46;
            variation*=.76+.32*exposed+.22*leaflet;
            if(kind==6||kind==7){
             // A patch shares moisture while individual leaves still vary.
             let dry=saturate(.29+.27*sin(dot(input.stand.xy,vec2f(.34,.19)))+.44*fract(seed*27.93));
             let rib=clamp((leaf-.52)*2.,-.44,.7);
             variation*=.84+.38*exposed+.32*rib;
             n+=vec3f(n.z,.19,-n.x)*rib*.74;
             let moss=mix(vec3f(.042,.073,.017),vec3f(.118,.15,.032),dry);
             let hay=mix(vec3f(.069,.118,.024),vec3f(.178,.158,.058),dry);
             albedo=select(moss,hay,kind==7)*mix(vec3f(.83,.86,.76),vec3f(1.36,1.28,1.08),exposed);
            }
          }`:''}
          ${photoFir?'}':''}
          ${closeFlora?`// Leaf tips have less overhead foliage than the base.
          // Use the shoot coordinate, independent of the local slope.
          let outer=clamp(uv.y,0.,1.);
          variation*=.71+.40*outer;
          albedo*=mix(vec3f(.88,.96,1.),vec3f(1.09,1.05,.87),outer);`:''}
        }`}${cinematicTrees&&level===0?'':` else if(layer<2.5){
          let clump=coarse.b*.68+fine.b*.32;
          ${botanical&&crownVolume&&level===1?'if(clump<.1449){discard;}':''}
          variation=.96+(clump-.42)*mix(.62,1.05,smoothstep(7.,25.,input.stand.w));
          let bump=(coarse.rg-.5)*1.25+(fine.gr-.5)*.72;
          n+=vec3f(bump.x,.52*(clump-.42),bump.y);
          ${naturalFlora&&level===1?`// Break up smooth mid-distance lobes with paired light and
          // occlusion on the existing twig relief, fading below 9 px.
          if(kind<5){
           let resolved=smoothstep(7.,28.,input.stand.w);
           variation*=1.+resolved*clamp((clump-.48)*1.38,-.43,.41);
           n+=resolved*vec3f(bump.x,.65*(fine.b-.5),bump.y)*.57;
          }`:''}
          let grazing=abs(dot(normalize(n),normalize(viewRay)));
          ${crownVolume?`twigMass=saturate(.18+.83*clump+.22*grazing);`:''}
          ${crownVolume&&level===1?`// Keep small gaps between lateral leaf clusters on the outer crown.
          let gaps=smoothstep(18.,64.,input.stand.w)*(1.-grazing);
          if(clump<.145+.21*gaps){discard;}`:
          `if(clump<${clustered?'.48-.34':'.37-.36'}*grazing){discard;}`}
        }`}${lateralBranches?` else if(kind<2){
          // Centre each Poly Haven twig on its secondary axis. Trim the
          // transparent atlas gutters, retaining both lateral forks.
          let primary=layer>3.25;
          let rightShoot=layer>select(3.02,3.52,primary);
          let across=uv.x-.5;
          let shootUV=select(vec2f(.81+.36*(.83*across+.01+.05*uv.y),.395-.39*(.12+.70*uv.y)),
            vec2f(.82-.32*(.78*across+.11-.13*uv.y),.798-.346*(.105+.805*uv.y)),rightShoot);
          // A shoot spans about .28 of this 2K atlas. Use gradients
          // captured before the LOD discard and stop at the 32px mip
          // to avoid borrowing colour from the adjacent twig.
          let axisDx=${cinematicTrees?'baseDx':'sprayDx/sprayScale'};
          let axisDy=${cinematicTrees?'baseDy':'sprayDy/sprayScale'};
          let footprint=max(dot(axisDx,axisDx),dot(axisDy,axisDy));
          let shootMip=clamp(.5*log2(max(1.,footprint*576.*576.))-.5,0.,6.);
          let texel=textureSampleLevel(firMask,firMaskSampler,shootUV,shootMip).rgb;
          let density=texel.r;
          // Keep a connected leader and side stems. The two points at
          // (+/-.5,.58/.62) are also the roots of the secondary shoots.
          let wing=abs(across);
          var spine=(1.-smoothstep(.012,.064,wing))*(1.-smoothstep(.28,.8,uv.y));
          var cutoff=mix(.17,.23,sprayDetail);
          if(primary){
            // Bend the stems inward from the triangle edges. Taper
            // toward the tip while preserving each shoulder endpoint.
            let bend=wing*(.5-wing);
            let arc=uv.y*(1.-uv.y)*select(-.18,.18,rightShoot);
            let taper=1.-.55*uv.y;
            let leader=(1.-smoothstep(.009,.044,abs(across-arc)/taper))*(1.-smoothstep(.70,.98,uv.y));
            let side=abs(uv.y-wing*select(1.16,1.24,across>0.)-.95*bend);
            let rib=(1.-smoothstep(.006,.025,side))*(1.-smoothstep(.43,.55,wing));
            spine=max(leader,rib);
            // Gradually close subpixel gaps toward the atlas handoff.
            cutoff=mix(.085,.155,sprayDetail);
          }
          let mass=max(density,spine);
          if(mass<cutoff){discard;}
          let pigment=textureSampleLevel(firPhoto,firPhotoSampler,shootUV,shootMip).rgb;
          let needle=pigment*pigment*vec3f(.62,.84,.72);
          albedo=mix(albedo,needle,smoothstep(.12,.55,density)*mix(.34,.72,sprayDetail));
          albedo=mix(albedo,vec3f(.089,.067,.039),spine*(1.-density));
          // Bend the local shading normal around the shoot, reversing
          // the signed U relief on the mirrored photograph.
          let relief=texel.gb*2.-1.;
          n+=vec3f(n.z,0.,-n.x)*select(relief.x,-relief.x,rightShoot)*.49*sprayDetail;
          n.y+=relief.y*.35*sprayDetail;
          twigMass=saturate(mass*(1.12-.42*uv.y));
          variation=mix(.84,1.09,uv.y)*(.82+.34*mass);
        }`:''} else if (${cinematicTrees&&level===0?'kind!=7 && ':''}abs(uv.x-.5)>.5-.46*uv.y) {discard;}` : `
        let dx=dpdx(uv);
        let dy=dpdy(uv);
        // Keep derivatives in uniform control flow, then reject faded
        // impostors before sampling the depth and colour atlases.
        ${fadeDiscard}
        let mip=clamp(.5*log2(max(dot(dx,dx),dot(dy,dy))*${crownTile*crownTile}.+.0001),0.,4.);
        let row = min(floor(layer),2.0);
        ${cinematicTrees?`
        let form=crownForm(seed,input.shade.y);
        let base=vec2f(f32(kind)+f32(form%2u)*6.,row+f32(form/2u)*4.);
        let stride=vec2f(1./24.,1./12.);`:`
        let base=vec2f(f32(kind),row+${botanical?'min(3.,floor(seed*4.))':'floor(seed*2.0)'}*4.0);
        let stride=${botanical?'vec2f(.125,.0625)':'vec2f(.125)'};`}
        var coord=(clamp(uv,vec2f(.084),vec2f(.916))+base)*stride;
        ${botanical?botanicalOutline:naturalFlora?atlasOutline:''}
        ${volumeOptics&&!botanical?atlasWhorls:''}
        ${cinematicTrees?`
        var sideWeight=0.;
        if(input.stand.w>8.){
          let axis=vec2f(cos(6.283*seed),sin(6.283*seed));
          let eyeDir=normalize(viewRay.xz+vec2f(.0001));
          let azimuth=dot(eyeDir,axis);
          sideWeight=smoothstep(.38,.91,abs(azimuth))*smoothstep(8.,18.,input.stand.w);
          ${parallax?`
          // Reproject against the closest elevation in each baked azimuth.
          // Residual is zero on either axis and fades out towards top-down.
          if(input.stand.w>14. && input.shade.y<.91){
            let sampleUV=coord+vec2f(0.,round(layer-row)*stride.y);
            let lod=max(0.,mip-1.);
            var front=0.;
            var sideDepth=0.;
            if(sideWeight<1.){front=textureSampleLevel(crownDepth,crownDepthSampler,sampleUV,lod).r;}
            if(sideWeight>0.){sideDepth=textureSampleLevel(crownDepth,crownDepthSampler,sampleUV+vec2f(.5,0.),lod).r;}
            let offset=(mix(front,sideDepth,sideWeight)*255.-128.)/180.;
            let residual=azimuth*dot(eyeDir,vec2f(-axis.y,axis.x))*select(1.,-1.,fract(seed*13.)>.5);
            let shift=offset*residual*.24*smoothstep(14.,30.,input.stand.w)*(1.-abs(n.y));
            ${regionalForest&&naturalFlora?`// Reprojection should not cancel the seed-specific
            // crown bend when the depth map fades in above 14 pixels.
            let outlineX=mix(uv.x,coord.x/stride.x-base.x,standRegion);
            coord.x=(base.x+clamp(outlineX+shift,.084,.916))*stride.x;`:
            'coord.x=(base.x+clamp(uv.x+shift,.084,.916))*stride.x;'}
          }`:''}
        }`:''}
        ${botanical?`${cinematicTrees?`// Put the dominant azimuth first so a side-on view never pays
        // for its invisible front row. Both azimuths use the same elevation
        // blend when sideWeight is nonzero (above eight pixels).
        let sideFirst=sideWeight>.5;
        let alternateUV=coord+vec2f(select(.5,0.,sideFirst),0.);
        coord.x+=select(0.,.5,sideFirst);
        sideWeight=min(sideWeight,1.-sideWeight);`:''}
        // Front-facing elevation samples are a convex blend. Start at
        // its dominant row. Even if all other taps returned alpha=1,
        // some fragments still cannot pass the final coverage cutoff.
        let rowBlend=(layer-row)${cinematicTrees?'*smoothstep(1.5,3.,input.stand.w)':''};
        let otherRow=coord+vec2f(0.,stride.y);
        let upper=rowBlend>.5;
        var tree=textureSampleLevel(trees,treesSampler,select(coord,otherRow,upper),mip);
        let firstWeight=max(rowBlend,1.-rowBlend)${cinematicTrees?'*(1.-sideWeight)':''};
        ${!cinematicTrees?'let coverageCut=select(.215,mix(.215,.4,smoothstep(1.,3.,mip)),kind<5);':''}
        if(1.-firstWeight*(1.-tree.a)<${atlasCut}-.0001){discard;}
        if(rowBlend>0.&&rowBlend<1.){
          let second=textureSampleLevel(trees,treesSampler,select(otherRow,coord,upper),mip);
          tree=mix(select(tree,second,upper),select(second,tree,upper),rowBlend);
        }`:`var tree=textureSampleLevel(trees,treesSampler,coord,mip);
        ${cinematicTrees?`if(input.stand.w>1.5){`:''}
          tree=mix(tree,textureSampleLevel(trees,treesSampler,coord+vec2f(0.,stride.y),mip),
            (layer-row)${cinematicTrees?'*smoothstep(1.5,3.,input.stand.w)':''});
        ${cinematicTrees?'}':''}`}
        ${cinematicTrees?`
        if(sideWeight>0.){
          ${botanical?`// Both dominant elevation rows are resolved. Bound the
          // remaining azimuth by a fully opaque sample before either tap.
          if(mix(tree.a,1.,sideWeight)<${atlasCut}-.0001){discard;}`:''}
          let sideUV=${botanical?'alternateUV':'coord+vec2f(.5,0.)'};
          let side=mix(textureSampleLevel(trees,treesSampler,sideUV,mip),
            textureSampleLevel(trees,treesSampler,sideUV+vec2f(0.,stride.y),mip),layer-row);
          tree=mix(tree,side,sideWeight);
        }`:''}
        if (tree.a<${atlasCut}) {discard;}
        var normalXY = (tree.rg/tree.a-vec2f(.502))*2.48;
        ${cinematic?`
        // Filtered twig normals collapse towards the camera at coarse
        // mips. Restore the sunlit shoulder and shaded side of the crown
        // using the existing impostor coordinates, before mirroring.
        let crownUV=(uv-.5)*2.44;
        let taper=select(.55,.17,kind>=2);
        let shoulder=crownUV.x*(1.+taper*max(0.,crownUV.y));
        let envelope=vec2f(shoulder,mix(.26+.47*crownUV.y,crownUV.y,abs(n.y)));
        normalXY=mix(normalXY,clamp(envelope,vec2f(-.91),vec2f(.91)),.48*smoothstep(1.5,4.,mip));`:''}
        ${naturalFlora&&!cinematic?`// Restore shoulder curvature lost in the filtered normal atlas.
        let shoulderUV=(uv-.5)*2.44;
        let curved=vec2f(shoulderUV.x,mix(.23+.52*shoulderUV.y,shoulderUV.y,abs(n.y)));
        let resolved=smoothstep(1.,3.5,mip);
        normalXY=mix(normalXY,clamp(curved,vec2f(-.91),vec2f(.91)),.56*resolved);`:''}
        if(fract(seed*13.)>.5){normalXY.x=-normalXY.x;}
        let across = select(vec3f(1.,0.,0.),normalize(vec3f(n.z,0.,-n.x)),length(n.xz)>.0001);
        n = across*normalXY.x+cross(n,across)*normalXY.y+n*sqrt(max(.03,1.0-dot(normalXY,normalXY)));
        variation = clamp(tree.b/tree.a*1.44,.44,1.17);
        ${volumeOptics?'twigMass=saturate(tree.a*(1.38-.71*variation));':''}`}
      ${close&&!splitMaps&&!earlyCluster&&!splitNear?fadeDiscard:''}
      var stand=vec3f(.046,.067,.034);
      ${cinematicTrees&&level===0?`
      if(kind==8){albedo=mix(vec3f(.11,.095,.076),vec3f(.34,.33,.31),seed);}
      if(kind==9){albedo=mix(vec3f(.073,.04,.018),vec3f(.27,.135,.04),seed);}
      if(kind==7){albedo*=mix(vec3f(.62,.67,.54),vec3f(1.28,1.14,.91),clamp(uv.y,0.,1.));}`:''}
      if(${cinematicTrees&&level===0?'layer>=.5 && kind<8':close?'layer>=.5':'true'}){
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
       // Retain the species hue where dry fields and pale roads would
       // otherwise tint every neighbouring crown the same yellow grey.
       let matched=mix(albedo,leaf*chroma,${source.userData?.norway?'.42':'.74'})*mix(1.,clamp(luminance/leaf,.30,1.20),influence);
       albedo=mix(albedo,matched,confidence);
       ${cinematicTrees&&level===0?`if(kind==7&&uv.x>=0.){
         albedo=mix(albedo,chroma*luminance,.58*confidence*(1.-smoothstep(.0,.46,uv.y)));
       }`:''}
       stand=mix(stand,chroma*luminance,.84*confidence);
      }
      ${cinematicTrees&&level===0?`if(kind==7&&uv.x<0.){
        ${splitNear?'':'if(input.stand.w*input.shade.w<uniforms.pixels*.16||seed<.92){discard;}'}
        albedo=select(vec3f(.77,.52,.12),vec3f(.88,.82,.63),seed>.96);
      }`:''}
      n=normalize(n);
      let daylight = smoothstep(-.12,.27,uniforms.sunlight.y);
      ${volumeOptics?branchOptics(close).replace('input.viewRay','viewRay'):`let direct = max(0.0,dot(n,uniforms.sunlight)*.87+.13);
      let back = .15*pow(max(0.,dot(-normalize(viewRay),uniforms.sunlight)),3.)*(1.-direct);`}
      let level = ${close?'input.shade.x':cinematic?'clamp(input.shade.x+.34*max(0.,input.lighting.y)*max(0.,input.lighting.y),.18,1.)':'clamp(input.shade.x,.32,1.)'};
      // Keep the scanned pigment before stand grading. The diffuse light
      // passing through gaps must not be occluded again by every colour pass.
      ${crownVolume?`// Shelter the branch bases without applying a second cloud shadow.
      // Blend back to the existing atlas lighting with distance.
      let shelterWeight=input.lighting.w*(1.-smoothstep(105.,255.,input.shade.w));
      variation*=1.-shelterWeight*select(.26,.48,layer>.5);
      if(kind<2 && layer>.5){
       albedo*=mix(vec3f(.66,.86,.89),vec3f(.96,1.,.92),smoothstep(.32,.94,level));
      }`:''}
      let branchColour=albedo*variation;
      ${layeredStand?`
      // Diffuse shelter increases down through a dense crown. Keep trunks,
      // ground plants and distant photo matching independent of leaf colour.
      if(kind<5${close?' && layer>=.5':''}){
       let upper=smoothstep(.32,.96,level);
       // Stand closure belongs in irradiance. Do not darken the pigment
       // before applying the same density in the occlusion term below.
       let evergreen=select(vec3f(.76,.92,.89),vec3f(.86,.98,.86),kind==1);
       let pigment=select(evergreen,vec3f(.99,1.075,.81),kind>=2);
       let strength=(1.-smoothstep(1400.,3500.,input.shade.w))*uniforms.variation;
       albedo*=mix(vec3f(1.),pigment*(1.+.09*upper),clamp(strength,0.,1.));
      }`:''}
      ${rockPlants&&level===0?`// Dark woody centres and lighter foliage at the shoot tips.
      if(kind==6){
        albedo*=mix(vec3f(.43,.56,.45),vec3f(1.19,1.64,.83),smoothstep(.12,.86,level));
      }`:''}
      let ao = 1.0-(.27+.29*input.shade.y)*(1.0-smoothstep(.10,.96,level));
      let tint = mix(vec3f(1.0),vec3f(.92+.21*seed,1.0,1.10-.28*seed)*input.tree.z,uniforms.variation);
      ${ridge?'let terrainLight=ridgeTransmission(input.treePosition);':''}
      let localBeam=${dynamicSun&&ridge?'mountainBeam(input.treePosition,uniforms.cameraPosition,terrainLight.x)':
        field?'groundCloudTransmission(input.treePosition,uniforms.cameraPosition)'+(ridge?'*terrainLight.x':''):'1.'};
      let cloudLight=localBeam${forestDaylight?'*uniforms.forestDaylight.x':''};
      ${forestDaylight?`
      // Needle normals describe individual sprays. Estimate the larger
      // crown's light-facing shoulder separately, from the world-space
      // stem axis. Use the reconstructed atlas normal on distant fans.
      let lateralRay=input.treePosition.xz-input.stand.xy;
      let outward=lateralRay*inverseSqrt(.36+dot(lateralRay,lateralRay));
      let facingSun=dot(${close?'outward':'n.xz'},uniforms.sunlight.xz);
      let outerLight=smoothstep(-.52,.59,facingSun+.32*(smoothstep(.31,.92,level)-.5));
      let resolvedCrown=select(0.,smoothstep(2.,14.,input.stand.w),kind<5${close?' && layer>=.5':''});
      let crownBeam=mix(1.,mix(.38,1.46,outerLight),resolvedCrown);
      `:''}
      let slopeLight=mix(.54,1.04,smoothstep(0.,.81,input.stand.z))${forestDaylight?'*crownBeam':''};
      ${cinematic?`
      // Species and canopy density are stable stem attributes across LODs.
      // Keep the brighter birch tips and dark spruce cores distinct even
      // as the photograph takes over from the individual crown palette.
      let foliage=select(0.,1.,kind<6${close?' && layer>=.5':''});
      let needles=select(vec3f(.88,.93,.92),vec3f(1.02,1.,.95),kind==1);
      let pigment=select(needles,vec3f(1.11,1.06,.96),kind>=2);
      let standTone=forestPatch(input.stand.xy)*foliage;
      let species=mix(vec3f(1.),pigment*standTint(standTone),foliage*min(1.,uniforms.variation));
      let density=foliage*clamp(input.shade.y,0.,1.);
      let tip=smoothstep(.31,.92,level);
      // Height inside the stand and the up-sun slope control shelter.
      // More of the lower crown falls into shade when the sun is low.
      let canopyDensity=clamp(density-.32*standTone,0.,1.);
      let shelter=canopyDensity*(1.-tip);
      ${canopy?neighbourLight:'let blocked=0.;'}
      let skyAccess=1.-.34*shelter-.06*canopyDensity-.14*blocked;
      let sunAccess=(1.-(.73-.28*input.stand.z)*shelter)*(1.+.43*tip*foliage)*(1.-.58*blocked);
      albedo*=species;
      ${m76?`// Temper yellow birch highlights and cool the shaded needles.
      let leafHue=select(vec3f(.88,.97,1.04),vec3f(.71,.95,.81),kind>=2);
      albedo*=mix(vec3f(1.),leafHue,foliage*(.96-.28*tip));`:''}`:''}
      ${aerial?`
      let sky=uniforms.directionalSky;
      let indirect=${cinematic?'vec3f(.34,.38,.41)*uniforms.forestDaylight.y*skyAccess':'vec3f(.32,.38,.45)*uniforms.forestDaylight.y'}*mix(vec3f(1.),uniforms.skyTint,sky.w)
          *(1.+.32*(dot(n,sky.xyz)-n.y)*sky.w);`:''}
      ${closeFlora?`// Thin leaves transmit more than needles. Apply the same
      // terrain, canopy and cloud visibility as the direct beam.
      let through=select(0.,select(.09,.26,kind>=2)*uv.y*max(0.,-dot(n,uniforms.sunlight)),layer>.5 && layer<1.5 && kind<=6)${volumeOptics?'*(1.-leafWeight)':''};`:''}
      // Reuse the aerial and woodland prior as a bounded ground reflectance
      // proxy. Horizontal twigs see both hemispheres. Keep a broad sky lobe
      // for two-sided shoots and preserve the directional sky above.
      let floorView=(1.-smoothstep(.22,.91,level))*(.5-.5*n.y);
      ${forestDaylight?`let treeSurface=select(0.,1.,kind<5);
      let groundReturn=clamp(stand*1.65,vec3f(.072,.079,.047),vec3f(.23,.25,.18));
      // Lower, downward-facing shoots see the warm floor even if the
      // outer crown faces away from the sun. The receiving terrain slope
      // controls reflected sunlight, independent of the shoot's direct beam.
      let floorProjection=mix(.54,1.04,smoothstep(0.,.81,input.stand.z));
      let floorLight=mix(vec3f(.066,.058,.038),groundReturn*vec3f(1.68,1.46,1.12),treeSurface)*floorView*daylight
        *(.55*uniforms.forestDaylight.y+.45*cloudLight*floorProjection);
      let skyLobe=1.+treeSurface*(.12+.34*n.y);
      let skyFill=${aerial?'indirect':'vec3f(.32,.38,.45)*uniforms.forestDaylight.y'}*skyLobe;`:`
      let floorLight=vec3f(.066,.058,.038)*floorView*daylight*(.55+.45*cloudLight*slopeLight);
      let skyFill=vec3f(.32,.38,.45);`}
      ${forestDaylight?`
      // Needle pigment already includes the difference between spruce
      // and pine. Route shaded skylight around the additional crown grades.
      // Retain the atlas variation, ambient occlusion and stand shelter.
      let needle=kind<2${close?' && layer>=.5':''};
      let litShoulder=smoothstep(.08,.72,direct*cloudLight*slopeLight);
      let needleShare=select(0.,select(.79,.53,kind==1),needle)*(1.-.86*litShoulder)*daylight;
      ${cinematic?'':`// Legacy foliage has baked twig occlusion as well as stand AO.
      // Release part of the overlap only for diffuse light deep in a
      // shaded crown. Keep bark, direct illumination and tips unchanged.
      let shelteredSky=(1.-ao)*(1.-litShoulder)*resolvedCrown*.48;`}
      let needleLight=branchColour*tint*${cinematic?'ao':'(ao+shelteredSky)'}*skyFill*needleShare*mix(.07,1.,daylight);
      `:''}
      let irradiance = floorLight+skyFill${forestDaylight?'*(1.-needleShare)':''}+vec3f(1.11,1.04,.89)*(direct+back${closeFlora?'+through':''})*cloudLight*daylight*slopeLight${cinematic?'*sunAccess':''};
      var rgb = albedo*variation*ao*tint*irradiance*mix(.07,1.0,daylight);
      ${forestDaylight&&!cinematic?`rgb+=branchColour*tint*(floorLight+skyFill*(1.-needleShare))*shelteredSky*daylight;`:''}
      ${naturalFlora&&level===0?`// Thin, backlit leaves and needle tips.
      if(kind<5&&layer>.5${volumeOptics?' && leafWeight<1.':''}){
        let sunRay=max(0.,dot(-normalize(viewRay),uniforms.sunlight));
        let edge=smoothstep(.27,.91,uv.y)*(.34+.66*abs(2.*uv.x-1.));
        let beam=cloudLight*slopeLight*daylight${cinematic?'*sunAccess':''};
        let rim=edge*beam*sunRay*sunRay*(1.-.64*direct)${volumeOptics?'*(1.-leafWeight)':''};
        rgb+=albedo*ao*variation*vec3f(1.42,1.08,.56)*rim*select(.74,1.04,kind>=2);
      }
      // Diffuse transmission through thin grass and bilberry leaves.
      if((kind==6||kind==7)&&layer>.5){
        let lamina=clamp(uv.y,0.,1.);
        let scatter=.08+.27*lamina*cloudLight*slopeLight;
        rgb*=.58+.56*smoothstep(.03,.69,lamina);
        rgb+=albedo*vec3f(.91,1.,.68)*scatter*daylight;
      }`:''}
      ${m77?`{
       ${cinematic?'':`let foliage=select(0.,1.,kind<6${close?' && layer>=.5':''});
       let tip=smoothstep(.31,.92,level);
       let shelter=clamp(input.shade.y,0.,1.)*(1.-tip);
       let blocked=.55*shelter;`}
       ${crownColour}
       ${m78?grove:''}
      }`:''}
      ${summer?`// Eikesdal summer: olive shaded crowns, yellow-green leaf
      // edges in direct light. Aerial perspective handles distant blue.
      if(kind>=2 && kind<=5 && layer>.5 && layer<1.125){
        let sunlit=clamp(direct*cloudLight*slopeLight*daylight,0.,1.)${cinematic?'*min(1.,sunAccess)':''};
        let edge=sunlit*clamp(uv.y,0.,1.);
        rgb*=mix(vec3f(.91,1.,.93),vec3f(1.36,1.28,.55),edge);
      }`:''}
      ${cinematicTrees&&level===0?`if(kind==7&&uv.x>=0.){
        let blade=smoothstep(.0,.58,uv.y);
        let transmitted=back*cloudLight*daylight*slopeLight;
        rgb=rgb*(.55+.45*blade)+albedo*vec3f(.85,1.,.46)*transmitted*blade;
      }`:''}
      ${cinematic&&!close?`
      // Baked twig occlusion primarily attenuates skylight. Keep direct
      // light on the exposed shoulder separate from the dark interior.
      let exposure=sunAccess*cloudLight*daylight*slopeLight*direct;
      rgb+=albedo*tint*vec3f(1.11,1.04,.89)*exposure*max(0.,1.-variation*ao)*(.30+.43*tip);`:''}
      ${close?'':`
       let tiny=1.-smoothstep(1.,6.5,input.stand.w);
       let regional=smoothstep(3000.,6300.,input.shade.w);
       ${cinematic?`
       // Preserve broad directional light and occlusion at subpixel sizes.
       // Fade the high-frequency normals into the sunlit slope to avoid
       // aliasing from individual needles at grazing angles.
       let facing=mix(input.stand.z,direct,.68-.55*tiny);
       let openness=1.-canopyDensity*(.10+.12*(1.-input.stand.z))-.15*shelter;
       let indirectStand=.48*uniforms.forestDaylight.y*openness;
       let directStand=(.87+.29*tip)*facing*cloudLight*daylight*(1.-.32*shelter)*(1.-.46*blocked);
       stand*=species*(indirectStand+directStand)*mix(.07,1.,daylight);`:`
       stand*=(.50${forestDaylight?'*uniforms.forestDaylight.y':''}+input.stand.z*.71*cloudLight)*mix(.07,1.,daylight);`}
       let standWeight=min(.89,.68*tiny+.31*regional);
       rgb=mix(rgb,stand,standWeight);`}
      ${valleyDaylight&&ridge?`// Reuse the same stand pattern and shelter across crown LODs.
      // Shade the interior and warm exposed leaf tips in direct sun.
      ${cinematic?'':`let foliage=select(0.,1.,kind<6${close?' && layer>=.5':''});
      let tip=level;
      let density=clamp(input.shade.y,0.,1.);
      let standTone=${ledgeVegetation?'forestPatch(input.stand.xy)':'(.5-density)'};
      let shelter=density*(1.-tip);`}
      let shoulderLight=direct*slopeLight*cloudLight*tip;
      let leafLight=vec3f(.76,.83,.76)+vec3f(${ledgeVegetation?'.93,.78,.41':'.64,.52,.30'})*standTone-.32*shelter
          +vec3f(.52,.34,.035)*shoulderLight;
      ${ledgeVegetation?`// Retain species differences as photo matching takes over at distance.
      let conifer=select(vec3f(.46,.63,.68),vec3f(.73,.84,.75),kind==1);
      let broadleaf=select(vec3f(1.19,1.17,.79),vec3f(.85,1.02,.72),kind>=3);
      let crownTint=select(conifer,broadleaf,kind>=2)*(.77+.46*fract(seed*23.51));
      rgb*=mix(vec3f(1.),max(leafLight,vec3f(.04))*crownTint,foliage*daylight);`:
      'rgb*=mix(vec3f(1.),leafLight,foliage*daylight);'}`:''}
      ${m79?`if(kind<5){
       let top79=smoothstep(.16,.94,level);
       let evergreen79=mix(vec3f(.29,.48,.55),vec3f(.64,.88,.81),top79);
       let birch79=mix(vec3f(.49,.64,.48),vec3f(1.09,1.12,.81),top79);
       rgb*=mix(vec3f(1.),select(evergreen79,birch79,kind>=2),daylight);
      }`:''}
      ${bjorliForest?localCrowns(close):''}
      ${forestDaylight?'rgb+=needleLight'+(close?'':'*(1.-standWeight)')+';':''}
      ${forestDaylight?`if(kind<5){
       // Hyytiälä diffuse gap fractions span .09 to .39 from dense
       // spruce-rich stands to open pine. Instance density is a proxy.
       let closure=clamp(input.shade.y,0.,1.);
       let gap=mix(.39,.09,closure);
       let lower=1.-smoothstep(.24,.88,level);
       let sheltered=1.-clamp(direct*cloudLight*slopeLight,0.,1.);
       let wrap=lower*(.35+.65*sheltered)*(.8+.2*n.y);
       let scatter=gap*uniforms.forestDaylight.y*wrap*daylight;
       // Openings admit cooler sky. Recycle some of the diffuse light
       // intercepted by surrounding foliage into sheltered bark and shoots.
       let canopyReturn=closure*lower*sheltered*uniforms.forestDaylight.y*daylight;
       rgb+=branchColour*(vec3f(.94,1.,1.08)*scatter+vec3f(.145,.184,.121)*canopyReturn);
       ${volumeOptics?`// Redirect a fraction of the beam lost within the shoot.
       // Use its existing depth and visibility without illuminating bark.
       let intercepted=(1.-incidentBranch)*leafWeight*cloudLight*slopeLight*daylight${cinematic?'*sunAccess':''};
       let forwardScatter=(.22+.78*forwardBranch)*select(.16,.32,kind>=2);
       rgb+=branchColour*vec3f(1.,.96,.58)*intercepted*forwardScatter;`:''}
      }`:''}
      ${naturalFlora?`// A common stand tint across mesh, branch clusters and the atlas.
      // The cover and per-root seed stay fixed through all three LODs.
      if(kind<5${close?' && layer>.5':''}){
       let vigour=fract(seed*19.73)-.5;
       let opening=.54-clamp(input.shade.y,0.,1.);
       let flush=smoothstep(.54,.97,level)*saturate(direct*cloudLight*slopeLight);
       let speciesTone=select(vec3f(.81,.97,1.07),vec3f(1.03,1.,.88),kind>=2);
       let shoot=vec3f(.48,.29,.045)*flush+vec3f(.45,.28,-.14)*vigour;
       let cohort=speciesTone+shoot+vec3f(.32,.22,.04)*opening;
       rgb*=mix(vec3f(1.),cohort,uniforms.variation*(1.-smoothstep(900.,3200.,input.shade.w)));
      }`:''}
      ${source.userData?.te3Forest&&forestDaylight?coniferResponse(close):''}
      ${field?`rgb=cloudShadeColour(rgb,${ridge?'terrainLight.x':'1.'}-localBeam);`:''}
      ${ridge?'rgb*=terrainLight.y;':''}
      ${valley&&ridge?'rgb*=slopeColour(terrainLight.x*smoothstep(.05,.75,input.stand.z),uniforms.sunlight.y,input.treePosition.y);':''}
      if (uniforms.debugLod>.5) { rgb = vec3f(${['1.0,.21,.07','.11,.84,.21','.08,.41,1.0','.76,.15,.83'][level]}); }
      ${aerial?`
      let color=sceneryAir(max(vec3f(0.),rgb),uniforms.cameraPosition,input.treePosition,
        uniforms.groundEye.w,uniforms.cloudSolar.xyz,uniforms.aerialLight);`:`
      let depth = uniforms.fogDensity/input.position.w;
      let color = mix(pow(uniforms.haze,vec3f(2.2)),max(vec3f(0.),rgb),exp(-depth*depth));`}
      fragmentOutputs.color = vec4f(color,1.0);
    }`);
  const material = shader(scene,source,attributes,['viewProjection','view','projection','cameraPosition'],vertex,fragment);
  if(billboard)bindHorizon(material);
  return {material, update() {
    material.setVector3('sunlight',u.sun.value).setFloat('pixels',u.projection.value);
    if(windState)material.setVector4('plantWind',windState.set(fieldWind.x,fieldWind.y,fieldWind.z,fieldWind.w));
    for (const name of ['lodScale','growth','rangeEnd','density','halfDensity','bankStart','streamClock']) {
      material.setFloat(name,u[name].value);
    }
    if (shadow) material.setFloat('shadowPower',u.shadowPower.value)
      .setFloat('crownShadows',scene.sceneryShadows?.trees?scene.sceneryShadows.power:0);
    else {
      material.setFloat('variation',u.variation.value).setFloat('debugLod',u.debugLod.value);
      if(forestDaylight){
        const light=mountainForest?field.forestLight:field.daylight;
        material.setVector2('forestDaylight',forestDaylight.set(light?.direct??1,light?.diffuse??1));
      }
      if(aerial){
        scene.fogColor.toLinearSpaceToRef(linearHaze,true);
        if(valley&&ridge)material.setFloat('skyContrast',field.slopeContrast??1);
        material.setVector4('aerialLight',aerialLight.set(linearHaze.r,linearHaze.g,linearHaze.b,aerosolPerKm(scene.fogDensity)))
          .setVector4('directionalSky',field.sceneryDirection).setVector3('skyTint',field.sceneryTint);
      }else material.setFloat('fogDensity',scene.fogDensity).setColor3('haze',scene.fogColor);
      const trees=getTexture(close ? u.sprayMap.value : u.crownMap.value);
      material.setTexture('trees',trees);
      if(photoFir||lateralBranches){
        const photos=u.firPhotos?.value;
        material.setTexture('firPhoto',photos?getTexture(photos[0]):trees);
        material.setTexture('firMask',photos?getTexture(photos[1]):trees);
        if(photoFir)material.setTexture('firBark',photos?getTexture(photos[2]):trees);
      }
      if(canopy)material.setTexture('canopyField',getTexture(canopy.map))
        .setVector4('canopyBox',canopyBox.set(canopy.x,canopy.z,canopy.scale,canopy.power));
      if(ridge)ridge.bind(material);
      if(field?.atlas){
        material.setTexture('cloudAtlas',field.atlas)
          .setMatrix('shadowNear',field.matrices[0]).setMatrix('shadowFar',field.matrices[1])
          .setVector4('cloudSolar',field.solar).setVector4('shadowParams',field.params).setVector4('groundEye',field.groundEye);
      }
      if(parallax)material.setTexture('crownDepth',getTexture(u.crownDepth.value)??trees);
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

export function airflow(scene, source) {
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
export function riverShader(scene, source) {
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
    uniform sceneryJitter: vec2f;
    @vertex fn main(input: VertexInputs) -> FragmentInputs {
      let p = uniforms.world*vec4f(vertexInputs.position,1.0);
      vertexOutputs.point = p.xyz;
      vertexOutputs.channel = vec4f(vertexInputs.uv,vertexInputs.channelWidth,vertexInputs.reachEnd);
      vertexOutputs.speed = vec3f(vertexInputs.flowDirection,vertexInputs.riverSlope);
      vertexOutputs.ridgeA = vertexInputs.horizonA;
      vertexOutputs.ridgeB = vertexInputs.horizonB;
      vertexOutputs.position = uniforms.viewProjection*p;
      ${horizonWGSL}
    }`;
  const current=source.userData?.elvis&&new URLSearchParams(globalThis.location?.search).get('scenery15')!=='0';
  const fragment = current?varyings+currentWGSL+`
    uniform cameraPosition: vec3f;
    uniform sun: vec3f;
    uniform seconds: f32;
    @fragment fn main(input: FragmentInputs) -> FragmentOutputs {
      let width=max(1.,input.channel.z);
      let bank=min(input.channel.x,1.-input.channel.x)*width;
      let depth=smoothstep(.05,min(9.,width*.47),bank);
      let delta=uniforms.cameraPosition-input.point;
      let water=channelWater(input.point,delta,uniforms.sun,uniforms.seconds,input.speed.xy,
        input.speed.z,depth,bank/clamp(width*.2,.6,6.));
      let fade=(1.-smoothstep(2800.,6000.,length(delta)))*smoothstep(0.,1.,input.channel.w);
      fragmentOutputs.color=vec4f(water.rgb,water.a*fade);
    }`:varyings+`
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
  bindHorizon(material);
  return {material,update() {
    material.setFloat('seconds',source.uniforms.time.value).setVector3('sun',source.uniforms.sunDirection.value)
      .setColor3('sky',scene.fogColor);
  }};
}

export function createFlightShader(scene, source, object, getTexture) {
  if (source.name.startsWith('RidgeWings vegetation ')) return createForestShader(scene,source,getTexture);
  if (object?.name === 'PROPELLER_EXPOSURE') return propeller(scene,source);
  if (object?.geometry?.attributes.riverSlope) return riverShader(scene,source);
  return null;
}
