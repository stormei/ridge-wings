import {Vector3,Matrix} from '@babylonjs/core/Maths/math.vector.js';
import {Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';
import {groundStyle,linear} from './airfield/ground.js';
import {transportRoot,instances,place as writeInstance,publish,TransportBatch} from './transport.js';
import {isBjorliApronArea} from './bjorli/bjorli-apron-height.js';

const capacity=192;
const colours=[0xe7e6e1,0x35383d,0x91989a,0x98362b,0x28466b,0xdfdfdb,0x4a524e,0x252739].map(linear);

// Solve for the next car along each lane, independent of tile lifetime.
// At most one per segment per direction (spacing exceeds segment length).
export function visitCars(network,viewer,time,visit){
 const p=network.surface.attributes.position;
 for(const {first,n,station,speed,seed,length,width,x,z} of network.lanes){
  if((x-viewer.x)**2+(z-viewer.z)**2>2400**2)continue;
  const velocity=Math.abs(speed),spacing=velocity>=17?245:velocity>=12?520:1100;
  for(let dir=1;dir>=(speed<0?1:-1);dir-=2){
   const phase=seed*13.57+dir*(time*velocity+seed*.41);
   const index=Math.ceil((station-phase)/spacing);
   const travel=phase+index*spacing-station;
   if(travel<0||travel>=length)continue;
   const s=travel*n/length,k=first+2*Math.floor(s),f=s%1;
   const t=.5+(speed<0?0:dir*Math.min(.236,1.65/width));
   const value=(i,axis)=>Lerp(p.array[3*i+axis],p.array[3*i+axis+3],t);
   const a=value(k,0),b=value(k,1),c=value(k,2);
   const dx=value(k+2,0)-a,dy=value(k+2,1)-b,dz=value(k+2,2)-c;
   if(isBjorliApronArea(a+dx*f,c+dz*f))continue;
   visit(a+dx*f,b+dy*f,c+dz*f,dx*dir,dy*dir,dz*dir,Math.abs(seed+index));
  }
 }
}

export function roadTraffic(scene){
 const root=transportRoot('Regional traffic',scene);
 const shell=new TransportBatch(),glass=new TransportBatch();
 shell.box(4.45,.83,1.86,0,.63,0);
 shell.box(2.45,.12,1.59,-.24,1.57,0);
 glass.box(2.62,.49,1.64,-.24,1.285,0);
 for(const x of [-1.4,1.4])glass.axle(.34,1.92,10,x,.345,0,Vector3.Right());
 const body=instances(root,'Regional cars',shell.finish(),groundStyle({roughness:.46}),capacity,true);
 const trim=instances(root,'Regional windows and tyres',glass.finish(),groundStyle({color:0x202b33,roughness:.46}),capacity);
 const forward=new Vector3(),up=Vector3.Up(),side=new Vector3(),vertical=new Vector3(),matrix=Matrix.Identity();
 const candidates=[];
 let count=0,last=-Infinity;
 // Keep nearby cars when dense towns exceed the instance budget. The
 // residency map itself rotates whenever a tile changes its elevation.
 let used=0,eye;
 function collect(x,y,z,dx,dy,dz,seed){
  const item=candidates[used]??(candidates[used]={});
  used++;
  item.d=(eye.x-x)**2+(eye.z-z)**2;
  item.x=x;item.y=y;item.z=z;item.dx=dx;item.dy=dy;item.dz=dz;item.seed=seed;
 }
 function place(x,y,z,dx,dy,dz,seed){
  if(count>=capacity)return;
  forward.set(dx,dy,dz).normalize();
  Vector3.CrossToRef(forward,up,side);
  side.normalize();
  Vector3.CrossToRef(side,forward,vertical);
  Matrix.FromXYZAxesToRef(forward,vertical,side,matrix);
  matrix.setTranslationFromFloats(x,y+.03,z);
  writeInstance(body,count,matrix,colours[seed%colours.length]);
  writeInstance(trim,count++,matrix);
 }
 return {
  update(tiles,viewer,time){
   if(time-last<1/30)return count;
   count=0;last=time;
   used=0;eye=viewer;
   for(const t of tiles)if(t.network){
    if(t.bounds){
     const {min,max}=t.bounds;
     const dx=Math.max(0,min.x-viewer.x,viewer.x-max.x);
     const dz=Math.max(0,min.z-viewer.z,viewer.z-max.z);
     if(dx*dx+dz*dz>2400**2)continue;
    }
    visitCars(t.network,viewer,time,collect);
   }
   candidates.length=used;
   if(used>capacity)candidates.sort((a,b)=>a.d-b.d);
   for(let i=0;i<Math.min(used,capacity);i++){
    const c=candidates[i];place(c.x,c.y,c.z,c.dx,c.dy,c.dz,c.seed);
   }
   publish(body,count);publish(trim,count);
   return count;
  },
  dispose(){root.dispose();}
 };
}
