import * as THREE from 'three';

// A small stackless BVH of the actual rigid cockpit, expressed relative to the
// capture origin. Unlike depth-cube marching this also finds surfaces hidden
// from the probe and never interpolates a hit across a depth discontinuity.
export function buildCockpitReflectionGeometry(meshes, aircraft, origin) {
  aircraft.updateMatrixWorld(true);
  const inverse = aircraft.matrixWorld.clone().invert();
  const triangles = [], captureMeshes = [], sources=[];
  const triangleCount = meshes.reduce((count,mesh)=>count+(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3,0);
  const grid = Math.max(1,Math.ceil(Math.sqrt(triangleCount))), cell = 16, atlasSize = grid * cell;
  for (const mesh of meshes) {
    const geometry = mesh.geometry, positions = geometry.attributes.position;
    const transform = inverse.clone().multiply(mesh.matrixWorld);
    const source={mesh,transform:transform.clone(),triangles:[],capture:null};sources.push(source);
    const index = geometry.index;
    const captureAttributes = Object.fromEntries(Object.entries(geometry.attributes).map(([name])=>[name,[]])), captureUv=[];
    for (let i = 0; i < (index?.count ?? positions.count); i += 3) {
      const vertices = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(positions, index ? index.getX(i + j) : i + j).applyMatrix4(transform).sub(origin));
      const bounds = new THREE.Box3().setFromPoints(vertices);
      const atlasIndex=triangles.length;
      const triangle={ vertices, bounds, atlasIndex, indices:[0,1,2].map(j=>index?index.getX(i+j):i+j), center: bounds.getCenter(new THREE.Vector3()) };
      triangles.push(triangle);source.triangles.push(triangle);
      // Extrapolate each triangle slightly so bilinear filtering never samples
      // an empty texel along its edge. Original UVs/materials remain intact.
      for(const [u,v] of [[-.2,-.2],[1.4,-.2],[-.2,1.4]]){
        for(const [name,attribute] of Object.entries(geometry.attributes))for(let c=0;c<attribute.itemSize;c++){
          const value=j=>attribute.array[(index?index.getX(i+j):i+j)*attribute.itemSize+c];
          captureAttributes[name].push(value(0)*(1-u-v)+value(1)*u+value(2)*v);
        }
        captureUv.push(((atlasIndex%grid)*cell+(u+.2)*10)/atlasSize,(Math.floor(atlasIndex/grid)*cell+(v+.2)*10)/atlasSize);
      }
    }
    const captureGeometry=new THREE.BufferGeometry();
    for(const [name,values] of Object.entries(captureAttributes))captureGeometry.setAttribute(name,new THREE.Float32BufferAttribute(values,geometry.attributes[name].itemSize));
    captureGeometry.setAttribute('radianceUv',new THREE.Float32BufferAttribute(captureUv,2));
    const originals=Array.isArray(mesh.material)?mesh.material:[mesh.material];
    if(originals.length!==1)throw new Error('Cockpit radiance capture requires one material per mesh');
    const original=originals[0], material=original.clone();material.side=THREE.DoubleSide;material.depthTest=false;material.depthWrite=false;
    material.onBeforeCompile=shader=>{original.onBeforeCompile.call(material,shader);shader.vertexShader='attribute vec2 radianceUv;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\ngl_Position=vec4(radianceUv*2.0-1.0,0.0,1.0);');};
    material.customProgramCacheKey=()=>original.customProgramCacheKey()+'-surface-radiance-v1';
    const capture=new THREE.Mesh(captureGeometry,material);capture.name='COCKPIT_RADIANCE_CAPTURE';capture.frustumCulled=false;capture.layers.set(3);capture.position.copy(mesh.position);capture.quaternion.copy(mesh.quaternion);capture.scale.copy(mesh.scale);capture.receiveShadow=true;mesh.parent.add(capture);captureMeshes.push(capture);
    source.capture=capture;
  }
  const nodes = [], ordered = [];
  function build(items) {
    const node = { bounds: new THREE.Box3(), start: -1, count: 0, escape: 0, children:[] };
    nodes.push(node);
    for (const item of items) node.bounds.union(item.bounds);
    if (items.length <= 6) {
      node.start = ordered.length; node.count = items.length; ordered.push(...items);
    } else {
      const size = node.bounds.getSize(new THREE.Vector3());
      const axis = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z';
      items.sort((a,b) => a.center[axis] - b.center[axis]);
      const middle = Math.floor(items.length / 2);
      node.children.push(nodes.length);build(items.slice(0,middle));node.children.push(nodes.length);build(items.slice(middle));
    }
    node.escape = nodes.length;
  }
  if (triangles.length) build(triangles);
  function texture(values) {
    const width = 1024, height = Math.max(1,Math.ceil(values.length / (width * 4)));
    const data = new Float32Array(width * height * 4); data.set(values);
    const result = new THREE.DataTexture(data,width,height,THREE.RGBAFormat,THREE.FloatType);
    result.needsUpdate = true; return result;
  }
  const nodeData = nodes.flatMap(n => [...n.bounds.min.toArray(),n.start,...n.bounds.max.toArray(),n.escape,n.count,0,0,0]);
  const triangleData = ordered.flatMap(t => t.vertices.flatMap(v => [...v.toArray(),t.atlasIndex]));
  const nodeTexture=texture(nodeData),triangleTexture=texture(triangleData);
  return { nodes:nodeTexture, triangles:triangleTexture, count:nodes.length, triangleCount:triangles.length, grid, atlasSize, captureMeshes,
    update(){
      aircraft.updateMatrixWorld(true);inverse.copy(aircraft.matrixWorld).invert();let changed=false;
      for(const source of sources){
        const {mesh,capture}=source;capture.position.copy(mesh.position);capture.quaternion.copy(mesh.quaternion);capture.scale.copy(mesh.scale);capture.updateMatrixWorld(true);
        const matrix=inverse.clone().multiply(mesh.matrixWorld);
        if(matrix.elements.every((value,i)=>Math.abs(value-source.transform.elements[i])<1e-7))continue;
        source.transform.copy(matrix);changed=true;
        for(const triangle of source.triangles){for(let i=0;i<3;i++)triangle.vertices[i].fromBufferAttribute(mesh.geometry.attributes.position,triangle.indices[i]).applyMatrix4(matrix).sub(origin);triangle.bounds.setFromPoints(triangle.vertices);}
      }
      if(!changed)return;
      for(let i=nodes.length-1;i>=0;i--){const node=nodes[i];node.bounds.makeEmpty();if(node.start>=0){for(let j=0;j<node.count;j++)node.bounds.union(ordered[node.start+j].bounds);}else for(const child of node.children)node.bounds.union(nodes[child].bounds);
        node.bounds.min.toArray(nodeTexture.image.data,i*12);node.bounds.max.toArray(nodeTexture.image.data,i*12+4);
      }
      ordered.forEach((triangle,i)=>triangle.vertices.forEach((vertex,j)=>vertex.toArray(triangleTexture.image.data,i*12+j*4)));
      nodeTexture.needsUpdate=true;triangleTexture.needsUpdate=true;
    },
    dispose(){this.nodes.dispose();this.triangles.dispose();for(const mesh of captureMeshes){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();}} };
}

