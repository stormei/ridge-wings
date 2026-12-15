/** Opt-in geometry inspection. Never changes stored water settings or captures. */
export function installReflectionDiagnostic(material) {
 const mode={value:1};
 const compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey.bind(material);
 material.customProgramCacheKey=()=>`${key()}-reflection-diagnostic`;
 material.onBeforeCompile=(shader,renderer)=>{
  compile(shader,renderer);
  shader.uniforms.waterReflectionDiagnostic=mode;
  shader.fragmentShader='uniform float waterReflectionDiagnostic;\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
   if(waterReflectionDiagnostic>.5){
    vec2 diagnosticUv=fjordProjected.xy/max(fjordProjected.w,.00001);
    bool valid=fjordProjected.w>0.&&all(greaterThanEqual(diagnosticUv,vec2(0.)))&&all(lessThanEqual(diagnosticUv,vec2(1.)));
    vec3 diagnosticColour=vec3(1.,0.,1.);
    if(valid){
     float terrain=1.-step(.999999,texture2D(fjordDepth,diagnosticUv).r);
     diagnosticColour=textureLod(fjordReflection,diagnosticUv,0.).rgb;
     if(waterReflectionDiagnostic>1.5&&waterReflectionDiagnostic<2.5)
      diagnosticColour=mix(vec3(.015),diagnosticColour,terrain);
     if(waterReflectionDiagnostic>2.5){
      vec4 clouds=texture2D(fjordClouds,diagnosticUv);
      diagnosticColour=fjordCloudReady>.5?clouds.rgb:vec3(0.);
     }
    }
    gl_FragColor=vec4(diagnosticColour,1.);
   }
   #include <tonemapping_fragment>`);
  // The captured scene is already fogged; don't fog the diagnostic twice.
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>','if(waterReflectionDiagnostic<.5){\n#include <fog_fragment>\n}');
 };
 material.needsUpdate=true;
 return {setMode(value){mode.value=Math.max(0,Math.min(3,Number(value)||0));}};
}

export function reflectionDiagnosticPanel(diagnostic){
 const panel=document.createElement('div');
 panel.style.cssText='position:fixed;left:16px;top:95px;z-index:10000;padding:12px;background:#10232eed;color:white;font:12px system-ui;max-width:310px;border:1px solid #96b0bd;border-radius:8px';
 const label=document.createElement('label');label.textContent='Water reflection diagnostic ';
 const select=document.createElement('select');select.setAttribute('aria-label','Water reflection diagnostic');
 for(const [value,text] of [[0,'Approved water (comparison)'],[1,'Flat mirror — existing composite'],[2,'Terrain alignment — sky masked'],[3,'Cloud alignment — raw radiance']]){
  const option=document.createElement('option');option.value=String(value);option.textContent=text;select.append(option);
 }
 select.value='1';select.onchange=()=>diagnostic.setMode(select.value);
 label.append(select);panel.append(label);
 const note=document.createElement('p');note.textContent='Diagnostic only: no wave distortion, Fresnel, blur or body colour. Magenta = outside capture. Raw clouds include clouds hidden by terrain. Remove waterreflection=1 from URL to close.';panel.append(note);
 document.body.append(panel);
 return ()=>panel.remove();
}
