import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Ray} from '@babylonjs/core/Culling/ray.js';
import {Clamp} from '@babylonjs/core/Maths/math.scalar.functions.js';

// WebGPU initialization can promote Babylon matrices to double precision.
// Read the live backing array after that promotion.
function matrixData(matrix){return {get elements(){return matrix.m;}};}

// Lightweight owner for absolute-coordinate scenery submissions. FlightView
// and the tile streamer read column-major matrix arrays from the same pose.
export class InspectionFrame {
  position = new Vector3();
  quaternion = Quaternion.Identity();
  scale = Vector3.One();
  world = Matrix.Identity();
  matrixWorld = matrixData(this.world);
  visible = true;
  children = [];
  userData = {};
  updateMatrixWorld(){
    Matrix.ComposeToRef(this.scale,this.quaternion,this.position,this.world);
    for(const child of this.children)child.updateMatrixWorld?.();
  }
  updateWorldMatrix(){this.updateMatrixWorld();}
  traverseVisible(visit){
    if(!this.visible)return;
    visit(this);
    for(const child of this.children)child.traverseVisible(visit);
  }
}

export class InspectionCamera extends InspectionFrame {
  up = Vector3.Up();
  layers = {mask:1};
  view = Matrix.Identity();
  projection = Matrix.Identity();
  inverseProjection = Matrix.Identity();
  matrixWorldInverse = matrixData(this.view);
  projectionMatrix = matrixData(this.projection);
  projectionMatrixInverse = matrixData(this.inverseProjection);
  constructor(fov=55,aspect=1,near=.12,far=30000){
    super();
    Object.assign(this,{fov,aspect,near,far});
    this.updateProjectionMatrix();
  }
  updateProjectionMatrix(){
    Matrix.PerspectiveFovRHToRef(this.fov*Math.PI/180,this.aspect,this.near,this.far,this.projection);
    this.projection.invertToRef(this.inverseProjection);
  }
  lookAt(x,y,z){
    const target=typeof x==='object'?new Vector3(x.x,x.y,x.z):new Vector3(x,y,z);
    const back=this.position.subtract(target).normalize();
    if(!back.lengthSquared())back.z=1;
    if(Vector3.Cross(this.up,back).lengthSquared()<1e-16){
      if(Math.abs(this.up.z)<.9999)back.z+=1e-6;
      else back.x+=1e-6;
    }
    Quaternion.FromLookDirectionRHToRef(back.normalize(),Vector3.Cross(back,Vector3.Cross(this.up,back)).normalize(),this.quaternion);
    this.updateMatrixWorld();
  }
  updateMatrixWorld(){
    super.updateMatrixWorld();
    this.world.invertToRef(this.view);
  }
  getWorldDirection(out){
    return Vector3.FromArrayToRef(this.world.m,8,out).negateInPlace().normalize();
  }
}

export function inspectionRay(camera,x,y){
  camera.updateWorldMatrix(true,false);
  const world=Matrix.FromArray(camera.matrixWorld.elements);
  const inverse=Matrix.FromArray(camera.projectionMatrixInverse.elements);
  const direction=Vector3.TransformCoordinates(new Vector3(x,y,.5),inverse);
  return new Ray(world.getTranslation(),Vector3.TransformNormal(direction,world).normalize());
}

