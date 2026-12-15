import data from '../../../public/scenery/molde/vegetation.json' with {type:'json'};

const inside=(x,z,p)=>{let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
const distance=(x,z,a,b)=>{const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);};
function ringTest(p){
 if(p.length<100)return(x,z)=>inside(x,z,p);
 // Long regional forest boundaries need only edges crossing this scan row.
 const rows=new Map();
 for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if(a[1]===b[1])continue;
  for(let row=Math.floor(Math.min(a[1],b[1])/32);row<=Math.floor(Math.max(a[1],b[1])/32);row++){if(!rows.has(row))rows.set(row,[]);rows.get(row).push([a,b]);}}
 return(x,z)=>{let hit=false;for(const [a,b] of rows.get(Math.floor(z/32))||[])if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])hit=!hit;return hit;};
}
export function createMoldeVegetationMap(site,source=data){
 const sx=111320*Math.cos(site.lat*Math.PI/180),xy=p=>[(p[0]-site.lon)*sx,(site.lat-p[1])*111320],cells=new Map(),size=160;
 const key=(x,z)=>`${Math.floor(x/size)},${Math.floor(z/size)}`;
 function add(item,p,pad=0){const xs=p.map(v=>v[0]),zs=p.map(v=>v[1]),[w,s,e,n]=source.bounds;const minX=Math.max(Math.min(...xs)-pad,(w-site.lon)*sx),maxX=Math.min(Math.max(...xs)+pad,(e-site.lon)*sx),minZ=Math.max(Math.min(...zs)-pad,(site.lat-n)*111320),maxZ=Math.min(Math.max(...zs)+pad,(site.lat-s)*111320);for(let x=Math.floor(minX/size);x<=Math.floor(maxX/size);x++)for(let z=Math.floor(minZ/size);z<=Math.floor(maxZ/size);z++){const k=`${x},${z}`;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(item);}}
 for(const a of source.areas){const p=a.p.map(xy),holes=(a.holes||[]).map(r=>r.map(xy)),outerTest=ringTest(p),holeTests=holes.map(ringTest);add({...a,p,holes,contains:(x,z)=>outerTest(x,z)&&!holeTests.some(test=>test(x,z))},p);}
 for(const ring of source.buildings){const p=ring.map(xy);add({kind:'building',p},p,5);}
 for(const road of source.roads){const p=road.p.map(xy);for(let i=1;i<p.length;i++)add({kind:'road',p:[p[i-1],p[i]],width:road.width},[p[i-1],p[i]],road.width/2+3);}
 const trees=source.trees.map(t=>({...t,x:xy(t.p)[0],z:xy(t.p)[1]}));
 const list=(x,z)=>cells.get(key(x,z))||[];
 function isExcluded(x,z,cover=0){
  const lon=site.lon+x/sx,lat=site.lat-z/111320,[w,s,e,n]=source.bounds;if(lon<w||lon>e||lat<s||lat>n)return !cover;
  const h=site.headingDeg*Math.PI/180,along=x*Math.sin(h)-z*Math.cos(h),across=x*Math.cos(h)+z*Math.sin(h);
  if(Math.abs(along)<site.runwayM/2+220&&Math.abs(across)<150)return true;
  return list(x,z).some(a=>a.kind==='road'?distance(x,z,...a.p)<a.width/2+3:a.kind==='exclude'?inside(x,z,a.p):a.kind==='building'&&(inside(x,z,a.p)||a.p.some((p,i)=>distance(x,z,p,a.p[(i+1)%a.p.length])<5)));
 }
 function areaAt(x,z){return list(x,z).find(a=>['forest','scrub','park'].includes(a.kind)&&a.contains(x,z));}
 return {isExcluded,landClassAt(x,z){const a=areaAt(x,z);return a?.kind==='forest'?1:a?.kind==='scrub'?2:a?.kind==='park'?7:0;},
  speciesAt(x,z,roll){const a=areaAt(x,z);return a?.leaf==='needleleaved'?(roll<.7?0:1):a?.leaf==='broadleaved'||a?.kind==='park'?2:a?.kind==='forest'?(roll<.45?0:roll<.62?1:2):2;},
  treesNear(x,z,radius){return trees.filter(t=>Math.hypot(t.x-x,t.z-z)<radius);},counts:{areas:source.areas.length,trees:trees.length}};
}
