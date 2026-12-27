import track from '../../../assets/source/bjorli/kylling-track.json' with {type:'json'};

// [east, south, rail head MSL]. Keep the gorge open between the abutments.
export const approaches=[track.slice(0,7),track.slice(13)];
// Adjacent centreline samples fix the end normals at the Blender joins.
export const adjoining=[track[7],track[12]];
const legs=approaches.flatMap(path=>path.slice(1).map(([x,z,h],i)=>{
 const [a,b,c]=path[i],dx=x-a,dz=z-b;
 return {a,b,c,dx,dz,dh:h-c,len2:dx*dx+dz*dz};
}));

export function railwayBed(x,z,height){
 let best=49,target=height;
 for(const {a,b,c,dx,dz,dh,len2} of legs){
  const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/len2));
  const d=(x-a-dx*t)**2+(z-b-dz*t)**2;
  if(d>=best)continue;
  best=d;target=c+dh*t-.46;
 }
 const blend=Math.min(1,(7-Math.sqrt(best))/4.6);
 return height+(target-height)*blend*blend*(3-2*blend);
}
