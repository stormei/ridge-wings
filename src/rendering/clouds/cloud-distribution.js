// De-align the native weather cells without replacing their density field.
// Use unwrapped, advected weather coordinates: no camera dependence, tile
// discontinuities, extra texture reads, or frame-to-frame random changes.
export function varyCloudDistribution(shader){
 const anchor='uv * localWeatherRepeat + localWeatherOffset,';
 const signature='WeatherSample sampleWeather(';
 if(shader.split(anchor).length!==2||!shader.includes(signature))throw Error('Cloud distribution shader anchors changed');
 return shader.replace(signature,`
vec2 distributedWeatherUv(const vec2 p) {
  // Broad, non-axis-aligned displacement with different periods. Its small
  // gradient bends cell spacing gently instead of folding clouds into stripes.
  vec2 displacement=vec2(
    sin(dot(p,vec2(8.3,5.7))+1.3)+0.5*sin(dot(p,vec2(-13.1,9.2))+4.1),
    sin(dot(p,vec2(-6.4,10.7))+2.8)+0.5*sin(dot(p,vec2(11.8,7.3))+0.6)
  );
  return p+0.035*displacement;
}
WeatherSample sampleWeather(`)
 .replace(anchor,'distributedWeatherUv(uv * localWeatherRepeat + localWeatherOffset),');
}

// Regional organisation, not additional billow detail. Coordinates follow the
// existing advected weather map, never the camera. Both low populations share
// this envelope so one cannot fill every gap left by the other.
export function varyCloudClusters(shader,{showcase=false}={}){
 const signature='WeatherSample sampleWeather(';
 const anchor='vec4 heightScale = shapeAlteringFunction(weather.heightFraction, shapeAlteringBiases);';
 if(!shader.includes(signature)||!shader.includes(anchor))throw Error('Cloud cluster shader anchors changed');
 return shader.replace('precision highp float;','precision highp float;\nuniform float cloudClusterStrength;')
 .replace(signature,`
float cloudRegionHash(vec2 p) {
  vec3 q=fract(vec3(p.xyx)*0.1031);
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float cloudRegion(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.0-2.0*f);
  return mix(mix(cloudRegionHash(i),cloudRegionHash(i+vec2(1,0)),f.x),
    mix(cloudRegionHash(i+vec2(0,1)),cloudRegionHash(i+vec2(1,1)),f.x),f.y);
}
WeatherSample sampleWeather(`)
 .replace(anchor,`
// Regions span several native cells; no new texture fetches or ray steps.
vec2 regionUv=(uv*localWeatherRepeat+localWeatherOffset)*3.0+vec2(17.3,41.7);
float region=cloudRegion(regionUv);
${showcase?`// Vary low cumulus depth over kilometre-scale patches, retaining its shared base.
float crown=cloudRegion(passPosition*0.00044+vec2(4.7,13.1));
weather.heightFraction.r=clamp(weather.heightFraction.r/mix(0.62,1.0,crown),0.0,1.0);`:''}
float clusterEnvelope=mix(0.55,1.15,smoothstep(0.15,0.85,region));
localWeather.rg=clamp(localWeather.rg*mix(1.0,clusterEnvelope,cloudClusterStrength),0.0,1.0);
${anchor}`);
}
