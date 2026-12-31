// Diffuse sky direction from the same Takram / Bruneton scattering volume as
// atmosphere-wgsl.js. See public/assets/takram-notices.txt. The solar disc
// belongs to the existing directional light, never to this hemisphere.
import {Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {FromHalfFloat} from '@babylonjs/core/Misc/halfFloat.js';
import {Clamp as clamp,SmoothStep} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {atmosphere} from './atmosphere-probe.js';

const bottom=atmosphere.bottomRadius/1000,top=atmosphere.topRadius/1000;
const H=Math.sqrt((top-bottom)*(top+bottom));
const opticalDistance=y=>(Math.hypot(bottom*y,H)-bottom*y-(top-bottom))/(H-(top-bottom));
const limit=opticalDistance(atmosphere.muSMin);
const g=atmosphere.miePhaseFunctionG;
const beta=atmosphere.rayleighScattering;
const rgb=atmosphere.skyRadianceToRelativeLuminance;

// Accumulate one trilinear sample in texel coordinates. X is packed as
// eight independent 32-wide sun elevation tables. Only the sky half of
// the 128-row volume is needed. No GPU readback or volume copy.
function addSample(data,x,y,z,weight,out){
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
 for(let c=0;c<2;c++)for(let b=0;b<2;b++)for(let a=0;a<2;a++){
  const w=weight*(a?x-i:1-(x-i))*(b?y-j:1-(y-j))*(c?z-k:1-(z-k));
  if(!w)continue;
  const offset=4*(i+a+256*(j+b+128*(k+c)));
  for(let n=0;n<4;n++)out[n]+=w*FromHalfFloat(data[offset+n]);
 }
}

// The clear sky is azimuthally symmetric about the plane through the
// zenith and sun. Integrate one half, omitting the mirrored component.
function skyMoment(data,h,sunY){
 const r=bottom+h,rho=Math.sqrt(h*(2*bottom+h)),z=31*rho/H;
 const a=opticalDistance(sunY),x=31*clamp((1-a/limit)/(1+a),0,1);
 const horizontal=Math.sqrt(Math.max(0,1-sunY*sunY));
 const s=new Float64Array(4);
 let up=0,side=0,red=0,green=0,blue=0;
 let vertical=0,alongSun=0,weight=0,meanY=0,meanYY=0,meanXX=0;
 for(let row=0;row<6;row++){
  const y=(row+.5)/6,ray=r*y;
  const d=Math.sqrt(ray*ray+H*H-rho*rho)-ray;
  const v=64+63*clamp((d-top+r)/(rho+H-top+r),0,1);
  for(let col=0;col<10;col++){
   const tangent=Math.cos(Math.PI*(col+.5)/10)*Math.sqrt(1-y*y);
   const nu=clamp(horizontal*tangent+sunY*y,-1,1);
   const slice=3.5*(nu+1),i=Math.floor(slice),f=slice-i;
   s.fill(0);
   addSample(data,32*i+x,v,z,1-f,s);
   if(f)addSample(data,32*(i+1)+x,v,z,f,s);
   const rayleigh=.0596831*(1+nu*nu);
   const mie=rayleigh*2*(1-g*g)/((2+g*g)*(1+g*g-2*g*nu)**1.5)*s[3]/Math.max(.00001,s[0]);
   const cr=s[0]*(rayleigh+mie)*rgb.x;
   const cg=s[1]*(rayleigh+mie*beta.x/beta.y)*rgb.y;
   const cb=s[2]*(rayleigh+mie*beta.x/beta.z)*rgb.z;
   red+=cr*y;green+=cg*y;blue+=cb*y;
   const luma=.2126*cr+.7152*cg+.0722*cb;
   up+=luma*y;side+=luma*tangent;
   // First-order fit to sky radiance for rough reflections. Weight the
   // same 60 samples by projected solid angle on a horizontal receiver.
   vertical+=luma*y*y;alongSun+=luma*y*tangent;
   weight+=y;meanY+=y*y;meanYY+=y*y*y;meanXX+=y*tangent*tangent;
  }
 }
 if(!(up>1e-8))return {slope:0,r:1,g:1,b:1,vertical:0,alongSun:0};
 const mean=meanY/weight;
 return {slope:clamp(side/up,0,.75),r:red/up,g:green/up,b:blue/up,
  vertical:clamp((vertical/up-mean)/(meanYY/weight-mean*mean),-1.2,1.2),
  alongSun:clamp(alongSun/up*weight/meanXX,0,1.2)};
}

export function createDirectionalSky(scattering){
 const data=new Uint16Array(scattering);
 const direction=new Vector4(0,1,0,0),tint=new Vector3(1,1,1),reflection=new Vector4();
 let lastHeight=-Infinity,lastY=-Infinity,moment;
 function update(sun,heightM,direct){
  const height=clamp(heightM,0,59000),y=clamp(sun.y,-1,1);
  // Reuse the clear sky integral during small movements. Cloud masking
  // and rotation into world space still follow every weather update.
  if(Math.abs(height-lastHeight)>=25||Math.abs(y-lastY)>=.0005){
   moment=skyMoment(data,height*.001,y);
   lastHeight=height;lastY=y;
  }
  const strength=SmoothStep(0,1,(y+.05)/.15)*SmoothStep(0,1,(direct-.08)/.92);
  const slope=moment.slope*strength;
  const scale=slope/Math.max(.001,Math.hypot(sun.x,sun.z));
  const up=1/Math.hypot(1,slope);
  direction.set(sun.x*scale*up,up,sun.z*scale*up,strength);
  // Normalized CIE overcast sky (1+2*sin(elevation))/3 has slope
  // 6/7 about the cosine-weighted mean elevation sine of 2/3.
  const axis=moment.alongSun*strength/Math.max(.001,Math.hypot(sun.x,sun.z));
  reflection.set(sun.x*axis,6/7+(moment.vertical-6/7)*strength,sun.z*axis,strength);
  // The main irradiance probe sets exposure. Only apply a fraction of
  // the remaining chroma so the existing white balance is preserved.
  const gain=c=>1+clamp(c-1,-.6,.6)*.25*strength;
  tint.set(gain(moment.r),gain(moment.g),gain(moment.b));
 }
 return {update,direction,tint,reflection};
}
