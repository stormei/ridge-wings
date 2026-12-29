import {ShaderMaterial} from '@babylonjs/core/Materials/shaderMaterial.js';
import {Matrix,Vector2,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {BaseTexture} from '@babylonjs/core/Materials/Textures/baseTexture.js';

// Local insertion points let the historical GLSL water experiments and
// shoreline diagnostic share a single Babylon material and lighting model.
export const directSun='RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
export function labShader(){
 return {uniforms:{},vertexShader:`
  attribute vec3 position;attribute vec2 uv;
  uniform mat4 world,worldViewProjection;
  #define modelMatrix world
  void main(){
   vec3 transformed=position;
   #include <begin_vertex>
   gl_Position=worldViewProjection*vec4(transformed,1.);
  }`,fragmentShader:`
  uniform vec3 cameraPosition,waterColor,solarDirection,solarColour,skyColour;
  uniform mat4 view;
  uniform mat4 viewMatrix;
  struct IncidentLight{vec3 direction;vec3 color;};
  struct PhysicalMaterial{float roughness;};
  struct ReflectedLight{vec3 directDiffuse;vec3 directSpecular;vec3 indirectDiffuse;vec3 indirectSpecular;};
  vec3 inverseTransformDirection(vec3 v,mat4 m){return normalize(v*mat3(m));}
  vec3 getIBLRadiance(vec3 v,vec3 n,float rough){
   vec3 ray=inverseTransformDirection(reflect(-v,n),view);
   return skyColour*(1.-.45*max(ray.y,0.)*(1.-rough));
  }
  void RE_Direct(IncidentLight light,vec3 p,vec3 n,vec3 v,vec3 coat,PhysicalMaterial water,inout ReflectedLight terms){
   vec3 h=normalize(light.direction+v);
   float nl=max(0.,dot(n,light.direction)),nv=max(.001,dot(n,v)),nh=max(0.,dot(n,h));
   float a=water.roughness*water.roughness;
   float d=1.+nh*nh*(a*a-1.);
   float distribution=a*a/(3.14159265*d*d);
   float shadow=.5/max(.00001,nl*mix(nv,1.,a)+nv*mix(nl,1.,a));
   float f=.0204+.9796*pow(1.-clamp(dot(h,v),0.,1.),5.);
   terms.directSpecular+=light.color*(distribution*shadow*f*nl);
   terms.directDiffuse+=light.color*waterColor*nl/3.14159265;
  }
  void main() {
   #include <clipping_planes_fragment>
   vec4 diffuseColor=vec4(waterColor,1.);
   #include <alphamap_fragment>
   float roughnessFactor=.19;
   #include <roughnessmap_fragment>
   #include <metalnessmap_fragment>
   vec3 normal=mat3(view)*vec3(0.,1.,0.);
   #include <normal_fragment_maps>
   vec3 geometryNormal=normal,geometryPosition=(view*vec4(fjordWorld,1.)).xyz;
   vec3 geometryViewDir=normalize(-geometryPosition),geometryClearcoatNormal=normal;
   PhysicalMaterial material=PhysicalMaterial(roughnessFactor);
   ReflectedLight reflectedLight=ReflectedLight(vec3(0.),vec3(0.),skyColour*waterColor,getIBLRadiance(geometryViewDir,normal,roughnessFactor)*.02);
   IncidentLight directLight=IncidentLight(normalize(mat3(view)*solarDirection),solarColour);
   #include <lights_fragment_begin>
   #include <lights_fragment_end>
   vec3 totalDiffuse=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
   vec3 outgoingLight=totalDiffuse+reflectedLight.directSpecular+reflectedLight.indirectSpecular;
   #include <opaque_fragment>
   #include <tonemapping_fragment>
   #include <fog_fragment>
  }`};
}
export class LabSurface extends ShaderMaterial {
 color=Color3.White();
 userData={};
 onBeforeCompile=()=>{};
 customProgramCacheKey=()=>'lab';
 constructor(scene){
  super('Water lab',scene,{vertexSource:'',fragmentSource:''},{
   attributes:['position','uv'],uniforms:['world','worldViewProjection','view','cameraPosition'],
   needAlphaBlending:true
  });
  this.disableDepthWrite=true;
  this.backFaceCulling=false;
 }
 set needsUpdate(value){if(value)this.key=null;}
 prepare(camera){
  const key=this.customProgramCacheKey();
  if(this.key!==key){
   for(const name of Object.keys(this.fields??{}))this.removeTexture(name);
   const shader=labShader();
   this.onBeforeCompile(shader);
   this.fields=shader.uniforms;
   const strip=source=>source.replace(/#include <\w+>/g,'');
   this.shaderPath={vertexSource:strip(shader.vertexShader),fragmentSource:strip(shader.fragmentShader
    .replace('#include <lights_fragment_begin>',directSun)
    .replace('#include <opaque_fragment>','gl_FragColor=vec4(outgoingLight,diffuseColor.a);')
    .replace('#include <tonemapping_fragment>',`
     vec3 rgb=max(gl_FragColor.rgb,vec3(0.));
     gl_FragColor.rgb=mix(12.92*rgb,1.055*pow(rgb,vec3(1./2.4))-.055,step(.0031308,rgb));`))};
   this.setDefine('LAB_REVISION',this.revision=(this.revision??0)+1);
   this.key=key;
  }
  this.setColor3('waterColor',this.color);
  if(camera)this.setMatrix('viewMatrix',camera.getViewMatrix()).setVector3('cameraPosition',camera.globalPosition);
  const lights=this.getScene().lights;
  const sunlight=lights.find(l=>l.direction&&l.getClassName()==='DirectionalLight');
  const sky=lights.find(l=>l.getClassName()==='HemisphericLight');
  this.setColor3('solarColour',sunlight?sunlight.diffuse.scale(sunlight.intensity):Color3.White());
  this.setColor3('skyColour',sky?sky.diffuse.scale(sky.intensity):new Color3(.44,.61,.76));
  this.setVector3('solarDirection',this.fields.rwSunDirection?.value??sunlight?.direction.negate()??Vector3.Up());
  for(const [name,{value}] of Object.entries(this.fields)){
   if(value instanceof BaseTexture)this.setTexture(name,value);
   else if(value instanceof Vector2)this.setVector2(name,value);
   else if(value instanceof Vector3)this.setVector3(name,value);
   else if(value instanceof Vector4)this.setVector4(name,value);
   else if(value instanceof Matrix)this.setMatrix(name,value);
   else if(typeof value==='boolean')this.setInt(name,Number(value));
   else if(typeof value==='number')this.setFloat(name,value);
   else if(Array.isArray(value)&&value[0] instanceof Vector4)this.setArray4(name,value.flatMap(v=>v.asArray()));
  }
 }
}
