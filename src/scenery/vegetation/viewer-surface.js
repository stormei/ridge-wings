import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';
import {BJORLI_RUNWAY} from '../bjorli/bjorli-airfield-layout.js';

function palette(colors) {
  const entries = colors.map(color => {
    const {r,g,b} = color.clone().convertLinearToSRGB();
    return `vec3f(${r},${g},${b})`;
  });
  return `array<vec3f,${colors.length}>(${entries.join(',')})`;
}

export function inventorySurface(scene,texture,colors) {
  const vertexSource = `
    attribute position: vec3f;
    attribute uv: vec2f;
    varying gridUV: vec2f;
    uniform worldViewProjection: mat4x4f;
    @vertex fn main(input: VertexInputs) -> FragmentInputs {
      vertexOutputs.gridUV = input.uv;
      vertexOutputs.position = uniforms.worldViewProjection*vec4f(input.position,1.0);
    }`;
  const fragmentSource = `
    varying gridUV: vec2f;
    var cells: texture_2d<f32>;
    @fragment fn main(input: FragmentInputs) -> FragmentOutputs {
      let palette = ${palette(colors)};
      let size = vec2i(textureDimensions(cells));
      let cell = vec2i(floor(input.gridUV*vec2f(size)));
      var slot = 0;
      if (all(cell>=vec2i(0)) && all(cell<size)) {
        slot = i32(textureLoad(cells,cell,0).r*255.0+.5);
      }
      fragmentOutputs.color = vec4f(palette[slot],1.0);
    }`;
  const material = new ShaderMaterial('NIBIO SR16',scene,{vertexSource,fragmentSource},{
    shaderLanguage:ShaderLanguage.WGSL,attributes:['position','uv'],uniforms:['worldViewProjection']
  });
  material.setTexture('cells',texture);
  return {material,update(){}};
}

// Aerial colours come from the footprint of each class, then the local soil,
// grass and crown relief add detail at ground level. The diagnostic overlay
// reads the class byte from the native grid before any filtering or lighting.
export function groundSurface(scene,{soil,grass,land,relief,transform,colors,sunDirection,shadow,diagnostic}) {
  const heading = BJORLI_RUNWAY.headingDeg*Math.PI/180;
  const vertexSource = `
    attribute position: vec3f;
    attribute normal: vec3f;
    varying ground: vec3f;
    varying slope: vec3f;
    uniform worldViewProjection: mat4x4f;
    @vertex fn main(input: VertexInputs) -> FragmentInputs {
      vertexOutputs.ground = input.position;
      vertexOutputs.slope = input.normal;
      vertexOutputs.position = uniforms.worldViewProjection*vec4f(input.position,1.0);
    }`;
  const fragmentSource = `
    varying ground: vec3f;
    varying slope: vec3f;
    uniform cameraPosition: vec3f;
    uniform sun: vec3f;
    uniform grid: vec4f;
    uniform showCover: f32;
    uniform shadowPower: f32;
    uniform fogDensity: f32;
    uniform haze: vec3f;
    var landSampler: sampler;
    var land: texture_2d<f32>;
    var soilSampler: sampler;
    var soil: texture_2d<f32>;
    var grassSampler: sampler;
    var grass: texture_2d<f32>;
    var reliefSampler: sampler;
    var relief: texture_2d<f32>;
    fn linear(color: vec3f) -> vec3f { return pow(color,vec3f(2.2)); }
    @fragment fn main(input: FragmentInputs) -> FragmentOutputs {
      let p = input.ground.xz;
      let uv = p*uniforms.grid.xy+uniforms.grid.zw;
      let grain = linear(textureSample(soil,soilSampler,p/340.0).rgb).rg;
      let offset = (grain-vec2f(.29,.25))*6.0;
      var base = linear(textureSample(land,landSampler,uv+uniforms.grid.xy*offset).rgb);
      let dist = distance(input.ground,uniforms.cameraPosition);
      let forest = (1.0-smoothstep(.05,.14,base.r))*smoothstep(.001,.025,base.g-base.b);
      let strip = p-vec2f(${BJORLI_RUNWAY.centerX},${BJORLI_RUNWAY.centerZ});
      let axis = vec2f(${Math.sin(heading)},${-Math.cos(heading)});
      let field = (1.0-smoothstep(21.0,58.0,abs(dot(strip,vec2f(-axis.y,axis.x)))))
        *(1.0-smoothstep(415.0,470.0,abs(dot(strip,axis))));
      base = mix(base,vec3f(.22,.24,.10),field*.92);
      let rotated = mat2x2f(.8,-.6,.6,.8)*p;
      let textureLight = linear(textureSample(grass,grassSampler,rotated/65.0).rgb).g/.136;
      let region = linear(textureSample(soil,soilSampler,rotated/1600.0).rgb);
      let pasture = linear(textureSample(grass,grassSampler,p/585.0).rgb).r;
      let variation = ((region.r-.29)*1.8+(pasture-.16)*2.6)*mix(.25,1.0,smoothstep(450.0,2100.0,dist));
      base *= clamp(.54+grain.r*.77+.25*textureLight+variation,.52,1.65);
      let crowns = textureSample(relief,reliefSampler,(p+offset)/624.0).rgb;
      let side = dot(crowns.rg-vec2f(.5),uniforms.sun.xz);
      let light = 1.0+.18*crowns.b+uniforms.shadowPower*(side*1.43+(crowns.b-.38)*.88);
      base *= mix(1.0,max(.25,light),forest*smoothstep(400.0,1800.0,dist)*(1.0-field));
      let nearby = 1.0-smoothstep(38.0,200.0,dist);
      let dirt = linear(textureSample(soil,soilSampler,p/3.8).rgb);
      let turf = linear(textureSample(grass,grassSampler,rotated/4.3).rgb);
      let detail = mix(turf/vec3f(.17,.135,.06),dirt/vec3f(.3,.26,.15),forest*(1.0-field));
      base *= mix(vec3f(1.0),clamp(detail,vec3f(.28),vec3f(2.0)),nearby*.88);
      let direct = clamp(dot(normalize(input.slope),uniforms.sun),0.0,1.0);
      let irradiance = vec3f(.42,.46,.53)+vec3f(.98,.92,.83)*direct;
      let depth = uniforms.fogDensity*dist;
      var color = mix(uniforms.haze,pow(base*irradiance,vec3f(1.0/2.2)),exp(-depth*depth));
      if (uniforms.showCover>.5) {
        let palette = ${palette(colors)};
        let size = vec2i(textureDimensions(land));
        let cell = clamp(vec2i(uv*vec2f(size)),vec2i(0),size-vec2i(1));
        let slot = i32(textureLoad(land,cell,0).a*255.0+.5);
        color = palette[slot];
      }
      fragmentOutputs.color = vec4f(color,1.0);
    }`;
  const material = new ShaderMaterial('Bjorli land cover',scene,{vertexSource,fragmentSource},{
    shaderLanguage:ShaderLanguage.WGSL,attributes:['position','normal'],uniforms:['worldViewProjection','cameraPosition']
  });
  material.setTexture('land',land).setTexture('soil',soil).setTexture('grass',grass).setTexture('relief',relief)
    .setVector4('grid',transform).setVector3('sun',sunDirection);
  return {material,update(){
    material.setFloat('shadowPower',shadow.value).setFloat('showCover',Number(diagnostic.value))
      .setFloat('fogDensity',scene.fogDensity).setColor3('haze',scene.fogColor);
  }};
}
