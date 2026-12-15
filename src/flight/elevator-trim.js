import * as THREE from 'three';

// UI convention: positive = nose up. JSBSim's LS8 FCS uses negative
// elevator/trim command for up elevator, and preserves full stick authority.
export const trimCommand = noseUp => -THREE.MathUtils.clamp(noseUp, -1, 1);
export const trimTravel = .085; // Inside the original 183 mm rail, allowing end clearance.
export function splitTrimKnob(geometry) {
 const p=geometry.attributes.position, idx=geometry.index, knob=[],rail=[];
 for(let i=0;i<(idx?idx.count:p.count);i+=3){
  const ids=[0,1,2].map(j=>idx?idx.getX(i+j):i+j);
  (ids.every(j=>Math.abs(p.getZ(j)+.87104)<.006)?knob:rail).push(...ids);
 }
 if(!knob.length||!rail.length)return null;
 const moving=geometry.clone(),fixed=geometry.clone();
 moving.clearGroups();fixed.clearGroups();moving.setIndex(knob);fixed.setIndex(rail);
 return {moving,fixed};
}

export function createElevatorTrim(canvas){
 let target=0,value=0,rail=null,knob=null,enabled=false;
 const buttons=[],point=new THREE.Vector3(),cameraPoint=new THREE.Vector3();
 const raycaster=new THREE.Raycaster(),localRay=new THREE.Ray(),inverse=new THREE.Matrix4(),hit=new THREE.Vector3(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),.212);
 const tip=document.createElement('div');tip.className='trim-tooltip';tip.hidden=true;document.body.append(tip);
 const readout=document.createElement('div');readout.className='trim-readout';readout.hidden=true;readout.setAttribute('role','status');document.body.append(readout);let feedbackUntil=0;
 const label=()=>`Trim ${Math.round(Math.abs(value)*100)}% ${value>.005?'nose up':value<-.005?'nose down':'neutral'}`;
 function setTarget(next){target=THREE.MathUtils.clamp(next,-1,1);feedbackUntil=performance.now()+2200;}
 function tooltip(event){tip.hidden=false;tip.textContent=`${label()} · Click a position · Page Up / Page Down · End: neutral`;tip.style.left=`${Math.min(event.clientX+12,innerWidth-370)}px`;tip.style.top=`${Math.max(8,event.clientY-36)}px`;}
 function pick(event,camera,cockpit){
  if(!enabled||!cockpit||!rail)return null;
  const r=canvas.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((event.clientX-r.left)/r.width*2-1,1-(event.clientY-r.top)/r.height*2),camera);
  rail.updateWorldMatrix(true,false);localRay.copy(raycaster.ray).applyMatrix4(inverse.copy(rail.matrixWorld).invert());
  if(!localRay.intersectPlane(plane,hit)||hit.x<-.254||hit.x>-.207||hit.z<-.973||hit.z>-.769)return null;
  return THREE.MathUtils.clamp((hit.z+.87104)/trimTravel,-1,1);
 }
 for(const [text,position] of [['NOSE DOWN',-1],['NEUTRAL',0],['NOSE UP',1]]){
  const button=document.createElement('button');button.type='button';button.className='trim-position';button.textContent=text;button.hidden=true;button.title=`${text} trim (Page Up / Page Down; End resets)`;
  button.addEventListener('pointerdown',e=>e.stopPropagation());
  button.addEventListener('click',()=>{if(enabled)setTarget(position)});
  button.addEventListener('pointermove',tooltip);button.addEventListener('pointerleave',()=>tip.hidden=true);
  document.body.append(button);buttons.push({button,position});
 }
 return {
  bind(model){rail=model.getObjectByName('trimlever');if(!rail)return;const split=splitTrimKnob(rail.geometry);if(!split)return;
   const old=rail.geometry;rail.geometry=split.fixed;old.dispose();knob=new THREE.Mesh(split.moving,rail.material);knob.name='TRIM_MOVING_KNOB';knob.layers.mask=rail.layers.mask;knob.receiveShadow=true;knob.userData.foregroundCastsShadow=true;rail.add(knob);
  },
  reset(){target=value=0;if(knob)knob.position.z=0;tip.hidden=true;feedbackUntil=0;},
  adjust(amount){setTarget(target+amount);},
  center(){setTarget(0);},
  hover(event,camera,cockpit){const position=pick(event,camera,cockpit);if(position===null){tip.hidden=true;return false;}tooltip(event);return true;},
  click(event,camera,cockpit){const position=pick(event,camera,cockpit);if(position===null)return false;setTarget(position);return true;},
  hideTooltip(){tip.hidden=true;},
  key(event){if(!enabled||event.ctrlKey||event.metaKey||event.altKey||/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)||event.target?.isContentEditable)return false;
   const key=event.key.toLowerCase();if(!['pageup','pagedown','end'].includes(key))return false;
   event.preventDefault();setTarget(key==='end'?0:target+(key==='pageup'?.025:-.025));return true;
  },
  step(dt){value=THREE.MathUtils.clamp(target,value-dt*.65,value+dt*.65);return trimCommand(value);},
  update(camera,active,cockpit){enabled=active&&!!knob;const bounds=canvas.getBoundingClientRect();
   if(knob)knob.position.z=value*trimTravel; // aft = nose up, forward = nose down
   readout.hidden=!enabled||performance.now()>feedbackUntil;readout.textContent=label();
   canvas.dataset.trim=JSON.stringify({noseUp:value,target,command:trimCommand(value),handleOffset:knob?.position.z??null});
   for(const {button,position} of buttons){button.hidden=true;if(!enabled||!cockpit||!rail)continue;
    rail.updateWorldMatrix(true,false);point.set(-.191,-.202,.085*position-.87104);rail.localToWorld(point);
    cameraPoint.copy(point).applyMatrix4(camera.matrixWorldInverse);point.project(camera);
    if(cameraPoint.z>=0||point.z< -1||point.z>1||Math.abs(point.x)>.93||Math.abs(point.y)>.9)continue;
    button.hidden=false;button.style.left=`${bounds.left+(point.x+1)*.5*bounds.width}px`;button.style.top=`${bounds.top+(1-point.y)*.5*bounds.height}px`;
    button.classList.toggle('selected',Math.abs(target-position)<.015);
   }
   if(!enabled||!cockpit)tip.hidden=true;
  },
  get value(){return value;}
 };
}
