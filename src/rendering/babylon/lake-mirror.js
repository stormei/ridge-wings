import {sceneryOrder} from './forest-order.js';
import {ViewFrustum} from './view-frustum.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Color4} from '@babylonjs/core/Maths/math.color.js';
import {Matrix,Vector3,Vector4} from '@babylonjs/core/Maths/math.vector.js';
import {shareLandscape} from './river-reflection.js';
import {FlightCamera,FlightView} from './camera.js';
import {enlbRegional} from '../../scenery/bjorli/te3-trial.js';

// Mirror the camera across the water plane. Flip camera X to retain positive
// determinant and ordinary backface culling. Replace the GL near plane before
// FlightCamera converts the projection to WebGPU reversed depth.
export function mirrorView(source,level,camera,overscan=1){
 const {world,projection,inverseProjection}=camera;
 world.copyFrom(source.world);
 const m=world.m;
 for(let i=0;i<4;i++)m[i]*=-1;
 for(let i=1;i<16;i+=4)m[i]*=-1;
 m[13]+=2*level;
 world.markAsUpdated();
 world.invertToRef(camera.view);
 world.getTranslationToRef(camera.position);
 camera.forward.set(-m[8],-m[9],-m[10]).normalize();
 world.decompose(undefined,camera.rotation);
 camera.near=source.near;camera.far=source.far;camera.fov=source.fov;
 camera.effectiveFov=source.effectiveFov;camera.orthographic=source.orthographic;
 camera.aspect=source.aspect;
 projection.copyFrom(source.projection);
 const e=projection.m;
 // Leave room around the viewport for ripple distortion and small turns.
 for(const i of [0,1,4,5,8,9,12,13])e[i]/=overscan;
 projection.markAsUpdated();
 projection.invertToRef(inverseProjection);
 // Transform the water plane by transpose(world), then evaluate its
 // homogeneous dot product at the opposite clip corner (no w divide).
 const x=m[1],y=m[5],z=m[9],w=m[13]-level+.03;
 const q=inverseProjection.m,sx=Math.sign(x),sy=Math.sign(y);
 const corner=i=>q[i]*sx+q[i+4]*sy+q[i+8]+q[i+12];
 const dot=x*corner(0)+y*corner(1)+z*corner(2)+w*corner(3);
 if(dot<=.001)return false;
 const scale=2/dot;
 e[2]=x*scale;e[6]=y*scale;e[10]=z*scale+1;e[14]=w*scale;
 projection.markAsUpdated();
 projection.invertToRef(inverseProjection);
 return true;
}

// Retain the original radii, sample order and projection margin. Intersect
// each vertical column with the four clip side planes before querying the
// regional hydro index. The exact projected point test still decides visibility.
const samples=[];
for(let r=12;r<3800;r*=1.36)for(let i=0;i<48;i++){
 const a=i*Math.PI/24;
 samples.push({r,dx:r*Math.sin(a),dz:r*Math.cos(a)});
}
function waterColumns(matrix,top){
 const m=matrix.m,planes=[];
 for(const axis of [0,1])for(const sign of [-1,1]){
  const at=i=>1.08*m[i+3]+sign*m[i+axis];
  planes.push({a:at(0),b:at(4),c:at(8),d:at(12)+1e-6});
 }
 return (x,z)=>{
  let lo=-Infinity,hi=top;
  for(const {a,b,c,d} of planes){
   const q=a*x+c*z+d;
   if(b>0)lo=Math.max(lo,-q/b);
   else if(b<0)hi=Math.min(hi,-q/b);
   else if(q<0)return false;
   if(lo>hi)return false;
  }
  return true;
 };
}

