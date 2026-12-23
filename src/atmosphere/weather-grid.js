// Rows increase southward in the same local frame used by cloud rays.
export const frontSize=5;
export function frontValue(field,x,z,key){
 const n=frontSize;
 const u=Math.max(0,Math.min(n-1,(x-field.x)/field.spacing));
 const v=Math.max(0,Math.min(n-1,(z-field.z)/field.spacing));
 const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v));
 const k=i+j*n,p=field.points;
 const a=p[k][key]*(1-(u-i))+p[k+1][key]*(u-i);
 const b=p[k+n][key]*(1-(u-i))+p[k+n+1][key]*(u-i);
 return a*(1-(v-j))+b*(v-j);
}