// Right-handed Y-up inspection controls. Read back the pose each frame so
// presets, keyboard motion and scripted flybys can move both eye and target.
export class InspectionOrbit extends EventTarget {
  target = new Vector3();
  enabled = true;
  enableDamping = false;
  dampingFactor = .05;
  minDistance = 0;
  maxDistance = Infinity;
  maxPolarAngle = Math.PI;
  minPolarAngle = 0;
  yaw = 0;
  pitch = 0;
  pan = new Vector3();
  pointers = new Map();
  events = new AbortController();
  constructor(camera,canvas){
    super();
    this.camera=camera;
    this.canvas=canvas;
    this.touchAction=canvas.style.touchAction;
    canvas.style.touchAction='none';
    const listen=(type,fn)=>canvas.addEventListener(type,fn,{signal:this.events.signal,passive:false});
    listen('contextmenu',event=>{if(this.enabled)event.preventDefault();});
    listen('pointerdown',event=>{
      if(!this.enabled)return;
      canvas.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId,event);
      this.dispatchEvent(new Event('start'));
    });
    listen('pointermove',event=>this.move(event));
    const release=event=>this.pointers.delete(event.pointerId);
    for(const name of ['pointerup','pointercancel','lostpointercapture'])listen(name,release);
    listen('wheel',event=>{
      if(!this.enabled)return;
      event.preventDefault();
      this.dispatchEvent(new Event('start'));
      this.update(Math.exp(.001*event.deltaY*([1,16,canvas.clientHeight][event.deltaMode]??1)));
    });
  }
  getDistance(){
    const p=this.camera.position,t=this.target;
    return Math.hypot(p.x-t.x,p.y-t.y,p.z-t.z);
  }
  move(event){
    const prev=this.pointers.get(event.pointerId);
    if(!this.enabled||!prev)return;
    this.pointers.set(event.pointerId,event);
    let dx=event.clientX-prev.clientX,dy=event.clientY-prev.clientY,zoom=1;
    const h=Math.max(1,this.canvas.clientHeight);
    if(this.pointers.size===2){
      const other=[...this.pointers.values()].find(p=>p!==event);
      const distance=p=>Math.max(1,Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY));
      zoom=distance(prev)/distance(event);
      dx*=.5;dy*=.5;
    }else if(prev.button===1){
      this.update(Math.exp(.01*dy));return;
    }else if(prev.button===0&&!event.ctrlKey&&!event.shiftKey&&!event.metaKey){
      this.yaw-=2*Math.PI*dx/h;
      this.pitch-=2*Math.PI*dy/h;
      this.update();return;
    }
    const m=this.camera.matrixWorld.elements;
    const units=2*this.getDistance()*Math.tan(this.camera.fov*Math.PI/360)/h;
    this.pan.addInPlaceFromFloats((dy*m[4]-dx*m[0])*units,(dy*m[5]-dx*m[1])*units,(dy*m[6]-dx*m[2])*units);
    this.update(zoom);
  }
  update(zoom=1){
    if(!this.enabled)return;
    const p=this.camera.position,t=this.target,r=this.getDistance()||1e-6;
    const k=this.enableDamping?this.dampingFactor:1;
    const yaw=Math.atan2(p.x-t.x,p.z-t.z)+k*this.yaw;
    const polar=Clamp(Math.acos(Clamp((p.y-t.y)/r,-1,1))+k*this.pitch,Math.max(1e-6,this.minPolarAngle),Math.min(Math.PI-1e-6,this.maxPolarAngle));
    const radius=Clamp(r*zoom,this.minDistance,this.maxDistance);
    this.pan.scaleAndAddToRef(k,t);
    const planar=radius*Math.sin(polar);
    p.set(t.x+planar*Math.sin(yaw),t.y+radius*Math.cos(polar),t.z+planar*Math.cos(yaw));
    this.camera.lookAt(t.x,t.y,t.z);
    this.camera.updateMatrixWorld();
    this.yaw*=1-k;this.pitch*=1-k;this.pan.scaleInPlace(1-k);
    this.lastPosition??=new Vector3(Infinity,Infinity,Infinity);
    this.lastTarget??=new Vector3(Infinity,Infinity,Infinity);
    if(Vector3.DistanceSquared(p,this.lastPosition)>1e-16||Vector3.DistanceSquared(t,this.lastTarget)>1e-16){
      this.lastPosition.copyFrom(p);
      this.lastTarget.copyFrom(t);
      this.dispatchEvent(new Event('change'));
    }
  }
  stop(){
    this.yaw=this.pitch=0;
    this.pan.setAll(0);
  }
  dispose(){
    this.events.abort();
    this.pointers.clear();
    this.canvas.style.touchAction=this.touchAction;
  }
}