// Score visible sampled water by approximate projected area. A single pass
// serves the dominant elevation. Other lakes retain the sky/ridge fallback.
export function selectLake(source,levelAt){
 return selectWater(source,levelAt)?.level??null;
}
export function selectWater(source,levelAt,riverAt,preferredLake=null,coverage=null){
 if(coverage){coverage.nearest=Infinity;coverage.fraction=0;}
 if(!levelAt)return null;
 if(!source.world)source=new FlightView().sync(source);
 const eye=source.position,m=source.view.multiply(source.projection);
 const scores=new Map(),v=new Vector3();
 const intersects=waterColumns(m,eye.y-.35);
 for(const {r,dx,dz} of samples){
  const x=eye.x+dx,z=eye.z+dz;
  if(!intersects(x,z))continue;
  const lake=levelAt(x,z);
  const y=lake??riverAt?.(x,z);
  if(!Number.isFinite(y)||eye.y-y<.35)continue;
  Vector3.TransformCoordinatesFromFloatsToRef(x,y,z,m,v);
  if(Math.abs(v.x)>1.08||Math.abs(v.y)>1.08||Math.abs(v.z)>1)continue;
  if(coverage)coverage.nearest=Math.min(coverage.nearest,r);
  const h=eye.y-y;
  const score=h*r*r/Math.pow(r*r+h*h,1.5);
  if(coverage?.project){
   // Integrate the log-radius x azimuth cells in solid angle, then
   // apply the perspective Jacobian to estimate viewport occupancy.
   // Include all sampled water in the padded view, even other levels.
   const p=source.projection.m;
   const u=(v.x+p[8])/p[0],w=(v.y+p[9])/p[5];
   coverage.fraction+=score*(Math.log(1.36)*Math.PI/24)*Math.abs(p[0]*p[5])*.25*Math.pow(1+u*u+w*w,1.5);
  }
  // Bucket the sloping river by half metres and use the projected-area
  // weighted mean height of the winning patch as the mirror plane.
  const key=lake==null?'r'+Math.round(y*2):y;
  const hit=scores.get(key)??{level:0,weight:0,river:lake==null};
  hit.level+=score*y;hit.weight+=score;scores.set(key,hit);
 }
 let best=null,weight=0;
 // A small incumbent advantage suppresses frame-to-frame switches across
 // two similarly sized lakes. Keep river weighting unbiased on sloping runs.
 for(const [key,hit] of scores){
  const score=hit.weight*(key===preferredLake?1.16:1);
  if(score<=weight)continue;
  weight=score;best={level:hit.river?hit.level/weight:key,river:hit.river};
 }
 return best;
}

// The shader reprojects the original capture in world space. Keep the
// matrix and plane paired with that image. Near water and changing views
// retain the normal cadence, including a change of the winning river reach.
export function reflectionViewMatches(previous,source,minimum,lensTolerance=0){
 const a=previous.world.m,b=source.world.m,p=source.projection.m;
 if(!(Math.abs(previous.xScale-p[0])<=lensTolerance*Math.abs(p[0])&&
      Math.abs(previous.yScale-p[5])<=lensTolerance*Math.abs(p[5])&&
      Math.abs(previous.shiftX-p[8])<=lensTolerance&&
      Math.abs(previous.shiftY-p[9])<=lensTolerance))return false;
 for(const i of [0,4,8])if(a[i]*b[i]+a[i+1]*b[i+1]+a[i+2]*b[i+2]<minimum)return false;
 return true;
}

const mirrorOverscan=1.16;
// At unit view depth a perspective ray is right*u + up*v - back.
// Maximise its downward component over the overscanned rectangle. The
// nearest possible water depth is height divided by this component.
function downwardExtent(m,lens){
 return m[9]+(mirrorOverscan+Math.abs(lens.shiftX))*Math.abs(m[1]/lens.xScale)
            +(mirrorOverscan+Math.abs(lens.shiftY))*Math.abs(m[5]/lens.yScale);
}