export const cockpitIntersectionShader = `
uniform sampler2D uCockpitNodes;
uniform sampler2D uCockpitTriangles;
uniform int uCockpitNodeCount;
uniform float uRadianceGrid;
vec4 dataAt(sampler2D data,int index){return texelFetch(data,ivec2(index%1024,index/1024),0);}
bool cockpitBoxHit(vec3 origin,vec3 invRay,vec3 lo,vec3 hi,float nearest){
  vec3 a=(lo-origin)*invRay,b=(hi-origin)*invRay;
  vec3 near3=min(a,b),far3=max(a,b);
  return max(max(near3.x,near3.y),max(near3.z,0.0))<=min(min(far3.x,far3.y),min(far3.z,nearest));
}
vec3 intersectCockpit(vec3 origin,vec3 ray,out float coverage,out vec2 radianceUv){
  vec3 invRay=1.0/(sign(ray+vec3(1e-10))*max(abs(ray),vec3(1e-7)));
  float nearest=20.0; int node=0; coverage=0.0;radianceUv=vec2(0.0);
  for(int visit=0;visit<1024;visit++){
    if(node>=uCockpitNodeCount)break;
    vec4 lo=dataAt(uCockpitNodes,node*3),hi=dataAt(uCockpitNodes,node*3+1);
    if(!cockpitBoxHit(origin,invRay,lo.xyz,hi.xyz,nearest)){node=int(hi.w);continue;}
    if(lo.w>=0.0){
      int first=int(lo.w),count=int(dataAt(uCockpitNodes,node*3+2).x);
      for(int j=0;j<6;j++){
        if(j>=count)break;
        int offset=(first+j)*3;
        vec4 aData=dataAt(uCockpitTriangles,offset);vec3 a=aData.xyz;
        vec3 e1=dataAt(uCockpitTriangles,offset+1).xyz-a,e2=dataAt(uCockpitTriangles,offset+2).xyz-a;
        vec3 p=cross(ray,e2);float determinant=dot(e1,p);
        if(abs(determinant)<1e-9)continue;
        vec3 t=origin-a;float u=dot(t,p)/determinant;if(u<0.0||u>1.0)continue;
        vec3 q=cross(t,e1);float v=dot(ray,q)/determinant;if(v<0.0||u+v>1.0)continue;
        float distance=dot(e2,q)/determinant;
        if(distance>.002&&distance<nearest){nearest=distance;coverage=1.0;radianceUv=(vec2(mod(aData.w,uRadianceGrid),floor(aData.w/uRadianceGrid))+(vec2(u,v)*10.0+2.0)/16.0)/uRadianceGrid;}
      }
    }
    node++;
  }
  return normalize(origin+ray*nearest);
}
`;

