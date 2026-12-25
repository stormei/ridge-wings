// Four linear masks in one sample. Build offline in stem coordinates
// (root at y=0). Nothing here runs during streaming or camera movement.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {deflateSync} from 'node:zlib';

export function alpineSprays(variant=0){
  const pixels=new Uint8Array(256*256*4);
  for(let channel=0;channel<4;channel++){
    let state=104729+channel*8191+variant*40009;
    const rand=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
    function stroke(x,y,u,v,width,light,curve=0,leaf=false){
      const steps=Math.ceil(1.6*Math.hypot(u-x,v-y))+1;
      for(let i=0;i<=steps;i++){
        const t=i/steps,arc=4*t*(1-t);
        const cx=x+(u-x)*t+curve*arc,cy=y+(v-y)*t;
        const w=width*(leaf?Math.sqrt(arc)*(1.17-.35*t):1-.68*t);
        for(let j=Math.max(1,Math.floor(cy-w));j<=Math.min(254,cy+w);j++)
          for(let k=Math.max(1,Math.floor(cx-w));k<=Math.min(254,cx+w);k++){
            const d=Math.hypot(k-cx,j-cy);
            const index=(256*j+k)*4+channel;
            const tint=light*(.78+.22*t)*Math.min(1,Math.max(0,w+.5-d));
            pixels[index]=Math.max(pixels[index],tint);
          }
      }
    }
    if(channel===3){
      // Loose knots of sedge. Outside blades bend farther downhill.
      for(let i=0;i<51;i++){
        const x=128+(i%3-1)*47+36*(rand()-.5);
        const lean=(x-128)*.35+(rand()-.5)*76;
        const h=(76+rand()*171)*(1-Math.abs(lean)*.005);
        stroke(x,1,x+lean,h,1.95+rand()*2,130+123*rand(),-lean*.32);
      }
      continue;
    }
    const heath=channel===2,needle=channel===0;
    const shoots=heath?8:needle?19:12;
    stroke(128,1,128,234,4,151);
    for(let i=0;i<shoots;i++){
      const side=i%2?1:-1,t=i/shoots;
      const y=heath?4+18*rand():9+209*t;
      const end=heath?88+151*rand():y+21+rand()*36;
      const reach=(heath?94:101)*(1-.72*t)*(.73+.28*rand());
      const dx=heath?(i-3.5)*28+(rand()-.5)*33:side*reach,dy=Math.min(245,end)-y;
      const bend=heath?(rand()-.5)*46:side*7*(rand()-.5);
      const base=heath?128+dx*.36+(rand()-.5)*53:128;
      const run=128+dx-base;
      stroke(base,y,128+dx,y+dy,2.7,147,bend);
      const count=heath?43:needle?44:21;
      for(let j=0;j<count;j++){
        const f=(j+rand())/count,flip=j%2?1:-1;
        const x=base+run*f+bend*4*f*(1-f),z=y+dy*f;
        const length=(needle?17:heath?13:19)*(.5+.68*rand());
        const angle=Math.atan2(dy,run)+flip*(.45+1.04*rand());
        const u=x+length*Math.cos(angle),v=z+length*Math.sin(angle);
        const width=(needle?1.85:heath?3.1:6.1)*(.58+.76*rand());
        stroke(x,z,u,v,width,132+84*rand()+36*f,rand()*2-1,true);
      }
    }
  }
  return pixels;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  writeFileSync(new URL('../public/vegetation/sprays-m55.bin',import.meta.url),deflateSync(alpineSprays()));
}