// Reprojection already follows camera rotation. Estimate residual parallax
// at the nearest water depth in either view, including off-axis lenses.
// Never advance the reference pose/time until a new capture is scheduled.
export function reuseFlatCapture(previous,selected,source,now,size){
 if(!previous||previous.river||!selected||selected.river||selected.level!==previous.level||
    source.orthographic||now<previous.time||now-previous.time>=160||
    !reflectionViewMatches(previous,source,.99996))return false;
 const a=previous.world.m,b=source.world.m;
 const height=Math.min(a[13],b[13])-selected.level;
 if(!(height>=450))return false;
 const down=Math.max(downwardExtent(a,previous),downwardExtent(b,previous));
 if(!(down>0))return false;
 const focal=Math.max(size.width*Math.abs(previous.xScale),size.height*Math.abs(previous.yScale))/(2*mirrorOverscan);
 const limit=Math.min(6,1.5*height/(down*focal));
 return (a[12]-b[12])**2+(a[13]-b[13])**2+(a[14]-b[14])**2<limit*limit;
}

export function reuseRiverCapture(previous,selected,nearest,source,now){
 if(!previous||!selected?.river||nearest<180||now-previous.time>=200||
    Math.abs(previous.level-selected.level)>.2)return false;
 const a=previous.world.m??previous.world.elements,b=source.world?.m??source.matrixWorld.elements;
 const p=source.projection?.m??source.projectionMatrix.elements;
 if(p[0]!==previous.xScale||p[5]!==previous.yScale)return false;
 // Test all three basis vectors so a bank also invalidates history.
 for(const i of [0,4,8])if(a[i]*b[i]+a[i+1]*b[i+1]+a[i+2]*b[i+2]<.99965)return false;
 const limit=Math.min(previous.nearest,nearest)*.015/Math.max(1,Math.abs(p[5]));
 return (a[12]-b[12])**2+(a[13]-b[13])**2+(a[14]-b[14])**2<limit*limit;
}

// Sparse reaches stay in the original world-space projection. Budget
// translation in mirror texels at the closest sampled depth. Restrict
// vertical motion and level error more tightly than horizontal travel
// because a plane offset displaces the reflected eye by twice as much.
// The sample grid estimates occupancy only. It never culls a water draw.
export function reuseSparseCapture(previous,selected,coverage,source,now,size,conflict){
 if(!selected||selected.river!==previous.river||source.orthographic||previous.orthographic||
    now<previous.time||now-previous.time>=(conflict?200:180)||
    !(Math.max(previous.fraction,coverage.fraction)<=.015)||
    !reflectionViewMatches(previous,source,.99965))return false;
 const nearest=Math.min(previous.nearest,coverage.nearest);
 if(!(nearest>=180&&Number.isFinite(nearest)))return false;
 const plane=Math.abs(previous.level-selected.level);
 if(plane>(selected.river ? .35 : 0))return false;
 const a=previous.world.m,b=source.world.m;
 const focal=Math.max(size.width*Math.abs(previous.xScale),size.height*Math.abs(previous.yScale))/(2*mirrorOverscan);
 const vertical=Math.abs(a[13]-b[13])+2*plane;
 const delta2=(a[12]-b[12])**2+vertical**2+(a[14]-b[14])**2;
 const limit=Math.min(6,(conflict?7:6)*nearest/focal);
 return vertical*focal<=2*nearest&&delta2<limit*limit;
}

// Allocate once at startup. Limit both axes for Retina canvases and retain
// the original aspect ratio and render-pass budget.
export function mirrorSize(width){
 const step=Math.max(10,Math.min(16,Math.round((width||1200)/100)));
 return {width:step*64,height:step*40};
}
// Terrain vertices are in regional coordinates with only a vertical
// translation. Test the most positive corner against each oblique plane.
// Stale bounds during a streaming update must never hide a reflected tile.
export function mirrorTileVisible(planes,geometry,height){
 const box=geometry.boundingBox,version=geometry.userData?.terrainBoundsVersion;
 if(!box||version==null||version!==geometry.attributes.position.version)return true;
 const {min,max}=box;
 for(const {normal:{x,y,z},d} of planes){
  const far=x*(x>=0?max.x:min.x)+y*((y>=0?max.y:min.y)+height)+z*(z>=0?max.z:min.z)+d;
  if(far< -1)return false;
 }
 return true;
}

