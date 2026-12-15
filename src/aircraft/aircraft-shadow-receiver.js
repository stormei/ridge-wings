import {Matrix4} from 'three';

// A cockpit shadow texel is about a millimetre wide. At Molde's location
// relative to the showcase origin, a float world position rounds to several
// millimetres. Compose eye-to-shadow on the CPU before uploading the matrix.
export function createAircraftShadowReceivers(camera){
 const installed=new WeakSet();
 const eyeToShadow={value:new Matrix4()},active={value:false};
 return function bind(root,source){
  const lights=(Array.isArray(source)?source:[source]).filter(Boolean);if(!lights.length)return;
  const matrices=lights.map((_,i)=>i?{value:new Matrix4()}:eyeToShadow);
  root.traverse(mesh=>{
   if(!mesh.isMesh||!mesh.receiveShadow)return;
   for(const material of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
    if(!material?.isMeshStandardMaterial&&!material?.isMeshPhongMaterial)continue;
    if(installed.has(material))continue;
    installed.add(material);
    const compile=material.onBeforeCompile,render=material.onBeforeRender;
    const key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-eye-shadow-v2-'+lights.length;
    material.onBeforeCompile=function(shader,renderer){
     compile.call(this,shader,renderer);
     shader.uniforms.aircraftEyeToShadow=eyeToShadow;
     shader.uniforms.aircraftShadowActive=active;
     for(let i=1;i<matrices.length;i++)shader.uniforms['aircraftEyeToShadow'+i]=matrices[i];
     const declarations=matrices.map((_,i)=>'uniform mat4 aircraftEyeToShadow'+(i||'')+';').join('');
     const coordinates=matrices.map((_,i)=>`
      #if NUM_DIR_LIGHT_SHADOWS > ${i}
      {
      vec3 bias=mat3(viewMatrix)*shadowWorldNormal*directionalLightShadows[${i}].shadowNormalBias;
      vDirectionalShadowCoord[${i}]=aircraftEyeToShadow${i||''}*(mvPosition+vec4(bias,0.));
     }
      #endif`).join('\n');
     shader.vertexShader=declarations+'uniform bool aircraftShadowActive;\n'+shader.vertexShader.replace('#include <shadowmap_vertex>',`
      #include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP)
       if(aircraftShadowActive){
${coordinates}
       }
      #endif`);
    };
    material.onBeforeRender=function(renderer,scene,view,...args){
     render.call(this,renderer,scene,view,...args);
     active.value=view===camera&&view.layers.mask===2;
     if(active.value)for(let i=0;i<lights.length;i++)matrices[i].value.multiplyMatrices(lights[i].shadow.matrix,view.matrixWorld);
    };
    material.needsUpdate=true;
   }
  });
 };
}
