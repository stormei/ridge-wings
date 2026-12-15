import {BufferAttribute, BufferGeometry, Color, DoubleSide, Material, Mesh, Vector2} from 'three';
import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {ShaderLanguage} from '@babylonjs/core/Materials/shaderLanguage.js';

// A WebGPU line list is one physical pixel wide. Expand the recorded track
// into a ribbon after projection to preserve its width in CSS pixels.
const vertexSource = `
  attribute position: vec3f;
  attribute opposite: vec3f;
  attribute uv: vec2f;
  attribute color: vec4f;
  uniform worldViewProjection: mat4x4f;
  uniform viewport: vec2f;
  uniform width: f32;
  varying tint: vec4f;
  varying metres: f32;
  @vertex fn main(input: VertexInputs) -> FragmentInputs {
    let p = uniforms.worldViewProjection * vec4f(input.position,1.0);
    let q = uniforms.worldViewProjection * vec4f(input.opposite,1.0);
    let direction = (q.xy*p.w-p.xy*q.w)*uniforms.viewport;
    let normal = vec2f(-direction.y,direction.x)/max(length(direction),.0001);
    let offset = input.uv.y*uniforms.width*p.w*normal/max(uniforms.viewport,vec2f(1.0));
    vertexOutputs.position = p+vec4f(offset,0.0,0.0);
    vertexOutputs.metres = input.uv.x;
    vertexOutputs.tint = input.color;
  }
`;
const fragmentSource = `
  varying tint: vec4f;
  varying metres: f32;
  uniform dash: f32;
  uniform gap: f32;
  @fragment fn main(input: FragmentInputs) -> FragmentOutputs {
    if (input.metres % (uniforms.dash+uniforms.gap) > uniforms.dash) { discard; }
    fragmentOutputs.color = vec4f(pow(input.tint.rgb,vec3f(1.0/2.2)),input.tint.a);
  }
`;

export function createReplayLine(points, colors, options) {
  const count = Math.max(0,points.length/3-1);
  const geometry = new BufferGeometry();
  const pos = new Float32Array(count*12), other = new Float32Array(count*12);
  const uv = new Float32Array(count*8), tint = new Float32Array(count*16);
  const index = new Uint32Array(count*6);
  const color = new Color(options.color ?? 0xffffff);
  let distance = 0;
  for (let i = 0; i < count; i++) {
    const a = i*3, b = a+3, v = i*4;
    const length = Math.hypot(points[b]-points[a],points[b+1]-points[a+1],points[b+2]-points[a+2]);
    for (let k = 0; k < 4; k++) {
      const here = k<2 ? a : b, there = k<2 ? b : a;
      for (let c = 0; c < 3; c++) {
        pos[(v+k)*3+c] = points[here+c];
        other[(v+k)*3+c] = points[there+c];
      }
      if (colors) color.fromArray(colors,here);
      color.toArray(tint,(v+k)*4);
      tint[(v+k)*4+3] = options.opacity ?? 1;
      uv[(v+k)*2] = distance+(k<2 ? 0 : length);
      uv[(v+k)*2+1] = k===0 || k===3 ? -1 : 1;
    }
    index.set([v,v+1,v+2,v+2,v+1,v+3],i*6);
    distance += length;
  }
  geometry.setAttribute('position',new BufferAttribute(pos,3));
  geometry.setAttribute('opposite',new BufferAttribute(other,3));
  geometry.setAttribute('uv',new BufferAttribute(uv,2));
  geometry.setAttribute('color',new BufferAttribute(tint,4));
  geometry.setIndex(new BufferAttribute(index,1));
  const source = new Material();
  source.setValues({vertexColors:true,depthTest:false,depthWrite:false,transparent:true,side:DoubleSide});
  source.resolution = new Vector2();
  source.userData.createBabylonMaterial = scene => {
    const material = new ShaderMaterial('Flight replay',scene,{vertexSource,fragmentSource},{
      shaderLanguage:ShaderLanguage.WGSL,attributes:['position','opposite','uv','color'],
      uniforms:['worldViewProjection'],needAlphaBlending:true
    });
    material.setFloat('width',options.linewidth).setVector2('viewport',source.resolution)
      .setFloat('dash',options.dashed ? options.dashSize : 1).setFloat('gap',options.dashed ? options.gapSize : 0);
    return {material,update(){}};
  };
  return new Mesh(geometry,source);
}
