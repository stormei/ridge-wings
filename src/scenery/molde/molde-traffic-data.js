export function localPoint(lon,lat,site){return {x:(lon-site.lon)*111320*Math.cos(site.lat*Math.PI/180),z:(site.lat-lat)*111320};}
export function makePath(points){let distance=0;return points.map((p,i)=>{if(i)distance+=Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z);return {...p,d:distance};});}
export function alongPath(path,d){
 if(path.length<2)return null;d=Math.max(0,Math.min(path.at(-1).d,d));let lo=0,hi=path.length-2;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(path[mid].d<=d)lo=mid;else hi=mid-1;}
 const a=path[lo],b=path[lo+1],f=(d-a.d)/Math.max(.001,b.d-a.d),dx=b.x-a.x,dz=b.z-a.z;
 return {x:a.x+dx*f,z:a.z+dz*f,yaw:Math.atan2(-dx,-dz),dx,dz};
}
