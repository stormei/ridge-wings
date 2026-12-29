import {readPoint} from '../arcus/arcus-geometry.js';
import {FlightStream,FlightGeometry} from '../flight-geometry.js';
import {Vector3} from '@babylonjs/core/Maths/math.vector.js';

import {asiFastenerShader} from './arcus-asi-paint.js';

const nodeName=mesh=>mesh.userData.simulator_node_name??mesh.parent?.userData.simulator_node_name??mesh.name;
const cx=0,cy=.136;
const frontRadius=(x,y)=>Math.hypot(x-cx,y-cy);
function builder(){
 const p=[],n=[],uv=[],detail=[];
 return {triangle(a,b,c,na,nb,nc,tex=[[0,0],[1,0],[0,1]],roles=[0,0,0]){
  if(b.subtract(a).cross(c.subtract(a)).dot(na.clone().addInPlace(nb).addInPlace(nc))<0){[b,c]=[c,b];[nb,nc]=[nc,nb];[tex[1],tex[2]]=[tex[2],tex[1]];[roles[1],roles[2]]=[roles[2],roles[1]];}
  for(const [v,no,t,r]of [[a,na,tex[0],roles[0]],[b,nb,tex[1],roles[1]],[c,nc,tex[2],roles[2]]]){p.push(...v.asArray());n.push(...no.asArray());uv.push(...t);detail.push(r);}
 },geometry(){const g=new FlightGeometry({},null);g.setAttribute('position',new FlightStream(Float32Array.from(p),3));g.setAttribute('normal',new FlightStream(Float32Array.from(n),3));g.setAttribute('uv',new FlightStream(Float32Array.from(uv),2));g.setAttribute('arcusAsiProfile',new FlightStream(Float32Array.from(detail),1));return g;}};
}
const v=(x,y,z)=>new Vector3(x,y,z),front=v(0,0,-1);
function keepOtherGauges(out,g){
 const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,ix=g.index;
 for(let i=0;i<(ix?.count??p.count);i+=3){const ids=[0,1,2].map(k=>ix?ix.getX(i+k):i+k),ps=ids.map(j=>readPoint(p,j,v()));
  if(ps.every(q=>frontRadius(q.x,q.y)<.048))continue;
  out.triangle(...ps,...ids.map(j=>readPoint(n,j,v())),ids.map(j=>[uv.getX(j),uv.getY(j)]),[-1,-1,-1]);
 }
}
function bezel(source){
 const out=builder();keepOtherGauges(out,source);
 // Interpreted instrument case: foot gasket, casing, rolled lip and
 // recessed inner wall. Open back is hidden by the original panel seat.
 const profile=[[.046,2.8334],[.046,2.8318],[.0439,2.8207],[.0389,2.8207],[.0379,2.8274]],N=40;
 const point=(j,a)=>v(cx+profile[j][0]*Math.cos(a),cy+profile[j][0]*Math.sin(a),profile[j][1]);
 const normal=(j,a)=>{const a0=profile[Math.max(0,j-1)],b=profile[Math.min(profile.length-1,j+1)],dr=b[0]-a0[0],dz=b[1]-a0[1];return v(-dz*Math.cos(a),-dz*Math.sin(a),dr).normalize();};
 for(let j=0;j<profile.length-1;j++)for(let i=0;i<N;i++){
  const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2,role=j===0?0:j===3?3:j===2?2:1;
  out.triangle(point(j,a),point(j,b),point(j+1,b),normal(j,a),normal(j,b),normal(j+1,b),[[i/N,j/4],[(i+1)/N,j/4],[(i+1)/N,(j+1)/4]],[role,role,role]);
  out.triangle(point(j,a),point(j+1,b),point(j+1,a),normal(j,a),normal(j+1,b),normal(j+1,a),[[i/N,j/4],[(i+1)/N,(j+1)/4],[i/N,(j+1)/4]],[role,role,role]);
 }
 return out.geometry();
}
function lens(source){
 const out=builder();keepOtherGauges(out,source);const r=.0384,sag=.00035,N=32,z=2.8224;
 for(let i=0;i<N;i++){const a=i/N*Math.PI*2,b=(i+1)/N*Math.PI*2,normal=t=>v(2*sag*Math.cos(t)/r,2*sag*Math.sin(t)/r,-1).normalize();
  out.triangle(v(cx,cy,z-sag),v(r*Math.cos(a),cy+r*Math.sin(a),z),v(r*Math.cos(b),cy+r*Math.sin(b),z),front.clone(),normal(a),normal(b),[[.5,.5],[.5+.5*Math.cos(a),.5+.5*Math.sin(a)],[.5+.5*Math.cos(b),.5+.5*Math.sin(b)]],[1,1,1]);
 }
 return out.geometry();
}
function dial(source,segments=32,depth=.0015){
 const out=builder(),p=source.attributes.position,uv=source.attributes.uv;
 // Recover the original planar UV transform rather than guessing the artwork
 // crop. A 32-edge silhouette is concealed behind the finer 40-edge bezel.
 let min=0,max=0,ymin=0,ymax=0;for(let i=1;i<p.count;i++){if(p.getX(i)<p.getX(min))min=i;if(p.getX(i)>p.getX(max))max=i;if(p.getY(i)<p.getY(ymin))ymin=i;if(p.getY(i)>p.getY(ymax))ymax=i;}
 const centre=v((p.getX(min)+p.getX(max))*.5,(p.getY(ymin)+p.getY(ymax))*.5,p.getZ(0)+depth),r=(p.getX(max)-p.getX(min))*.5;
 const tex=q=>[uv.getX(min)+(q.x-p.getX(min))/(p.getX(max)-p.getX(min))*(uv.getX(max)-uv.getX(min)),uv.getY(ymin)+(q.y-p.getY(ymin))/(p.getY(ymax)-p.getY(ymin))*(uv.getY(ymax)-uv.getY(ymin))];
 for(let i=0;i<segments;i++){const a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2,pa=v(centre.x+r*Math.cos(a),centre.y+r*Math.sin(a),centre.z),pb=v(centre.x+r*Math.cos(b),centre.y+r*Math.sin(b),centre.z);out.triangle(centre,pa,pb,front.clone(),front.clone(),front.clone(),[tex(centre),tex(pa),tex(pb)]);}
 return out.geometry();
}
function pointer(mesh,{planeCentre=false}={}){
 const out=builder(),centre=mesh.position.clone().negateInPlace(),p=mesh.geometry.attributes.position;
 if(planeCentre)centre.z=p.getZ(0);
 let tip=readPoint(p,0,v());for(let i=1;i<p.count;i++){const q=readPoint(p,i,v());if(Vector3.DistanceSquared(q,centre)>Vector3.DistanceSquared(tip,centre))tip=q;}
 const length=Vector3.Distance(tip,centre),along=tip.subtractInPlace(centre).normalize(),across=v(-along.y,along.x,0),outline=[[-.0045,-.001],[-.0045,.001],[.0015,.0011],[length-.0034,.00055],[length,0],[length-.0034,-.00055],[.0015,-.0011]];
 const ring=z=>outline.map(([a,b])=>centre.clone().addInPlace(along.scale(a)).addInPlace(across.scale(b)).addInPlace(v(0,0,z)));
 const top=ring(-.00009),back=ring(.00009),N=outline.length;
 for(let i=1;i<N-1;i++){out.triangle(top[0],top[i],top[i+1],front.clone(),front.clone(),front.clone());out.triangle(back[0],back[i+1],back[i],front.clone().negateInPlace(),front.clone().negateInPlace(),front.clone().negateInPlace());}
 for(let i=0;i<N;i++){const j=(i+1)%N,no=top[j].subtract(top[i]).cross(front).normalize();out.triangle(top[i],top[j],back[j],no.clone(),no.clone(),no.clone());out.triangle(top[i],back[j],back[i],no.clone(),no.clone(),no.clone());}
 return out.geometry();
}
export {builder as instrumentBuilder,dial as buildInstrumentDial,pointer as buildInstrumentPointer};

