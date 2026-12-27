import {cloudGrowth} from '../../simulation/thermal-trajectory.js';
import {parcelWater} from '../../simulation/moist-thermal.js';
import {frontValue} from '../../atmosphere/weather-grid.js';

// Eight kilometres across, 64 m per cell. Concentrate vertical samples
// at condensation with the inverse of the shader's h*(2-h) mapping.
export const moistSize=128,moistSlices=12;
const spacing=64,span=moistSize*spacing;
const heights=Array.from({length:moistSlices},(_,i)=>1-Math.sqrt(1-(i+.5)/moistSlices));
const unit=x=>Math.max(0,Math.min(1,x));

export function createMoistVolume(){
 const plane=moistSize*moistSize;
 const bytes=new Uint8Array(plane*moistSlices*2);
 let confidence=0;
 function update(sources,focus,depth,cover,fronts,bounds){
  // Snap to world cells. Moving the observer cannot move a cloud.
  const left=Math.round(focus.x/spacing)-moistSize/2;
  const back=Math.round(focus.z/spacing)-moistSize/2;
  bounds.set(left*spacing,back*spacing,1/span,1/span);
  bytes.fill(0);
  confidence=0;
  let count=0;
  for(const s of sources){
   const c=s.moistColumn;
   if(!c)continue;
   const x=s.cloudX??s.x,z=s.cloudZ??s.z;
   const low=fronts?frontValue(fronts,x,z,'low'):cover;
   const layer=fronts?frontValue(fronts,x,z,'depth'):depth;
   const drying=c.drying??0;
   const weight=(c.profile?s.feeder.weight:Math.max(s.feeder?.weight??0,drying))*unit(low/.14)*unit((.87-low)/.34);
   if(!(weight>0&&layer>0&&c.top>c.base))continue;
   const r=Math.min(1050,s.cloudRadius);
   const ca=Math.cos(s.cloudAngle??0),sa=Math.sin(s.cloudAngle??0);
   const aspect=Math.min(1.75,s.cloudAspect??1);
   // Fade background influence with the last measured stem, including
   // when a weather front moves the source out of the sampled region.
   const near=unit((span*.5-Math.hypot(c.x-focus.x,c.z-focus.z))/1400);
   confidence=Math.max(confidence,near*weight*c.feed);
   count++;
   for(let k=0;k<moistSlices;k++){
    const dz=heights[k]*layer,h=dz/(c.top-c.base);
    if(h>=1)break;
    const {liquid}=parcelWater(c,c.base+dz);
    // Convert condensate to a relative opacity. Fresh, narrow stems
    // broaden into older sheared water. Preserve a fading remnant.
    const fresh=(1-h)**2;
    // Separate the age of the water from the geometric spread. Old
    // condensate mixes in above the foot, later for a receding base.
    const t=unit((h-.07-.12*drying)/.47);
    const old=t*t*(3-2*t);
    const growth=c.path?cloudGrowth(c,s,dz):null;
    const water=(growth?.water??(c.feed+(c.stored-c.feed)*old))*unit((1-h)*4);
    const opacity=water*(1-Math.exp(-liquid*16000));
    const stem=fresh*(1-drying);
    const cx=(growth?.x??(x+(c.x-x)*stem+(s.cloudShear?.x??0)*h))/spacing-left-.5;
    const cz=(growth?.z??(z+(c.z-z)*stem+(s.cloudShear?.z??0)*h))/spacing-back-.5;
    const width=(r+(Math.min(r,Math.max(185,c.radius*1.9))-r)*stem)/spacing;
    const core=.10*(growth?.rising??c.feed)*(1-old);
    // Complete the square per scanline. Only visit cells inside the
    // rotated ellipse, including its unit-wide falloff.
    const along=width*aspect;
    const zRadius2=(along*sa)**2+(width*ca)**2;
    const slope=ca*sa*(along*along-width*width)/zRadius2;
    const scale=zRadius2/(along*along*width*width);
    const extent=Math.sqrt(2*zRadius2);
    const z0=Math.max(0,Math.ceil(cz-extent)),z1=Math.min(moistSize-1,cz+extent);
    const gain=255*weight,red=gain*opacity;
    for(let j=z0;j<=z1;j++){
     const centre=cx+(j-cz)*slope,minimum=(j-cz)**2/zRadius2;
     const half=Math.sqrt((2-minimum)/scale);
     const x0=Math.max(0,Math.ceil(centre-half)),x1=Math.min(moistSize-1,centre+half);
     let i=2*(k*plane+j*moistSize+x0);
     for(let ix=x0;ix<=x1;ix++,i+=2){
      const d=minimum+(ix-centre)**2*scale;
      // R is condensate, G is the locally modelled fraction. Maxima
      // prevent overlapping sites from adding the same water twice.
      const falloff=Math.min(1,2-d);
      const g=(gain*falloff+.5)|0;
      const a=(red*falloff*Math.min(1,1+core-.65*d)+.5)|0;
      if(a>bytes[i])bytes[i]=a;
      if(g>bytes[i+1])bytes[i+1]=g;
     }
    }
   }
  }
  return count;
 }
 return {update,bytes,get confidence(){return confidence}};
}
