import * as T from 'three';
// One deterministic, static packed tile shared by lining and hardware. These
// are interpreted coating recipes, not measured Arcus material properties.
// R height, G linear roughness, B pigment variation, A fibre/cavity mask.
export function createArcusInteriorTile(){
 const size=256,n=112,data=new Uint8Array(size*size*4),tau=Math.PI*2;
 const random=(x,y,seed)=>{const v=Math.sin(x*127.1+y*311.7+seed*19.17)*43758.5453;return v-Math.floor(v);};
 const clamp=v=>Math.max(0,Math.min(255,Math.round(v*255)));
 for(let role=0;role<4;role++)for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const ix=(x-8+n)%n,iy=(y-8+n)%n,u=ix/n,v=iy/n;
  const fine=random(ix,iy,role),macro=Math.sin(tau*(u+v)+role)*.45+Math.cos(tau*(3*u-v)-role)*.25;
  const warp=Math.cos(tau*(u*28+.08*Math.sin(tau*v))),weft=Math.cos(tau*(v*28+.08*Math.sin(tau*u)));
  let height,rough,pigment,cavity;
  if(role===0){const weave=warp*weft;height=.5+weave*.16+(fine-.5)*.08;rough=.84+weave*.055; pigment=.5+macro*.10+weave*.055;cavity=.5+weave*.22;}
  else if(role===1){height=.5+(fine-.5)*.35+macro*.055;rough=.79+(fine-.5)*.09+macro*.025;pigment=.5+macro*.12+(fine-.5)*.025;cavity=.5+(fine-.5)*.15;}
  else if(role===2){const brushed=Math.sin(tau*u*43+.18*Math.sin(tau*v*2));height=.5+brushed*.15+(fine-.5)*.035;rough=.29+brushed*.055+macro*.025;pigment=.5+macro*.035;cavity=.5;}
  else{height=.5+(fine-.5)*.25+warp*.025;rough=.57+(fine-.5)*.06+macro*.025;pigment=.5+macro*.05;cavity=.5+(fine-.5)*.12;}
  const k=(((role>>1)*128+y)*size+(role%2)*128+x)*4;data.set([clamp(height),clamp(rough),clamp(pigment),clamp(cavity)],k);
 }
 const texture=new T.DataTexture(data,size,size,T.RGBAFormat);texture.name='Arcus lining and hardware packed finish';texture.colorSpace=T.NoColorSpace;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.needsUpdate=true;return texture;
}
export const arcusInteriorTileGLSL=`
 vec4 arcusInteriorSample(sampler2D tile,vec2 uv,float role){
  vec2 cell=vec2(mod(role,2.),floor(role/2.));
  return textureGrad(tile,(cell*128.+8.+fract(uv)*112.)/256.,dFdx(uv)*112./256.,dFdy(uv)*112./256.);
 }
`;