export function applyArcusAsiReference(mesh){
 const name=nodeName(mesh),m=mesh.material;if(Array.isArray(m))return false;
 let role=null,g;
 if(name==='PANEL_HARDWARE16_FRONT'&&m.name==='Panel hardware | rolled black bezel'){role='bezel';g=bezel(mesh.geometry);}
 else if(name==='PANEL_HARDWARE16_FRONT'&&m.name==='Panel hardware | countersunk steel'){role='fasteners';}
 else if(name==='PANEL_HARDWARE16_FRONT'&&/^Instrument cover \| optical glass/.test(m.name)){role='glass';g=lens(mesh.geometry);}
 else if(name==='FRONT | ASI DIAL'){role='dial';g=dial(mesh.geometry);}
 else if(name==='FRONT | ASI_NEEDLE'){role='pointer';g=pointer(mesh);}
 else if(name==='BATCH | FRONT_COCKPIT | Panel | graphite | contact AO'||name==='BATCH | FRONT_COCKPIT | Panel | graphite'){role='panel';}
 else if(name==='SEAT_REVIEW_FRONT | Sidewall document pocket 1'){
  role='pocket';g=mesh.geometry.clone();g.computeBoundingBox();const top=g.boundingBox.max.y,p=g.attributes.position,n=g.attributes.normal;
  // Pull the existing mouth welt 1.2 mm off the wall, keeping every triangle,
  // UV and lower contact in place. Transform authored normals analytically.
  for(let i=0;i<p.count;i++){const d=(top-p.getY(i))/.007,w=Math.exp(-d*d),slope=-.0012*w*2*d/.007;
   p.setX(i,p.getX(i)-.0012*w);const no=v(n.getX(i),n.getY(i)-slope*n.getX(i),n.getZ(i)).normalize();n.setXYZ(i,no.x,no.y,no.z);
  }
  p.needsUpdate=true;n.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
 }
 if(!role)return false;
 if(g)mesh.geometry=g;
 mesh.material=m.clone();delete mesh.material.userData.arcusRuntimeFinished;mesh.material.userData.arcusAsiRole=role;mesh.userData.arcusAsiRole=role;
 return true;
}

