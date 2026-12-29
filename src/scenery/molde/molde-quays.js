import {bakedLandmark} from '../baked-landmark.js';
import {attachGround} from '../airfield/ground.js';

export function createMoldeQuays(scene,site) {
  const latitude=62.736;
  const x=(7.16-site.lon)*111320*Math.cos(site.lat*Math.PI/180);
  const z=(site.lat-latitude)*111320;
  let model=null, pending=null, disposed=false, retryAt=0;
  return {
    update(time,camera) {
      if(!camera||disposed)return;
      const near=Math.hypot(camera.x-x,camera.z-z)<6500;
      if(model){model.visible=near;return;}
      if(!near||pending||time<retryAt)return;
      const controller=new AbortController();
      pending=controller;
      fetch('/molde-quays.glb',{signal:controller.signal})
        .then(r=>{if(!r.ok)throw Error('Quay asset '+r.status);return r.arrayBuffer();})
        .then(bytes=>bakedLandmark(bytes,false))
        .then(root=>{
          if(disposed){root.dispose();return;}
          root.name='Molde waterfront';
          root.position.set(x,-site.elevationM,z);
          root.scale.x=Math.cos(site.lat*Math.PI/180)/Math.cos(latitude*Math.PI/180);
          attachGround(scene,root);model=root;
        }).catch(()=>{retryAt=time+30;}).finally(()=>{pending=null;});
    },
    dispose(){disposed=true;pending?.abort();model?.dispose();}
  };
}
