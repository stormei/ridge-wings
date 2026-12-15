// Ported from the WebGPU fjord comparison; metres, seconds and optics retained.
// Conservative scene detail over the same environment-lighting foundation used
// with captures disabled. The planar capture never replaces the whole return.
export function reflectionWeights(cosine,roughness,confidence=1){
 const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 const grazing=1-smooth(.18,.8,cosine),resolved=1-smooth(.18,.42,roughness);
 return {terrain:(.08+.47*grazing)*resolved*confidence,cloud:(.04+.16*grazing)*resolved*confidence};
}

export function applyReflectionBlend(shader){
 const start=shader.fragmentShader.indexOf(' vec2 rwSize=');
 const foam=shader.fragmentShader.indexOf(' if(rwWhitecaps>0.)',start);
 const end=foam>=0?foam:shader.fragmentShader.indexOf(' #include <opaque_fragment>',start);
 if(start<0||end<0||!shader.fragmentShader.includes('float rwCaptureConfidence='))throw Error('Reflection blend shader anchors missing');
 shader.fragmentShader=shader.fragmentShader.slice(0,start)+`
 vec2 rwSize=vec2(textureSize(fjordReflection,0));
 float rwPixels=max(length(dFdx(rwUv)*rwSize),length(dFdy(rwUv)*rwSize));
 float rwGrazing=1.-smoothstep(.18,.8,rwCos);
 float rwResolved=1.-smoothstep(.18,.42,roughnessFactor);
 float rwLod=clamp(log2(max(1.,max(rwPixels,roughnessFactor*roughnessFactor*rwSize.x*(.25+.30*rwGrazing)))),0.,5.);
 vec2 rwSafeUv=clamp(rwUv,vec2(.001),vec2(.999));
 vec3 rwScene=textureLod(fjordReflection,rwSafeUv,rwLod).rgb*we_reflection;
 vec4 rwTerrain=textureLod(fjordTerrainReflection,rwSafeUv,rwLod);
 float rwCoverage=clamp(rwTerrain.a,0.,1.);
 vec2 rwEdge=min(rwUv,1.-rwUv);
 float rwValid=step(.00001,fjordProjected.w)*smoothstep(.005,.06,min(rwEdge.x,rwEdge.y));
 float rwConfidence=rwValid*clamp(rwCaptureConfidence,0.,1.)*fjordSeparatedReflection;
 vec3 rwBase=max(reflectedLight.indirectSpecular,vec3(0.));
 // Premultiplied coverage avoids amplifying noisy near-empty terrain pixels.
 // Each delta is bounded relative to the existing filtered sky return, so
 // bright clouds cannot repaint the dark-blue water with white image stamps.
 vec3 rwTerrainDelta=rwTerrain.rgb*we_reflection*rwF-rwBase*rwCoverage;
 vec3 rwCloudDelta=max(vec3(0.),rwScene-rwTerrain.rgb*we_reflection)*rwF-rwBase*(1.-rwCoverage);
 rwTerrainDelta=clamp(rwTerrainDelta,-rwBase*rwCoverage,.8*rwBase*rwCoverage);
 rwCloudDelta=clamp(rwCloudDelta,-.25*rwBase*(1.-rwCoverage),.25*rwBase*(1.-rwCoverage));
 float rwTerrainWeight=(.08+.47*rwGrazing)*rwResolved*rwConfidence;
 float rwCloudWeight=(.04+.16*rwGrazing)*rwResolved*rwConfidence;
 vec3 rwReturn=rwBase+rwTerrainDelta*rwTerrainWeight+rwCloudDelta*rwCloudWeight;
 // Identical body, solar lighting and aerial coherence to the off path.
 float rwAerial=smoothstep(.12,.75,rwCos);
 float rwCoherence=1.-.48*rwAerial*smoothstep(.12,.36,roughnessFactor);
 outgoingLight=we_body*rwBody*(1.-rwF)+reflectedLight.directSpecular+rwReturn*rwCoherence;
 `+shader.fragmentShader.slice(end);
}