export const canopyVertexShader = `
varying vec2 vUv;
varying vec3 vWorldPosition;
varying vec3 vNormal;
void main(){vUv=uv;vec4 world=modelMatrix*vec4(position,1.0);vWorldPosition=world.xyz;vNormal=normalize(transpose(mat3(viewMatrix))*normalMatrix*normal);gl_Position=projectionMatrix*viewMatrix*world;}
`;

export const canopyFragmentShader = cockpitIntersectionShader + `
uniform sampler2D uRadiance,uRadianceHistory,uSceneColor,uSceneDepth,uRoughnessMap,uPerimeterMap,uThicknessMap,uReflectionBuffer;
uniform samplerCube uExteriorReflection;
uniform mat3 uWorldToAircraft;
uniform vec3 uProbeWorldPosition,uSunDirection;
uniform vec2 uViewport;
uniform float uCaptureBlend,uDiagnostic,uIor,uThickness,uReflectionPass;
varying vec2 vUv;
varying vec3 vWorldPosition,vNormal;
vec3 reflectedRadiance(vec3 origin,vec3 direction,out float coverage){
  vec2 atlasUv;
  intersectCockpit(origin,normalize(uWorldToAircraft*direction),coverage,atlasUv);
  vec3 cockpit=mix(texture2D(uRadianceHistory,atlasUv).rgb,texture2D(uRadiance,atlasUv).rgb,uCaptureBlend);
  return mix(max(textureCube(uExteriorReflection,direction).rgb,vec3(0.0)),cockpit,coverage);
}
void main(){
  vec2 screenUv=gl_FragCoord.xy/uViewport;
  if(uReflectionPass<.5&&gl_FragCoord.z>texture2D(uSceneDepth,screenUv).r+0.000001)discard;
  vec3 transmitted=texture2D(uSceneColor,screenUv).rgb;
  if(uDiagnostic>3.5){discard;}
  vec3 V=normalize(cameraPosition-vWorldPosition),N=normalize(vNormal);if(dot(N,V)<0.0)N=-N;
  float wear=texture2D(uRoughnessMap,vUv).r;
  // Tiny, surface-anchored variations affect the highlight normal only.
  vec2 d=vec2(1.0/1024.0,0.0);
  vec2 slope=vec2(texture2D(uRoughnessMap,vUv+d).r-texture2D(uRoughnessMap,vUv-d).r,texture2D(uRoughnessMap,vUv+d.yx).r-texture2D(uRoughnessMap,vUv-d.yx).r);
  vec3 T=normalize(cross(N,abs(N.y)<.95?vec3(0,1,0):vec3(1,0,0))),B=cross(N,T);
  N=normalize(N+(T*slope.x+B*slope.y)*.0015);
  vec3 R=reflect(-V,N);float NoV=clamp(dot(N,V),.0001,1.0);
  // Exact unpolarized Fresnel for air -> PMMA, including the second interface.
  float cosT=sqrt(1.0-(1.0-NoV*NoV)/(uIor*uIor));
  float rs=(NoV-uIor*cosT)/(NoV+uIor*cosT),rp=(uIor*NoV-cosT)/(uIor*NoV+cosT);
  float F=.5*(rs*rs+rp*rp);F=2.0*F/(1.0+F);
  float perimeter=texture2D(uPerimeterMap,vUv).r;
  if(uReflectionPass>.5){
    vec3 origin=uWorldToAircraft*(vWorldPosition-uProbeWorldPosition);
    float coverage;vec3 reflected=reflectedRadiance(origin,R,coverage);
    float sun=max(dot(R,normalize(uSunDirection)),0.0);
    reflected+=vec3(1.0,.92,.78)*pow(sun,mix(1800.0,350.0,wear))*(1.0-coverage)*8.0;
    if(uDiagnostic>1.5)reflected=vec3(coverage);
    gl_FragColor=vec4(reflected,F);return;
  }
  // A stable spatial filter softens optical detail, including object edges.
  // It does not reuse a previous head pose, so it cannot trail when looking.
  vec2 texel=1.0/vec2(textureSize(uReflectionBuffer,0));
  // Approximate a rough reflection cone using the local angular derivative.
  // This follows canopy curvature without tracing five BVHs per pixel.
  float spread=mix(.003,.012,clamp(wear,0.0,1.0));
  vec2 angularPixel=max(vec2(length(dFdx(R)),length(dFdy(R))),vec2(.0001));
  vec2 filterStep=uDiagnostic>.5?texel*.5:clamp(vec2(spread)/angularPixel/uViewport,texel*.5,texel*3.0);
  vec3 reflected=vec3(0.0);float weightSum=0.0;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
    float weight=exp(-float(x*x+y*y)*.5);
    reflected+=texture2D(uReflectionBuffer,screenUv+vec2(float(x),float(y))*filterStep).rgb*weight;weightSum+=weight;
  }
  reflected/=weightSum;
  if(uDiagnostic>.5){gl_FragColor=vec4(reflected,1.0);return;}
  float thickness=mix(uThickness,texture2D(uThicknessMap,vUv).r*.005,.85);
  float sinI=sqrt(max(0.0,1.0-NoV*NoV));
  float displacement=thickness*sinI*(1.0-NoV/(uIor*cosT));
  vec3 viewN=mat3(viewMatrix)*N;
  vec2 offset=viewN.xy*displacement/max(length(cameraPosition-vWorldPosition),.2);
  transmitted=texture2D(uSceneColor,clamp(screenUv+offset,vec2(.001),vec2(.999))).rgb;
  transmitted*=exp(-vec3(.8,.45,.25)*thickness/cosT);
  reflected+=vec3(.18,.21,.22)*perimeter*perimeter*pow(1.0-NoV,2.0);
  gl_FragColor=vec4(transmitted*(1.0-F)+reflected*F,1.0);
}
`;