export function createLakeMirror(renderer,water,field,input,detail=false){
 const {scene}=renderer;
 const size=detail?mirrorSize(renderer.domElement?.width):{width:800,height:500};
 const target=new RenderTargetTexture('ENLB lake reflection',size,scene,
  {samples:1,type:Constants.TEXTURETYPE_HALF_FLOAT,generateMipMaps:true});
 target.gammaSpace=false;
 target.clearColor=new Color4(.31,.44,.55,1);
 target.wrapU=target.wrapV=Constants.TEXTURE_CLAMP_ADDRESSMODE;
 target.renderParticles=false;
 // Match the outdoor cube. Opaque terrain can reject the sky at reverse
 // depth zero. Reflected clouds stay in the transparent pass.
 target.setRenderingOrder(0,sceneryOrder(field.sky));
 target.renderList=[];
 const camera=target.activeCamera=new FlightCamera(scene);
 const view=new FlightView(),fallback=new FlightView(),frustum=new ViewFrustum();
 const projected=Matrix.Identity(),control=new Vector4(),draws=[];
 const reuse=detail&&new URLSearchParams(globalThis.location?.search).get('m75')!=='0';
 const flatReuse=reuse&&new URLSearchParams(globalThis.location?.search).get('flatReuse')!=='0';
 const flow=reuse&&new URLSearchParams(globalThis.location?.search).get('gpuFlow')==='1';
 const forecast=flow&&enlbRegional()&&new URLSearchParams(globalThis.location?.search).get('mirrorSchedule')!=='0';
 const coverage={project:flow},history={world:Matrix.Identity()};
 let last=-Infinity,plane=null,checks=0,valid=false;
 const previousEye=new Vector3();
 const stats={...size,passes:0,filterDeferrals:0,reused:0,flatReused:0,culledTiles:0,draws:0,level:null,trees:0,terrain:0};
 if(flow)Object.assign(stats,{flow:true,sparseReused:0,conflictReused:0,conflictPasses:0});
 water.setTexture('landscapeMap',target).setMatrix('landscapeClip',projected).setVector4('landscapePlane',control);
 shareLandscape(scene,{target,projected,control});
 const pass={
  active:false,view,draws,target,stats,
  begin(snapshot){
   pass.active=false;
   const now=performance.now();
   if(!input||!field||scene.mePass?.refresh)return;
   const source=snapshot?.source===input?snapshot:fallback.sync(input);
   const eye=source.position;
   const travel=Vector3.DistanceSquared(eye,previousEye);
   const cut=travel>=10000||!reflectionViewMatches(history,source,.94,.05);
   if(!cut&&now-last<80){
    // The next nominal 60 Hz submission can include a reflection.
    // Reserve only a moving, warm view. Never advance the capture time
    // or alter visibility, resolution, or projection to make it fit.
    if(forecast&&valid&&now-last>=80-1000/60&&
       (travel>=.25||!reflectionViewMatches(history,source,.99996))){
     scene.flightBudget?.reserveWater?.();
    }
    return;
   }
   if(travel<.25&&now-last<240&&reflectionViewMatches(history,source,.99996))return;
   const selected=selectWater(source,pass.levelAt,pass.riverAt,detail&&!stats.river?plane:null,coverage);
   if(flow&&!cut&&valid){
    const sun=field.solar,budget=scene.flightBudget;
    valid=history.revision===renderer.materials?.terrain?.revision&&
     (!sun||(sun.x-history.x)**2+(sun.y-history.y)**2+(sun.z-history.z)**2<1e-6&&
      Math.abs(sun.w-history.strength)<.01);
    if(valid&&reuseSparseCapture(history,selected,coverage,source,now,size,false)){
     stats.sparseReused++;
     return;
    }
    if(valid&&budget?.waterConflict&&reuseSparseCapture(history,selected,coverage,source,now,size,true)){
     stats.conflictReused++;
     budget.yieldWater();
     return;
    }
   }
   if(!cut&&valid&&!history.river&&reuseFlatCapture(history,selected,source,now,size)){
    stats.flatReused++;
    return;
   }
   if(!cut&&valid&&history.river&&reflectionViewMatches(history,source,.99965)&&reuseRiverCapture(history,selected,coverage.nearest,source,now)){
    stats.reused++;
    return;
   }
   valid=false;
   previousEye.copyFrom(eye);
   history.world.copyFrom(source.world);
   const p=source.projection.m;
   history.xScale=p[0];history.yScale=p[5];history.shiftX=p[8];history.shiftY=p[9];
   last=now;
   plane=selected?.level??null;
   stats.river=!!selected?.river;
   draws.length=0;
   control.set(plane??0,0,stats.river?1:0,0);
   if(plane!=null&&mirrorView(source,plane,view,mirrorOverscan)){
    pass.active=true;
    // The oblique near plane clips at level - 0.03 m. Keep another
    // metre for floating-point error at long range.
    view.mirrorMinY=plane-1.03;
    camera.syncView(view);
    frustum.update(view);
    projected.copyFrom(frustum.clip);
    draws.push(field.sky,field.reflected);
    control.y=1;
    if(stats.river?reuse:flatReuse&&!source.orthographic){
     history.river=stats.river;
     history.time=now;history.level=plane;history.nearest=coverage.nearest;
     if(flow){
      if(scene.flightBudget?.waterConflict)stats.conflictPasses++;
      history.revision=renderer.materials?.terrain?.revision;
      history.fraction=coverage.fraction;
      history.orthographic=source.orthographic;
      const sun=field.solar;
      if(sun){history.x=sun.x;history.y=sun.y;history.z=sun.z;history.strength=sun.w;}
     }
     valid=true;
    }
   }
   stats.level=plane;
   water.setMatrix('landscapeClip',projected).setVector4('landscapePlane',control);
   if(!pass.active&&++checks%5===1)report();
  },
  includes(object){
   if(!object.material.userData?.clipMin)return false;
   if(!object.worldSphere)return !object.frustumCulled||frustum.intersectsObject(object);
   if(!frustum.intersectsSphere(object.worldSphere))return false;
   if(!object.world||mirrorTileVisible(frustum.planes,object.geometry,object.world.m[13]))return true;
   stats.culledTiles++;
   return false;
  },
  submit(){
   if(!pass.active)return;
   // Observed push/splice across zero invalidate lighting on every scene
   // mesh. This offscreen list never changes light membership.
   const list=target.renderList;
   for(let i=0;i<draws.length;i++)list[i]=draws[i];
   list.length=draws.length;
   if(scene.flightGraph)scene.flightGraph.enqueue(target,'water');
   else scene.customRenderTargets.push(target);
   stats.passes++;report();
  },
  end(){
   if(!pass.active)return;
   const index=scene.customRenderTargets.indexOf(target);
   if(index>=0)scene.customRenderTargets.splice(index,1);
   target.renderList.length=0;draws.length=0;
  },
  dispose(){shareLandscape(scene,null);pass.end();target.dispose();camera.dispose();renderer.lakeMirror=null;}
 };
 function report(){
  stats.draws=draws.length;
  stats.trees=draws.filter(m=>m.name.startsWith('Forest LOD ')).length;
  stats.terrain=Math.max(0,stats.draws-2-stats.trees);
  if(renderer.domElement)renderer.domElement.dataset.lakeMirror=JSON.stringify(stats);
 }
 renderer.lakeMirror=pass;
 return pass;
}
