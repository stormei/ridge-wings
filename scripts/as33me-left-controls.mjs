// AS 33 Me, pilot's left console. Profiles are fitted to the IMG_0252 cockpit
// photograph. Dimensions in the grip profiles are millimetres, in the neutral pose.
import {LatheGeometry, Vector2, Vector3, Quaternion} from 'three';

export function fitLeftControls(doc, chunks, append) {
  const node = name => doc.nodes.find(n => n.name === name);
  const material = (name, color, roughness, metallic=0) => doc.materials.push({
    name, pbrMetallicRoughness:{baseColorFactor:[...color,1],roughnessFactor:roughness,metallicFactor:metallic}
  })-1;
  const rubber=material('Flap grip | graphite moulded rubber',[.028,.030,.032],.58);
  const blue=material('Airbrake | blue polymer',[.012,.035,.31],.54);
  const yellow=material('Tow crossbar | yellow polymer',[.86,.62,.018],.46);
  const green=material('Trim indicator | green cap',[.012,.36,.116],.49);
  const nickel=material('Tow crossbar | nickel centre collar',[.44,.46,.45],.32,.82);

  function grip(profile,origin,axis,depth,mat) {
    const geo=new LatheGeometry(profile.map(([length,radius])=>new Vector2(radius*.001,length*.001)),32);
    geo.scale(1,1,depth);
    geo.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),new Vector3(...axis).normalize()));
    geo.translate(...origin);
    return {attributes:{
      POSITION:append(geo.attributes.position.array,Float32Array,'VEC3',3),
      NORMAL:append(geo.attributes.normal.array,Float32Array,'VEC3',3)
    },indices:append(geo.index.array,Uint16Array,'SCALAR',1),material:mat};
  }
  function replace(name,...primitives){doc.meshes[node(name).mesh].primitives=primitives;}
  function shift(name,delta){
    const part=node(name);
    part.translation=new Vector3(...(part.translation??[0,0,0])).add(new Vector3(...delta)).toArray();
  }
  const flap=grip([[0,0],[0,5],[3,7],[8,10],[14,12],[23,11],[29,10.6],
    [37,12],[44,13],[49,12.6],[52,10],[54,6],[54.5,0]],
    [.18,.550,-1.116],[-1,.05,-.12],1.21,rubber);
  replace('Port | black flap handle',flap);

  // A hanging grip: narrow at the upper attachment, with a heel at its lower end.
  replace('Port | blue airbrake handle',grip([[0,0],[0,7],[2,10],[8,10.5],
    [16,9.6],[36,8.4],[48,9.1],[56,11.8],[60,12.1],[63,10],[64,0]],
    [.177,.510,-1.252],[-.09,-1,-.04],1.12,blue));
  for(const name of ['Port | blue airbrake handle','Port | airbrake linkage','Airbrake | recessed slide channel']){
    shift(name,[-.013,-.043,.095]);
  }

  // The cable eye meets the metal band in the middle of the two flared ends.
  const center=[.191,.503,-1.149],axis=[1,.43,.25];
  replace('Port | yellow tow release',
    grip([[-27,0],[-26.8,7.3],[-25,8.1],[-23,7.9],[-20,6.3],[-13,5.0],[-6,5.1],
          [0,5.8],[6,5.1],[13,5.0],[20,6.3],[23,7.9],[25,8.1],[26.8,7.3],[27,0]],center,axis,1,yellow),
    grip([[-2.5,5.7],[-2,6.3],[2,6.3],[2.5,5.7]],center,axis,1,nickel));
  for(const part of ['Port | yellow tow release','Tow release | sliding wire','Tow release | cable eye','Tow release | liner fairlead']){
    shift(part,[-.025,.008,.17]);
  }

  // Move the fixed slot with the indicator so the green cap follows it at every trim setting.
  for(const part of ['Trim indicator | guide plate','Trim indicator | travel slot','Trim indicator | thumb slider']){
    shift(part,[-.052,-.095,.026]);
  }
  replace('Trim indicator | thumb slider',grip([[0,0],[0,2],[4,2],[4.5,5.5],
    [6,6],[19,6],[21,5.4],[22,3.5],[22,0]],[.241,.513,-1.390],[0,1,0],1,green));
}
