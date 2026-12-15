import {airframeMask} from './as33-lighting.js';
import {skyForScene} from './sky.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {installFlightOutput} from './flight-output.js';
import {createMePass} from './as33-pass.js';
import {SceneInstrumentation} from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import {WebGPUEngine} from '@babylonjs/core/Engines/webgpuEngine.js';
import {Scene} from '@babylonjs/core/scene.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {MultiMaterial} from '@babylonjs/core/Materials/multiMaterial.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {Matrix,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {Color,Frustum,Matrix4,Quaternion,Sphere,Vector3 as Point} from 'three';
import {FlightCamera} from './camera.js';
import {createGeometryLibrary} from './geometry.js';
import {createMaterialLibrary} from './materials.js';

const requirements='WebGPU is required. Open this page via HTTPS or localhost in a WebGPU-capable browser with hardware acceleration enabled.';

export async function createFlightRenderer({canvas=document.createElement('canvas'), antialias=true}={}) {
  if (!globalThis.navigator?.gpu) throw new Error(requirements);
  const engine=new WebGPUEngine(canvas,{
    antialias, powerPreference:'high-performance', stencil:true, adaptToDeviceRatio:false,
    useHighPrecisionMatrix:true, enableAllFeatures:false, deviceDescriptor:{requiredFeatures:['timestamp-query']},
  });
  try {
    await engine.initAsync();
    engine.useReverseDepthBuffer=true;
    canvas.dataset.renderer='webgpu';
    canvas.dataset.engine='babylon';
    return new FlightRenderer(engine,canvas,antialias);
  } catch(error) {
    engine.dispose();
    throw new Error(requirements+' '+(error?.message||error), {cause:error});
  }
}

// The JSBSim integration, rig animation, controls, ray casting and streamers
// author a CPU graph. Babylon owns all GPU resources and submits the frame.
// Object identity survives visibility, LOD, camera and material changes.
class FlightRenderer {
  constructor(engine,canvas,antialias) {
    this.engine=engine;
    this.domElement=canvas;
    const scene=this.scene=new Scene(engine);
    scene.useRightHandedSystem=true;
    this.instrumentation=new SceneInstrumentation(scene);
    scene.skipPointerMovePicking=true;
    scene.autoClear=true;
    scene.clearColor.set(.53,.71,.84,1);
    this.camera=scene.activeCamera=new FlightCamera(scene);
    this.sun=new DirectionalLight('Sun',new Vector3(.5,-.8,.3).normalize(),scene);
    this.sun.intensity=2.5;
    this.fill=new HemisphericLight('Skylight',Vector3.Up(),scene);
    this.fill.groundColor=new Color3(.47,.43,.38);
    this.fill.intensity=1.45;
    this.geometry=createGeometryLibrary(scene);
    this.materials=createMaterialLibrary(scene);
    installFlightOutput(this.camera,this.materials.processing,antialias);
    this.entries=new Map();
    this.overrides=new WeakMap();
    this.frame=0;
    this.pixelRatio=1;

    this.casters=new WeakSet();
    this.shadowBounds=new Sphere();
    this.shadowDraws=[];
    const caps=engine.getCaps();
    this.capabilities={getMaxAnisotropy:()=>caps.maxAnisotropy||1,maxTextureSize:caps.maxTextureSize};
    const render={calls:0,triangles:0};
    this.info={render,memory:{textures:0,geometries:0},reset(){render.calls=render.triangles=0;}};
    this.frustum=new Frustum();
    this.clip=new Matrix4();
    this.sprite=new Matrix4();
    this.rotation=new Quaternion();
    this.scale=new Point();
    this.position=new Point();
    this.viewRotation=new Quaternion();
    this.colour=new Color();
    this.loop=null;
  }

  get toneMappingExposure() { return this.materials.processing.exposure; }
  set toneMappingExposure(value) { this.materials.processing.exposure=value; }
  setPixelRatio(ratio) { this.pixelRatio=ratio; }
  getPixelRatio() { return this.pixelRatio; }
  getSize(target) { return target.set(this.width,this.height); }
  getDrawingBufferSize(target) { return target.set(this.domElement.width,this.domElement.height); }
  setSize(w,h,style=true) {
    this.width=w;this.height=h;
    if(style)Object.assign(this.domElement.style,{width:w+'px',height:h+'px'});
    this.engine.setSize(Math.max(1,Math.round(w*this.pixelRatio)),Math.max(1,Math.round(h*this.pixelRatio)));
  }
  setClearColor(colour,alpha=1) {
    this.colour.set(colour).convertLinearToSRGB();
    this.scene.clearColor.set(this.colour.r,this.colour.g,this.colour.b,alpha);
  }
  setAnimationLoop(callback) {
    if (this.loop)this.engine.stopRenderLoop(this.loop);
    this.loop=callback?()=>callback(performance.now()):null;
    if (this.loop)this.engine.runRenderLoop(this.loop);
  }
  materialFor(source,object) {
    return this.overrides.get(source)??this.materials.get(source,object);
  }
  setForeground(object) {
    this.mePass?.dispose();
    this.mePass=object&&createMePass(this.scene,object,this.aircraftLights);
    this.foreground=object;
    this.casters=new WeakSet();
    this.hasCasters=false;
    object?.traverse(part=>{
      if(part.isMesh&&part.userData.foregroundCastsShadow){
        this.casters.add(part);
        this.hasCasters=true;
      }
    });
  }

  // A local light volume keeps the airframe and panel shadows sharp even
  // with an 80 km far plane. Follow the existing flight camera's seat mode.
  prepareShadows(camera) {
    if(!this.foreground?.visible||!this.foreground.parent||!this.hasCasters)return null;
    if(!this.shadows) {
      this.shadows=new ShadowGenerator(2048,this.sun);
      this.shadows.usePercentageCloserFiltering=true;
      this.shadows.filteringQuality=ShadowGenerator.QUALITY_MEDIUM;
    }
    const cabin=camera.near<.05;
    const center=cabin?camera.position:this.foreground.position;
    const {sun,shadows}=this;
    const light=this.mePass?.state.sun;
    if(light){
      // Sync the aircraft-fixed rectangular frustum, including its offset
      // towards the footwell. The pilot's viewing direction can rotate.
      const {camera:box,bias,intensity}=light.shadow;
      const p=light.position;
      sun.position.set(p.x,p.y,p.z);
      sun.shadowFrustumSize=0;
      sun.autoUpdateExtends=false;
      sun.shadowOrthoScale=0;
      sun.orthoLeft=box.left;sun.orthoRight=box.right;
      sun.orthoBottom=box.bottom;sun.orthoTop=box.top;
      sun.shadowMinZ=box.near;sun.shadowMaxZ=box.far;
      // Match the half-Z writer used by the cockpit skylight.
      shadows.bias=-2*bias;
      shadows.normalBias=0;
      shadows.darkness=1-intensity;
      this.shadowDraws.length=0;
      return this.shadowDraws;
    }
    shadows.darkness=.14;
    const d=sun.direction;
    sun.position.set(center.x-24*d.x,center.y-24*d.y,center.z-24*d.z);
    sun.shadowFrustumSize=cabin?3.1:22;
    sun.shadowMinZ=12;
    sun.shadowMaxZ=36;
    shadows.bias=cabin?.000012:.00055;
    shadows.normalBias=cabin?.00016:.007;
    this.shadowDraws.length=0;
    return this.shadowDraws;
  }

  shadowMask(object,camera) {
    if(!this.shadowList||!this.casters.has(object.batchSource??object))return 0;
    if(!object.geometry.boundingSphere)object.geometry.computeBoundingSphere();
    const bounds=this.shadowBounds.copy(object.geometry.boundingSphere).applyMatrix4(object.matrixWorld);
    const lighting=this.mePass?.state.lighting;
    if(lighting)return lighting.casters(bounds);
    // Sub-texel panel detail is already represented by the baked contact
    // atlas. Only parts near the pilot project into the close shadow volume.
    if(camera.near<.05)return bounds.radius>.008&&bounds.center.distanceTo(camera.position)<2.5+bounds.radius;
    return bounds.radius>.095;
  }

  updatePassList(target,draws) {
    // Babylon observes the empty/non-empty transition on renderList. Avoid
    // invalidating every material's light defines every frame.
    const list=target.renderList;
    if(!list.length||!draws.length){
      if(list.length!==draws.length)list.splice(0,list.length,...draws);
      return;
    }
    for(let i=0;i<draws.length;i++)list[i]=draws[i];
    list.length=draws.length;
  }

  createMotorMirror(model,face) {
    const {scene}=this;
    const target=new RenderTargetTexture('AS 33 Me motor mirror',{width:320,height:460},scene,{samples:4,type:Constants.TEXTURETYPE_HALF_FLOAT});
    target.gammaSpace=false;
    const camera=target.activeCamera=new FlightCamera(scene);
    camera.name='Motor mirror camera';
    target.refreshRate=RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    target.clearColor=new Color4(.65,.76,.84,1);
    target.renderParticles=false;
    scene.customRenderTargets.push(target);
    const material=this.materials.get(face.material,face);
    material.albedoTexture=target;
    this.overrides.set(face.material,material);
    // Reuse the aircraft's GPU buffers. The active list excludes the mirror
    // itself and its sampler, avoiding a texture feedback loop.
    const parts=new WeakSet(),frustum=new Frustum(),clip=new Matrix4();
    model.traverse(o=>{if(o.isMesh&&o.material!==face.material)parts.add(o);});
    const pass={parts,frustum,target,draws:[]};
    let backdrop;
    return {
      update:source=>{
        camera.sync(source);
        frustum.setFromProjectionMatrix(clip.multiplyMatrices(source.projectionMatrix,source.matrixWorldInverse));
        pass.draws.length=0;
        const sky=skyForScene(scene);
        if(sky&&scene.mePass){
          backdrop??=sky.createBackdrop(scene.mePass.outdoor);
          pass.draws.push(backdrop);
        }
        target.resetRefreshCounter();
        this.mirror=pass;
      },
      dispose:()=>{
        if(this.disposed)return;
        if(this.mirror===pass)this.mirror=null;
        backdrop?.material.dispose();
        backdrop?.dispose();
        this.overrides.delete(face.material);
        material.albedoTexture=null;
        camera.dispose();
        target.dispose();
      }
    };
  }
  syncMaterial(entry,object) {
    const source=object.material;
    if(!Array.isArray(source))return this.materialFor(source,object);
    if(!entry.multi)entry.multi=new MultiMaterial(object.name,this.scene);
    const list=entry.multi.subMaterials;
    for(let i=0;i<source.length;i++) {
      const material=this.materialFor(source[i],object);
      if(list[i]!==material)list[i]=material;
    }
    list.length=source.length;
    return entry.multi;
  }
  world(object,camera) {
    if(!object.isSprite)return object.matrixWorld;
    const {position,scale,rotation,sprite}=this;
    object.matrixWorld.decompose(position,rotation,scale);
    if(object.material.sizeAttenuation===false&&camera.isPerspectiveCamera) {
      scale.multiplyScalar(-position.clone().applyMatrix4(camera.matrixWorldInverse).z);
    }
    sprite.makeRotationZ(object.material.rotation||0);
    sprite.setPosition(0,0,0);
    const x=(.5-object.center.x)*scale.x,y=(.5-object.center.y)*scale.y;
    const offset=new Point(x,y,0).applyMatrix4(sprite).applyQuaternion(this.viewRotation);
    rotation.setFromRotationMatrix(sprite).premultiply(this.viewRotation);
    return sprite.compose(position.add(offset),rotation,scale);
  }
  syncObject(object,root,sourceCamera) {
    if(!object.geometry||!object.material||!object.layers.test(sourceCamera.layers))return;
    if(object.material.visible===false||object.material.colorWrite===false||object.count===0)return;
    const visible=!object.frustumCulled||object.isSprite||object.isInstancedMesh||this.frustum.intersectsObject(object);
    const probeTerrain=this.mePass?.state.refresh&&object.material.userData?.clipMin&&object.userData.compactTerrain;
    const reflected=this.mirror&&this.mirror.parts.has(object.batchSource??object)&&this.mirror.frustum.intersectsObject(object);
    const casts=this.shadowMask(object,sourceCamera);
    const part=object.batchSource??object;
    const optics=this.mePass?.state;
    if(!visible&&!probeTerrain&&!reflected&&!casts&&!(optics?.capture&&optics.interior.has(part)))return;
    let entry=this.entries.get(object);
    if(!entry) {
      const mesh=new Mesh(object.name||object.geometry.name||object.type,this.scene);
      mesh.isPickable=false;
      mesh.alwaysSelectAsActiveMesh=true;
      mesh.isVisible=false;
      entry={mesh,matrix:Matrix.Identity(),lastSeen:0};
      this.entries.set(object,entry);
    }
    const {mesh,matrix}=entry;
    const material=this.syncMaterial(entry,object);
    if(!material)return;
    // Only the terrain index compactor mutates the CPU geometry for a view.
    // Other legacy render callbacks deal with GPU-specific offscreen passes.
    const compact=object.userData.compactTerrain;
    // Use the second terrain index range for all six cube directions.
    // Only the outdoor refresh frame incurs this draw, including the mirror.
    if(probeTerrain){
      const rear=entry.rear??=new Mesh('Outdoor terrain',this.scene);
      rear.layerMask=0x10000000;
      rear.alwaysSelectAsActiveMesh=true;
      rear.isPickable=false;
      object.onBeforeRender(this,root,this.mePass.state.cubeView,object.geometry,object.material);
      try{
        if(this.geometry.sync(rear,object)){
          rear.material=material;
          rear.freezeWorldMatrix(Matrix.FromArray(object.matrixWorld.elements));
          this.mePass.state.ground.push(rear);
        }
      }finally{object.onAfterRender();}
    }
    if(compact)object.onBeforeRender(this,root,sourceCamera,object.geometry,object.material);
    try {
      if(!this.geometry.sync(mesh,object))return;
    } finally {
      if(compact)object.onAfterRender();
    }
    if(mesh.material!==material)mesh.material=material;
    mesh.alphaIndex=object.renderOrder;
    mesh.receiveShadows=object.receiveShadow;
    // Refreezing an unchanged world matrix also recomputes every thin
    // instance bound. Static scenery already has a valid frozen transform.
    const elements=this.world(object,sourceCamera).elements;
    if(!mesh.isWorldMatrixFrozen||!matrix.equalsToFloats(...elements)) {
      Matrix.FromArrayToRef(elements,0,matrix);
      mesh.freezeWorldMatrix(matrix);
    }
    // An explicit render list bypasses the secondary camera's layer test.
    mesh.layerMask=(visible?this.scene.defaultRenderableLayerMask:0x10000000)|
      (optics?.lighting&&optics.foreground.has(part)?airframeMask:0);
    this.mePass?.add(mesh,part);
    if(casts)optics?.lighting?.setCaster(mesh,object.material,this.shadows.getShadowMap());
    if(casts&1)this.shadowList.push(mesh);
    if(casts&2)optics.lighting.draws.push(mesh);
    if(reflected)this.mirror.draws.push(mesh);
    mesh.isVisible=true;
    entry.lastSeen=this.frame;
  }
  render(root,sourceCamera) {
    if(this.disposed)return;
    ++this.frame;
    root.updateMatrixWorld();
    this.camera.sync(sourceCamera);
    this.sky?.prepareFrame?.(sourceCamera);
    sourceCamera.getWorldQuaternion(this.viewRotation);
    this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(sourceCamera.projectionMatrix,sourceCamera.matrixWorldInverse));
    if(root.background?.isColor)this.setClearColor(root.background);
    if(root.fog?.isFogExp2&&!this.sky) {
      this.scene.fogMode=Scene.FOGMODE_EXP2;
      this.scene.fogDensity=root.fog.density;
      this.scene.fogColor.copyFrom(root.fog.color).toGammaSpaceToRef(this.scene.fogColor);
    }
    this.shadowList=this.prepareShadows(sourceCamera);
    this.mePass?.begin(sourceCamera);
    root.traverseVisible(object=>this.syncObject(object,root,sourceCamera));
    if(this.mirror)this.updatePassList(this.mirror.target,this.mirror.draws);
    this.mirror=null;
    const panel=this.mePass?.state.lighting;
    if(panel)this.updatePassList(panel.target,panel.draws);
    if(this.shadows)this.updatePassList(this.shadows.getShadowMap(),this.shadowList??[]);
    for(const [object,entry] of this.entries) {
      if(entry.lastSeen===this.frame)continue;
      entry.mesh.isVisible=false;
      // Keep briefly occluded meshes, release replaced terrain and LODs.
      if(!object.parent||this.frame-entry.lastSeen>180) {
        entry.rear?.dispose();
        entry.mesh.dispose();
        entry.multi?.dispose();
        this.entries.delete(object);
      }
    }
    const {engine,scene,info}=this;
    if(!this.loop)engine.beginFrame();
    try {
      this.mePass?.prepare();
      if(panel&&this.shadowList)panel.schedule(this.shadows.getShadowMap());
      scene.render(false);
      info.render.calls=this.instrumentation.drawCallsCounter.current;
      info.render.triangles=Math.round(scene.getActiveIndices()/3);
      info.memory.geometries=scene.geometries.length;
      info.memory.textures=scene.textures.length;
    } finally {
      panel?.finish();
      this.mePass?.end();
      if(!this.loop)engine.endFrame();
    }
  }
  dispose() {
    if(this.disposed)return;
    this.disposed=true;
    this.setAnimationLoop(null);
    this.mePass?.dispose();
    this.instrumentation.dispose();
    this.shadows?.dispose();
    this.materials.dispose();
    this.geometry.dispose?.();
    this.entries.clear();
    this.scene.dispose();
    this.engine.dispose();
  }
}