export function finishArcusAsiReference(material){
 const role=material.userData.arcusAsiRole;if(!role)return;
 if(role==='pocket'){material.normalScale.set(.58,.58);material.aoMapIntensity=.95;material.sheen=.22;material.sheenRoughness=.8;}
 if(role==='pointer'){material.color.set(.88,.88,.79);material.roughness=.43;material.envMapIntensity=.32;}
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey();
 material.onBeforeCompile=shader=>{
  previous.call(material,shader);
  shader.vertexShader='varying vec3 vAsiLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAsiLocal=position;');
  shader.fragmentShader='varying vec3 vAsiLocal;\n'+shader.fragmentShader;
  if(role==='bezel'||role==='glass'){
   shader.vertexShader='attribute float arcusAsiProfile;varying float vAsiProfile;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvAsiProfile=arcusAsiProfile;');
   shader.fragmentShader='varying float vAsiProfile;\n'+shader.fragmentShader;
  }
  if(role==='bezel'){
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float asiSelected=step(-.5,vAsiProfile);
    float asiGasket=asiSelected*(1.-step(.5,vAsiProfile));
    float asiWell=asiSelected*step(2.5,vAsiProfile);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.013,.015,.016),max(asiGasket,asiWell));
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.70,asiGasket);roughnessFactor=mix(roughnessFactor,.56,asiWell);
    roughnessFactor=mix(roughnessFactor,mix(.43,.34,step(1.5,vAsiProfile)),asiSelected*(1.-asiGasket)*(1.-asiWell));
   `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    float asiCase=step(-.5,vAsiProfile);
    metalnessFactor=mix(metalnessFactor,.04,asiCase);
   `);
  }else if(role==='glass'){
   // The accepted dielectric reflection remains depth-tested. Only this lens
   // has slight optical curvature and a cleaner polished centre/edge transition.
   shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    float asiLens=step(.5,vAsiProfile);
    float asiLensEdge=smoothstep(.031,.0384,length(vAsiLocal.xy-vec2(0.,.136)));
    roughnessFactor=mix(roughnessFactor,mix(.027,.065,asiLensEdge),asiLens);
   `);
  }else if(role==='fasteners'){
   asiFastenerShader(shader);
  }else if(role==='pocket'){
   // A narrow upper-edge welt on the existing pocket, not a dark rectangle.
   // Existing UVs, fabric normal/roughness and assembled contact AO are retained.
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    float asiPocketWelt=exp(-pow((vAsiLocal.y+.1145)/.0014,2.));
    diffuseColor.rgb*=1.+asiPocketWelt*.075;
   `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,.74,asiPocketWelt*.35);
   `);
  }
 };
 material.customProgramCacheKey=()=>`${key}-asi-reference-${role}-v1`;
 material.needsUpdate=true;
}
