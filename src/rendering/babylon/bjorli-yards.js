import {pageSize,pitch,atlasSize} from '../../scenery/bjorli/yard-map.js';

// The directory and pages use the same linear texture. Never interpolate
// directory entries or use neighbouring atlas pages as distant mip levels.
export const yardsWGSL=`
 if(dist<2200.&&footprint<6.&&all(abs(ground)<vec2f(5000.))&&textureDimensions(field_mask).x==${atlasSize}u){
  let page=floor(ground/${pageSize}.);
  let addr=round(textureLoad(field_mask,vec2i(page+40.),0).rg*255.);
  if(any(addr>vec2f(0.))){
   let centre=ground-page*${pageSize}.+addr*${pitch}.+1.;
   let mask=textureSampleLevel(field_mask,field_maskSampler,centre/vec2f(textureDimensions(field_mask)),0.);
   let weight=(1.-smoothstep(1050.,2200.,dist))*(1.-smoothstep(1.5,6.,footprint))*
    (1.-smoothstep(4965.,5000.,max(abs(ground.x),abs(ground.y))));
   if(max(mask.r,max(mask.g,mask.b))>.002){
    let soilTone=groundNoise(ground*.19);
    let wear=groundNoise(ground*.78+vec2f(27.4,19.2));
    let chips=textureSampleGrad(field_gravel,field_gravelSampler,uv*.72,dx*.72,dy*.72).rgb;
    let grassScan=textureSampleGrad(field_grass,field_grassSampler,uv*.6,dx*.6,dy*.6).rgb;
    let luma=vec3f(.2126,.7152,.0722);
    let sod=clamp(dot(grassScan,luma)*4.5,.38,1.65);
    let grit=clamp(dot(chips,luma)*3.4,.32,1.75);
    let shade=1.-.72*mask.b-.22*mask.a;
    let fine=1.-smoothstep(.06,.42,footprint);
    let sand=groundNoise(ground*4.45);
    let grain=groundHash(floor(ground*14.))-.5;
    let soil=groundNoise(ground*.073+wear*.35);
    let flecks=clamp(.56*(sand-.5)+.47*(wear-.5)+.38*grain,-.43,.43);
    let tuft=clamp(sod*.56+soil*.37+flecks*.33,0.,1.);
    let mow=.91+.091*sin(ground.x*1.49+ground.y*.64+soilTone*1.6);
    let grassTone=mix(vec3f(.056,.107,.029),vec3f(.194,.19,.064),.43*soilTone+.37*soil+.2*wear);
    let yard=grassTone*(.22+.78*sod)*mow*(.84+.3*tuft);
    let vergeTone=mix(vec3f(.064,.073,.022),vec3f(.19,.158,.072),tuft);
    let bed=mix(vec3f(.106,.096,.08),vec3f(.231,.201,.156),.48*soil+.52*wear);
    let stone=bed*(.23+.77*grit);
    // Dry soil, short turf and scattered aggregate share a broken edge.
    // Vary only the transition so gravel doesn't pepper the whole lawn.
    let breakUp=(wear-.5)*.41+(grit-.94)*.18+fine*flecks*.49;
    let road=smoothstep(.16,.96,mask.r+breakUp*4.*mask.r*(1.-mask.r));
    let lawn=smoothstep(.05,.79,mask.g+.22*(soilTone-.5)+.23*flecks*fine);
    let seam=4.*road*(1.-road);
    let sodMix=mix(yard,vergeTone,.61*seam);
    let baseYard=mix(surfaceAlbedo,sodMix,lawn*.95);
    let blend=mix(baseYard,stone,road*.96);
    let rough=fine*(.74*grain+.49*(sand-.5))+.24*(wear-.5);
    let breakup=rough*max(road,.43*lawn)*(1.-.72*mask.b);
    surfaceAlbedo=mix(surfaceAlbedo,blend*(shade+breakup),weight);
   }
  }
 }`;
