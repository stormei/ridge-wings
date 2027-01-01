import {bjorliTrial} from './bjorli10.js';
import {createFlightGpu} from './flight-gpu.js';
import {createFlightRenderGraph} from './flight-render-graph.js';
import {createSceneryVisibility} from './scenery-visibility.js';
import {createAirfieldLayer} from './airfield.js';
import {GroundPart} from '../../scenery/airfield/ground.js';
import {flightPolicy} from './flight-policy.js';
import {createForestLayer} from './forest.js';
import {createArrivalPreparation} from './arrival-preparation.js';
import {withFlightEngine} from './flight-engine.js';
import {updatePassList} from './as33-depth.js';
import {airfieldClusters,airfieldSample,largeAirfieldMaps,approachingView,retainAirfieldMesh} from './airfield-sample.js';
import {createBindGroupBudget} from './bind-group-budget.js';
import {createFlightFrameBudget} from './flight-frame-budget.js';
import {createFoundationDiagnostics} from './foundation-diagnostics.js';
import {createFlightPassProfile,createSyncProfile} from './flight-pass-profile.js';
import {createFlightPipelines} from './flight-pipelines.js';
import {createSceneryShadows} from './scenery-shadows.js';
import {atmosphereTier} from './atmosphere-profile.js';
import {airframeMask} from './as33-lighting.js';
import {skyForScene} from './sky.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {installFlightOutput} from './flight-output.js';
import {createSunOptics} from './sun-optics.js';
import {createMePass,reflectionReady} from './as33-pass.js';
import {SceneInstrumentation} from '@babylonjs/core/Instrumentation/sceneInstrumentation.js';
import {ShadowGenerator} from '@babylonjs/core/Lights/Shadows/shadowGenerator.js';
import {Scene} from '@babylonjs/core/scene.js';
import {DirectionalLight} from '@babylonjs/core/Lights/directionalLight.js';
import {HemisphericLight} from '@babylonjs/core/Lights/hemisphericLight.js';
import {Mesh} from '@babylonjs/core/Meshes/mesh.js';
import {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color.js';
import {syncWaterVisibility} from './water-geometry.js';
import {WorldSphere,ViewFrustum} from './view-frustum.js';
import {FlightView,FlightCamera} from './camera.js';
import {createMeSubmission,syncAircraftPose} from './me-submission.js';
import {meBatchKey,createRigidFittings} from './me-rigid.js';
import {createNativePanel} from './me-panel.js';
import {createDeck,readMeDeck} from './me-deck.js';
import {createForestVisibility} from './forest-visibility.js';
import {createGeometryLibrary} from './geometry.js';
import {bindMaterialSlots,createMaterialLibrary} from './materials.js';

export async function createFlightRenderer({canvas=document.createElement('canvas'), antialias=true, aircraft=null}={}) {
  const policy=flightPolicy(aircraft,new URLSearchParams(globalThis.location?.search));
  return withFlightEngine(canvas,policy,engine=>new FlightRenderer(engine,canvas,antialias,policy,aircraft));
}

// The two airframe depth passes reuse draw commands across frames. Colour
// textures, terrain index ranges and the reflection captures change much
// more often. Switch only at whole pass boundaries, never mid-encoder.
export function cacheShadowDraws(engine,map){
  let previous;
  map.onBeforeBindObservable.add(()=>{
    previous=engine.compatibilityMode;
    engine.compatibilityMode=false;
  });
  map.onAfterUnbindObservable.add(()=>{engine.compatibilityMode=previous;});
}

// A long wing, fuselage or canopy can surround the mirror camera with
// its bounding sphere while missing the narrow view entirely. Test the
// outermost corner against each plane in part space. Animated surfaces
// keep the existing conservative sphere test.
export function rigidInView(object,frustum){
  const g=object.geometry;
  if(!object.isMesh||object.isSkinnedMesh||object.isInstancedMesh||object.morphTargetInfluences||
     Array.isArray(object.material)||object.material.userData?.wingFlex||object.material.displacementMap||
     g.attributes.position.version||!g.boundingSphere||g.boundingSphere.radius<.05)return true;
  if(!g.boundingBox)g.computeBoundingBox();
  const {min,max}=g.boundingBox,m=object.matrixWorld.elements;
  for(const plane of frustum.planes){
    const {x,y,z}=plane.normal;
    const a=x*m[0]+y*m[1]+z*m[2],b=x*m[4]+y*m[5]+z*m[6],c=x*m[8]+y*m[9]+z*m[10];
    const d=x*m[12]+y*m[13]+z*m[14]+(plane.d??plane.constant);
    if(d+a*(a<0?min.x:max.x)+b*(b<0?min.y:max.y)+c*(c<0?min.z:max.z)<-.02)return false;
  }
  return true;
}

// A part is tested against the eye, mirror and two lights in one visit.
// Share only the world sphere, never a visibility result. Skinned and
// instanced meshes can have their own bounds distinct from the geometry.
export function aircraftInView(object,frustum,bounds){
  const intersects=object.boundingSphere===undefined
    ?frustum.intersectsSphere(bounds):frustum.intersectsObject(object);
  return intersects&&rigidInView(object,frustum);
}

function sameTransform(pose,world){
  if(!pose)return false;
  for(let i=0;i<16;i++)if(pose[i]!==world[i])return false;
  return true;
}

// The JSBSim integration, rig animation, controls, ray casting and streamers
// author a CPU graph. Babylon owns all GPU resources and submits the frame.
// Object identity survives visibility, LOD, camera and material changes.
class FlightRenderer {
  constructor(engine,canvas,antialias,policy,aircraft) {
    this.engine=engine;
    this.bindGroupBudget=createBindGroupBudget(engine);
    this.pipelines=createFlightPipelines(engine,canvas,policy.prewarm);
    this.domElement=canvas;
    this.bundleMode=canvas.dataset.renderBundles;
    const options=new URLSearchParams(globalThis.location?.search);
    if(options.get('b10trace')==='1')canvas.b10trace=[];
    const gpuProfile=options.get('passprofile')==='gpu';
    if(gpuProfile){
      if(engine.getCaps().timerQuery)engine.enableGPUTimingMeasurements=true;
      engine.flightGpu=createFlightGpu(engine,canvas);
    }
    this.policy=policy;
    if(policy.flight)canvas.dataset.flightPolicy=JSON.stringify(policy);
    if(policy.indirect&&options.get('sceneryIndirect')!=='0')this.sceneryVisibility=createSceneryVisibility(engine,canvas,options.get('sceneryProbe')==='1',options.get('hiz')!=='0');
    if(policy.indirect)this.forestVisibility=createForestVisibility(engine,canvas,options.get('forestGpu')!=='0',options.get('forestCopy')!=='1');
    this.balanceScenery=!['0','full'].includes(options.get('fsr'));
    this.clusterAirfield=options.get('airfieldClusters')!=='0';
    this.airfieldRetention=options.get('airfieldRetention')!=='0';
    // Babylon attaches timestamp counters when it creates the targets.
    // Continuous per-pass readback is opt-in, separate from the FPS HUD.
    this.sampleBudget=(atmosphereTier===3||policy.flight&&options.get('adaptive')!=='0')&&options.get('gputiming')!=='0'&&!gpuProfile&&options.get('perf')!=='1';
    const scene=this.scene=new Scene(engine);
    // The Me exterior main pass contains the backdrop and aircraft only.
    // Its render targets have already finished. Keep streaming scenery
    // and the cockpit on the original path. The finally block restores
    // compatibility mode even if a material fails during submission.
    if(policy.optimizeMe&&this.bundleMode==='shadows'&&bjorliTrial(options).exterior){
      scene.onBeforeDrawPhaseObservable.add(()=>{
        if(scene.mePass?.visible&&!scene.mePass.enabled)engine.compatibilityMode=false;
      });
    }
    if(policy.flight&&options.get('renderGraph')!=='0')scene.flightGraph=createFlightRenderGraph(scene,canvas);
    if(options.get('syncprofile')==='1')this.syncProfile=createSyncProfile(canvas);
    this.diagnostics=createFoundationDiagnostics(canvas,scene,engine,options.get('foundation'));
    this.frameBudget=scene.flightBudget=createFlightFrameBudget(canvas,{enabled:options.get('framebudget')!=='0',
      adaptive:policy.flight&&options.get('adaptive')!=='0',terrainUploads:options.get('terrainuploads')});
    if(gpuProfile||options.get('passprofile')==='1'||(options.get('perf')==='1'&&options.get('passprofile')!=='0'))
      scene.flightProfile=createFlightPassProfile(canvas);
    scene.useRightHandedSystem=true;
    this.instrumentation=new SceneInstrumentation(scene);
    scene.skipPointerMovePicking=true;
    scene.autoClear=true;
    scene.clearColor.set(.53,.71,.84,1);
    this.camera=scene.activeCamera=new FlightCamera(scene);
    this.flightView=new FlightView();
    this.sun=new DirectionalLight('Sun',new Vector3(.5,-.8,.3).normalize(),scene);
    this.sun.intensity=2.5;
    this.mainView={activeCamera:this.camera,renderPassId:this.camera.renderPassId};
    scene.residentProps=this.policy.resident;
    this.geometry=createGeometryLibrary(scene);
    this.forests=createForestLayer(this);
    this.airfields=createAirfieldLayer(this);
    this.sceneryShadows=createSceneryShadows(scene,canvas,this.geometry,this.airfields);
    this.fill=new HemisphericLight('Skylight',Vector3.Up(),scene);
    this.fill.groundColor=new Color3(.47,.43,.38);
    this.fill.intensity=1.45;
    this.materials=createMaterialLibrary(scene);
    this.lensFlare=true;
    this.sunOptics=createSunOptics();
    this.flightOutput=installFlightOutput(this.camera,this.materials.processing,antialias,this.sunOptics,policy.flight&&aircraft!=='as33me');
    this.entries=new Map();
    this.overrides=new WeakMap();
    this.resolveMaterial=this.materialFor.bind(this);
    this.frame=0;
    this.pixelRatio=1;

    this.casters=new WeakSet();
    this.shadowBounds=new WorldSphere();
    this.shadowDraws=[];
    const caps=engine.getCaps();
    this.capabilities={getMaxAnisotropy:()=>caps.maxAnisotropy||1,maxTextureSize:caps.maxTextureSize};
    const render={calls:0,triangles:0};
    this.info={render,memory:{textures:0,geometries:0},reset(){render.calls=render.triangles=0;}};
    this.frustum=new ViewFrustum();
    this.sprite=Matrix.Identity();
    this.offset=new Vector3();
    this.rotation=new Quaternion();
    this.scale=new Vector3();
    this.position=new Vector3();
    this.viewRotation=new Quaternion();
    this.colour=new Color3();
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
    this.resizeOutput(this.aircraftView);
  }
  resizeOutput(view) {
    this.aircraftView=view;
    const size=flightSize(this.width,this.height,this.pixelRatio,!!view,this.domElement.dataset.testResolution,this.outputPixelRatio);
    // Keep the exterior's full adaptive landscape budget. The cockpit
    // can spend fewer pixels on scenery obscured by the panel.
    const highDpi=view==='cockpit'&&this.balanceScenery&&size.outputWidth>=1.5*this.width;
    this.scene.flightScenery=highDpi?
      (atmosphereTier===3?cinematicScenery(size,this.pixelRatio,skyForScene(this.scene)?.localBudget):qualityScenery(size)):size;
    if(this.engine.getRenderWidth(true)!==size.outputWidth||this.engine.getRenderHeight(true)!==size.outputHeight)
      this.engine.setSize(size.outputWidth,size.outputHeight);
  }
  setClearColor(colour,alpha=1) {
    if(typeof colour==='number')this.colour.set((colour>>16&255)/255,(colour>>8&255)/255,(colour&255)/255);
    else this.colour.set(colour.r,colour.g,colour.b).toGammaSpaceToRef(this.colour,true);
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
  async loadMeDeck(glider) {
    if(!this.policy.nativeDeckEnabled)return;
    try{return await readMeDeck(glider,this.policy.nativePanelEnabled);}
    catch(error){console.warn('Me deck GLB fallback',error);}
  }
  installMeDeck(data,model) {
    if(!this.mePass)return;
    if(data?.rows.length){
      try{
        this.deck=this.policy.nativePanelEnabled?createNativePanel(this.scene,data,meBatchKey):createDeck(this.scene,data);
        this.domElement.dataset.meNativeDeck=JSON.stringify(this.deck.stats);
      }catch(error){console.warn('Me deck GPU fallback',error);}
    }
    // The panel owns its detached parts. Batch only the remaining siblings.
    this.fittings=createRigidFittings(this.scene,model,this.deck?.parts);
    this.domElement.dataset.meRigidGroups=String(this.fittings.size);
  }
  setForeground(object) {
    this.fittings?.dispose();
    this.fittings=null;
    delete this.domElement.dataset.meRigidGroups;
    this.deck?.dispose();
    this.deck=null;
    this.meSubmission?.dispose();
    this.meSubmission=null;
    delete this.domElement.dataset.meSubmission;
    delete this.domElement.dataset.meOptimized;
    delete this.domElement.dataset.mePacing;
    delete this.domElement.dataset.meNativeDeck;
    this.mePass?.dispose();
    this.mePass=object&&createMePass(this.scene,object,this.aircraftLights,this.policy.optimizeMe);
    if(this.policy.nativeSubmissionEnabled&&this.mePass){
      this.meSubmission=createMeSubmission(this.scene,this.materials,this.geometry,this.overrides,this.entries,this.policy.optimizeMe);
      this.domElement.dataset.meSubmission='babylon';
      if(this.policy.paceMe)this.domElement.dataset.mePacing='m81';
      if(this.policy.optimizeMe)this.domElement.dataset.meOptimized='m80';
    }
    if(this.bundleMode==='shadows'&&this.mePass?.state.lighting)
      cacheShadowDraws(this.engine,this.mePass.state.lighting.target);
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
    if(camera.userData.landscapeOnly||!this.foreground?.visible||!this.foreground.parent||!this.hasCasters)return null;
    if(!this.shadows) {
      this.shadows=new ShadowGenerator(2048,this.sun);
      if(this.bundleMode==='shadows')cacheShadowDraws(this.engine,this.shadows.getShadowMap());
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
      sun.position.set(p.x,p.y,p.z).subtractInPlace(this.mePass.state.origin);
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

  shadowMask(object,camera,bounds) {
    if(!this.shadowList||!this.casters.has(object.batchSource??object))return 0;
    bounds??=this.shadowBounds.update(object);
    const lighting=this.mePass?.state.lighting;
    if(lighting)return lighting.casters(bounds,object);
    // Sub-texel panel detail is already represented by the baked contact
    // atlas. Only parts near the pilot project into the close shadow volume.
    if(camera.near<.05)return bounds.radius>.008&&Vector3.Distance(bounds.center,camera.position)<2.5+bounds.radius;
    return bounds.radius>.095;
  }

  createMotorMirror(model,face) {
    const {scene}=this;
    const target=new RenderTargetTexture('AS 33 Me motor mirror',{width:320,height:460},scene,{samples:4,type:Constants.TEXTURETYPE_HALF_FLOAT});
    target.gammaSpace=false;
    const camera=target.activeCamera=new FlightCamera(scene);
    camera.name='Motor mirror camera';
    target.refreshRate=RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    target.customIsReadyFunction=reflectionReady;
    target.clearColor=new Color4(.65,.76,.84,1);
    target.renderParticles=false;
    scene.customRenderTargets.push(target);
    const material=this.meSubmission?.materialFor(face.material,face)??this.materials.get(face.material,face);
    material.albedoTexture=target;
    this.overrides.set(face.material,material);
    // Reuse the aircraft's GPU buffers. The active list excludes the mirror
    // itself and its sampler, avoiding a texture feedback loop.
    const parts=new WeakSet(),frustum=new ViewFrustum(),view=new FlightView();
    model.traverse(o=>{if(o.isMesh&&o.material!==face.material)parts.add(o);});
    if(this.deck?.groups)for(const part of this.deck.parts.keys())parts.add(part);
    const pass={parts,frustum,view,target,draws:[]};
    let backdrop;
    return {
      update:source=>{
        pass.view=source instanceof FlightView?source:view.sync(source);
        frustum.update(pass.view);
        pass.draws.length=0;
        const sky=skyForScene(scene);
        if(sky&&scene.mePass){
          if(!backdrop)backdrop=sky.createBackdrop(scene.mePass.outdoor);
          else backdrop.material.setTexture('landscape',scene.mePass.outdoor);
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
    return bindMaterialSlots(this.scene,entry,object,this.resolveMaterial);
  }
  world(object,camera) {
    const m=object.matrixWorld.elements;
    if(!object.isSprite)return m;
    const {position,scale,rotation,sprite,offset,viewRotation}=this;
    Matrix.FromArrayToRef(m,0,sprite);
    sprite.getTranslationToRef(position);
    scale.set(Math.hypot(m[0],m[1],m[2])*(sprite.determinant()<0?-1:1),
              Math.hypot(m[4],m[5],m[6]),Math.hypot(m[8],m[9],m[10]));
    if(object.material.sizeAttenuation===false&&!camera.orthographic) {
      const v=camera.view.m;
      scale.scaleInPlace(-(v[2]*position.x+v[6]*position.y+v[10]*position.z+v[14]));
    }
    const half=(object.material.rotation||0)*.5;
    rotation.set(0,0,Math.sin(half),Math.cos(half));
    camera.rotation.multiplyToRef(rotation,viewRotation);
    offset.set((.5-object.center.x)*scale.x,(.5-object.center.y)*scale.y,0);
    offset.rotateByQuaternionToRef(viewRotation,offset);
    Matrix.ComposeToRef(scale,viewRotation,position.addInPlace(offset),sprite);
    return sprite.m;
  }
  prepareCockpit(draw) {
    // Wait for the first normal exterior draw. A pending airfield
    // submission must use its own camera and pass IDs.
    if(!this.policy.prewarm||this.cockpitPrepared||!this.mePass||this.aircraftView!=='exterior'||this.preflight)return;
    this.cockpitPrepared=true;
    try{draw();}
    finally{this.mePass.resetCabin();}
  }
  prepareArrival(root) {
    if(!this.policy.prewarm)return null;
    this.arrivalPreparation?.dispose();
    return this.arrivalPreparation=createArrivalPreparation(root,this);
  }
  prepareArrivalMesh(object,owner,retry) {
    if(object instanceof GroundPart){
      const mesh=this.airfields.prepare(object),state=this.mePass?.state;
      return mesh&&this.pipelines.prepareArrival(mesh,state?.visible?state.scenery:null,
        this.flightOutput.inputTexture,this.camera.renderPassId);
    }
    let entry=this.entries.get(object);
    if(entry&&(!retry||entry.arrival!==owner||entry.mesh.isVisible))return;
    if(!entry){
      entry=this.createEntry(object);
      entry.arrival=owner;
      const material=this.syncMaterial(entry,object);
      if(!material||!this.geometry.sync(entry.mesh,object))return;
      entry.mesh.material=material;
      entry.mesh.receiveShadows=object.receiveShadow;
      object.updateWorldMatrix(true,false);
      this.syncPose(entry,object,this.flightView);
    }
    // Explorer renders directly to the camera HDR input. In flight the
    // separate world pass uses a different sample count and depth format.
    const state=this.mePass?.state;
    return this.pipelines.prepareArrival(entry.mesh,state?.visible?state.scenery:null,
      this.flightOutput.inputTexture,this.camera.renderPassId);
  }
  createEntry(object) {
    const mesh=new Mesh(object.name||object.geometry.name||object.type,this.scene);
    mesh.isPickable=false;
    mesh.alwaysSelectAsActiveMesh=true;
    mesh.isVisible=false;
    const entry={mesh,matrix:Matrix.Identity(),lastSeen:this.frame};
    this.entries.set(object,entry);
    return entry;
  }
  prepareScenery(group,runway) {
    if(!group&&!this.policy.prewarm)return;
    const pending=this.preflight=new Set();
    const include=object=>{if(object.isMesh)pending.add(object);};
    group?.traverseVisible(include);
    if(this.policy.prewarm){
      this.departure=group;
      this.clusterStats=this.diagnostics?{tested:0,skipped:0,indices:0}:undefined;
      this.clusters=this.clusterAirfield&&group?.name==='Bjorli authored club facilities'
        ?airfieldClusters(pending,this.clusterStats):null;
      this.largeMaps=largeAirfieldMaps(pending);
      this.mapBounds=new WorldSphere();
      // The runway is a sibling of the club facilities. Its materials use
      // polygon offset, which the async pipeline API cannot specify.
      const warm=part=>{if(part.geometry)pending.add(part);};
      runway?.traverseVisible(warm);
      if(group instanceof GroundPart)group.traverseVisible(warm);
      else group?.traverseVisible(owner=>owner.airfieldParts?.forEach(part=>part.traverseVisible(warm)));
      this.departureDraws=pending;
    }
  }
  finishSceneryPreparation() {
    if(!this.departureDraws)return false;
    this.preflight=this.departureDraws;
    this.departureDraws=null;
    return true;
  }
  syncObject(object,root,sourceCamera) {
    if(!object.geometry||!object.material||!(object.layers.mask&sourceCamera.layers.mask))return;
    if(object.material.visible===false||object.material.colorWrite===false||object.count===0)return;
    const sync=this.syncProfile;
    sync?.begin();
    const part=object.batchSource??object;
    const optics=this.mePass?.state;
    const aircraft=optics?.foreground.has(part);
    if(aircraft&&sourceCamera.userData.landscapeOnly)return;
    const bounds=aircraft?this.shadowBounds.update(object):null;
    // Prepare only during an approach to the edge of the view. Leave
    // materials behind the pilot idle for the rest of a long departure.
    let keepMap=false;
    if(object===this.residentMap&&object.geometry.boundingSphere){
      const bounds=this.mapBounds.update(object);
      keepMap=approachingView(bounds,this.frustum,sourceCamera.position);
    }
    const visible=!object.frustumCulled||object.isSprite||object.isInstancedMesh||this.preflight?.has(object)||keepMap||
      (aircraft?aircraftInView(object,this.frustum,bounds):this.frustum.intersectsObject(object));
    const lake=this.lakeMirror;
    const inLake=lake?.active&&lake.includes(object);
    const reflected=this.mirror?.parts.has(part)&&
      (aircraft?aircraftInView(object,this.mirror.frustum,bounds):this.mirror.frustum.intersectsObject(object));
    const casts=this.shadowMask(object,sourceCamera,bounds);
    if(!visible&&!inLake&&!reflected&&!casts&&!(optics?.capture&&optics.interior.has(part)))return;
    sync?.mark(this.frame,object,'visibility');
    let entry=this.entries.get(object);
    if(entry?.airfield&&!keepMap&&visible&&!this.preflight&&!reflected&&!casts&&(optics?.enabled||sourceCamera.userData.landscapeOnly)&&
       !airfieldSample(object,sourceCamera,optics.scenery,this.clusters))return;
    if(!entry)entry=this.createEntry(object);
    // A visited object may have no triangles in this particular view.
    // Keep its resources while it is in use (including by the rear
    // probe), but never show a stale draw from the previous frame.
    if(this.departure&&this.preflight?.has(object))entry.airfield=this.departure;
    entry.lastSeen=this.frame;
    const {mesh}=entry;
    sync?.mark(this.frame,object,'mesh');
    const material=this.syncMaterial(entry,object);
    sync?.mark(this.frame,object,'material');
    if(!material){mesh.isVisible=false;return;}
    const drawn=this.geometry.sync(mesh,object);
    sync?.mark(this.frame,object,'geometry');
    if(!drawn){
      mesh.isVisible=false;
      return;
    }
    if(mesh.material!==material)mesh.material=material;
    this.bindDraw(entry,object,sourceCamera,part,aircraft,visible,casts,reflected);
    if(inLake)lake.draws.push(mesh);
    sync?.mark(this.frame,object,'bindings');
  }
  drawMeDeck(object,entry,camera) {
    this.submitMe(object,entry,camera);
  }
  submitMe(object,entry,camera) {
    if(camera.userData.landscapeOnly||!(object.layers.mask&camera.layers.mask)||
       object.material.visible===false||object.material.colorWrite===false||object.count===0)return;
    const bounds=this.shadowBounds.update(object);
    const visible=this.preflight?.has(object)||!object.frustumCulled||object.isSprite||object.isInstancedMesh||aircraftInView(object,this.frustum,bounds);
    const part=object.batchSource??object;
    const reflected=this.mirror?.parts.has(part)&&aircraftInView(object,this.mirror.frustum,bounds);
    const casts=this.shadowMask(object,camera,bounds);
    const optics=this.mePass.state;
    if(!visible&&!reflected&&!casts&&!(optics.capture&&optics.interior.has(part)))return;
    if(!entry){
      entry=this.meSubmission.prepare(object,this.frame);
      if(!entry)return;
      this.bindDraw(entry,object,camera,part,true,visible,casts,reflected);
      return;
    }
    const source=object.material;
    if(this.policy.nativePanelEnabled||entry.source!==source||entry.version!==source.version||entry.environment!==this.scene.environmentTexture){
      const material=this.meSubmission?this.meSubmission.materialFor(source,part):this.materialFor(source,part);
      if(!material)return;
      if(entry.mesh.material!==material)entry.mesh.material=material;
      entry.source=source;
      entry.version=source.version;
      entry.environment=this.scene.environmentTexture;
    }
    this.bindDraw(entry,object,camera,part,true,visible,casts,reflected);
  }
  bindDraw(entry,object,sourceCamera,part,aircraft,visible,casts,reflected) {
    const {mesh}=entry,optics=this.mePass?.state;
    mesh.alphaIndex=object.renderOrder;
    mesh.receiveShadows=object.receiveShadow;
    if(aircraft){
      const world=entry.world?.m??this.world(object,sourceCamera);
      syncAircraftPose(entry,world,optics?.enabled?optics.origin:null);
    }else this.syncPose(entry,object,sourceCamera);
    this.assignPasses(mesh,object,part,aircraft,visible,casts,reflected,optics);
  }
  syncPose(entry,object,sourceCamera) {
    const {mesh,matrix}=entry;
    // Refreezing an unchanged world matrix also recomputes every thin
    // instance bound. Static scenery already has a valid frozen transform.
    const world=this.world(object,sourceCamera);
    // Compare with the last source transform before float32 rounding.
    // Comparing GPU floats to georeferenced doubles refreezes stationary meshes.
    const cachePose=this.policy.resident&&object.residentProp;
    if(!mesh.isWorldMatrixFrozen||(cachePose?!sameTransform(entry.pose,world):!sameTransform(matrix.m,world))) {
      if(cachePose)(entry.pose??=new Float64Array(16)).set(world);
      Matrix.FromArrayToRef(world,0,matrix);
      mesh.freezeWorldMatrix(matrix);
    }
  }
  assignPasses(mesh,object,part,aircraft,visible,casts,reflected,optics) {
    // An explicit render list bypasses the secondary camera's layer test.
    mesh.layerMask=(visible?this.scene.defaultRenderableLayerMask:0x10000000)|
      (optics?.lighting&&aircraft?airframeMask:0);
    if(optics?.airframe.has(part))optics.rigid.set(mesh,object);
    this.mePass?.add(mesh,part);
    if(casts)optics?.lighting?.setCaster(mesh,object.material,this.shadows.getShadowMap());
    if(casts&1)this.shadowList.push(mesh);
    if(casts&2)optics.lighting.draws.push(mesh);
    if(reflected)this.mirror.draws.push(mesh);
    mesh.isVisible=true;
  }
  render(root,sourceCamera) {
    if(this.disposed)return;
    const trace=this.domElement.b10trace;
    const stamp=trace?performance.now():0;
    ++this.frame;
    if(this.policy.flight)this.bindGroupBudget.beginFrame();
    const profile=this.scene.flightProfile,budget=this.frameBudget;
    profile?.begin(this.frame);
    budget.begin(this.policy.paceTransitions?sourceCamera:undefined);
    root.updateMatrixWorld();
    sourceCamera=this.flightView.sync(sourceCamera);
    profile?.mark('transforms');
    budget.shadows(this.sceneryShadows.update(root,sourceCamera,this.sun.direction,this.forests));
    profile?.mark('sceneryShadows');
    // Only Babylon aircraft draws are local. Keep absolute transforms,
    // culling, shadow frusta and the landscape camera in world coordinates.
    const origin=this.mePass?.state.origin;
    if(origin){
      if(sourceCamera.near<.05&&this.foreground.visible)Vector3.FromArrayToRef(this.foreground.matrixWorld.elements,12,origin);
      else origin.set(0,0,0);
    }
    this.camera.syncView(sourceCamera,origin);
    this.sunOptics?.update(sourceCamera,skyForScene(this.scene)?.sun,this.foreground?.visible,this.lensFlare);
    if(this.mirror)this.mirror.target.activeCamera.syncView(this.mirror.view,origin);
    const view=this.mePass&&this.foreground.visible
      ? (sourceCamera.near<.05?'cockpit':'exterior') : undefined;
    if(view!==this.aircraftView&&this.width)this.resizeOutput(view);
    this.sky?.prepareFrame?.(sourceCamera);
    this.frustum.update(sourceCamera);
    syncWaterVisibility(this.scene,this.frustum.planes,!!(sourceCamera.layers.mask&1));
    if(root.background?.isColor)this.setClearColor(root.background);
    if(root.fog?.isFogExp2&&!this.sky) {
      this.scene.fogMode=Scene.FOGMODE_EXP2;
      this.scene.fogDensity=root.fog.density;
      this.scene.fogColor.copyFrom(root.fog.color).toGammaSpaceToRef(this.scene.fogColor);
    }
    profile?.mark('cameraSky');
    this.shadowList=this.prepareShadows(sourceCamera);
    if(this.mePass)this.mePass.begin(sourceCamera,!!this.mirror,this.lakeMirror);
    else this.lakeMirror?.begin(sourceCamera);
    if(this.lakeMirror?.active)budget.waterCapture();
    profile?.mark('preparePasses');
    const prepared=trace?performance.now():0;
    this.residentMap=this.largeMaps?.length
      ?this.largeMaps[this.frame%this.largeMaps.length]:null;
    const terrain=this.materials.terrain;
    const reserved=budget.unusedTerrainSlot;
    const before=reserved&&terrain.revision;
    const submission=this.meSubmission;
    submission?.begin();
    this.airfields.begin();
    const fittings=this.fittings;
    fittings?.begin();
    const visit=object=>{
      if(object.airfieldParts)this.airfields.submit(object,sourceCamera);
      if(object.transportParts)this.airfields.submit(object,sourceCamera,object.transportParts);
      if(object.buildingParts)this.airfields.submit(object,sourceCamera,object.buildingParts);
      const group=fittings?.groups.get(object);
      if(group?.joined){
        if(group.part===object)this.submitMe(group.draw,group,sourceCamera);
        return;
      }
      if(submission&&object.geometry&&object.material&&
         this.mePass.state.foreground.has(object.batchSource??object)){
        this.submitMe(object,null,sourceCamera);
      }else this.syncObject(object,root,sourceCamera);
    };
    this.terrainLayer?.submit(sourceCamera);
    this.forests.submit(root,sourceCamera);
    if(this.deck)this.deck.traverse(root,visit,(part,entry)=>this.drawMeDeck(part,entry,sourceCamera));
    else root.traverseVisible(visit);
    if(reserved&&before===terrain.revision){
      const bytes=budget.hiddenByteLimit;
      if(bytes){
        if(profile)profile.measure('terrainUpload',()=>terrain.prepareHidden(before,bytes));
        else terrain.prepareHidden(before,bytes);
      }
    }
    profile?.mark('syncObjects');
    const preflight=this.preflight;
    this.preflight=null;
    if(this.mirror){
      const {target,draws}=this.mirror;
      const mirrorColour=this.mePass?.state.mirrorColour;
      updatePassList(target,mirrorColour?mirrorColour.collect(draws):draws);
    }
    this.mirror=null;
    const panel=this.mePass?.state.lighting;
    const me=this.mePass?.state;
    if(panel)updatePassList(panel.target,me.panelList.collect(panel.draws));
    if(this.shadows)updatePassList(this.shadows.getShadowMap(),panel&&this.shadowList?me.sunList.collect(this.shadowList):this.shadowList??[]);
    let hiddenAirfieldMeshes=0;
    for(const [object,entry] of this.entries) {
      if(entry.lastSeen===this.frame)continue;
      entry.mesh.isVisible=false;
      if(object.parent){
        if(entry.arrival?entry.arrival.active:this.frame-entry.lastSeen<=180)continue;
        if(this.policy.prewarm&&me?.foreground.has(object.batchSource??object))continue;
        if(entry.airfield&&retainAirfieldMesh(object,entry,root,this.airfieldRetention)){
          if(!entry.airfield.visible)hiddenAirfieldMeshes++;
          continue;
        }
      }
      entry.mesh.dispose();
      entry.multi?.dispose();
      this.entries.delete(object);
    }
    const {engine,scene,info}=this;
    profile?.mark('listsAndEviction');
    const synced=trace?performance.now():0;
    if(!this.loop)engine.beginFrame();
    try {
      const landscape=me?.visible?me.scenery:this.mainView;
      const depth=this.sceneryVisibility?.submit(landscape,this.frame,terrain.revision,this.forestVisibility?.needsDepth);
      this.forestVisibility?.submit(landscape,this.lakeMirror,depth);
      this.lakeMirror?.submit();
      this.mePass?.prepare();
      if(panel&&this.shadowList)panel.schedule(this.shadows.getShadowMap());
      scene.flightGraph?.bind();
      engine.flightGpu?.sample(scene,landscape,skyForScene(scene)?.sky);
      profile?.targets(scene,this.shadows?.getShadowMap(),panel?.target);
      profile?.mark('prepareTargets');
      if(this.sampleBudget&&(budget.stats.adaptive||me?.enabled&&skyForScene(scene)?.localBudget))budget.sampleGpu(engine);
      scene.render(false);
      profile?.mark('sceneRender');
      budget.arrival(this.arrivalPreparation);
      if(preflight&&this.departureDraws){
        const entries=[...this.entries,...this.airfields.entries,...(this.terrainLayer?.preflight()??[])];
        this.preflightReady=this.pipelines.prepare(preflight,entries,this.mePass?.state,this.policy.paceMe);
      }
      if(this.bundleMode!=='off'&&this.frame%60===0){
        const counters=engine.countersLastFrame;
        this.domElement.dataset.bundlesReused=String(counters.numBundleReuseNonCompatMode);
        this.domElement.dataset.bundlesCreated=String(counters.numBundleCreationNonCompatMode);
      }
      info.render.calls=this.instrumentation.drawCallsCounter.current;
      info.render.triangles=Math.round(scene.getActiveIndices()/3);
      info.memory.geometries=scene.geometries.length;
      info.memory.textures=scene.textures.length;
    } finally {
      scene.flightGraph?.release();
      budget.endSample(engine);
      if(this.bundleMode==='shadows')engine.compatibilityMode=true;
      panel?.finish();
      this.mePass?.end();
      this.lakeMirror?.end();
      profile?.mark('finishPasses');
      if(!this.loop)engine.endFrame();
      profile?.mark('submission');
      budget.finish();
      if(trace&&trace.length<16000)trace.push([this.frame,stamp,prepared-stamp,synced-prepared,performance.now()-synced,
       budget.renderedUploads,budget.stats.continuations,budget.stats.outdoor,budget.stats.cabin,
       this.lakeMirror?.stats.passes,info.render.calls,info.render.triangles,this.domElement.dataset.sceneryShadowUpdates]);
      profile?.finish(info.render.calls,budget.renderedUploads);
      this.diagnostics?.sample(this.frame,info,this.bindGroupBudget.stats,hiddenAirfieldMeshes,this.clusterStats);
    }
  }
  dispose() {
    if(this.disposed)return;
    this.disposed=true;
    this.setAnimationLoop(null);
    this.scene.flightProfile?.dispose?.();
    this.mePass?.dispose();
    this.fittings?.dispose();
    this.fittings=null;
    delete this.domElement.dataset.meRigidGroups;
    this.deck?.dispose();
    this.meSubmission?.dispose();
    this.syncProfile?.dispose();
    this.diagnostics?.dispose();
    this.instrumentation.dispose();
    this.frameBudget.dispose();
    this.arrivalPreparation?.dispose();
    this.pipelines.dispose();
    this.sceneryShadows.dispose();
    this.shadows?.dispose();
    this.materials.dispose();
    this.sceneryVisibility?.dispose();
    this.airfields.dispose();
    this.forests.dispose();
    this.forestVisibility?.dispose();
    this.engine.flightGpu?.dispose();
    this.geometry.dispose?.();
    this.clusters=null;
    this.entries.clear();
    this.scene.dispose();
    this.engine.dispose();
  }
}

// Keep the authored scenery budget and the physical aircraft pixels independent.
export function flightSize(w,h,scale,nativeAircraft,fixed,dpr=globalThis.devicePixelRatio??1){
 const native=nativeAircraft&&!fixed?Math.max(scale,Math.min(2,dpr)):scale;
 const pixels=(length,ratio)=>Math.max(1,Math.round(length*ratio));
 return {width:pixels(w,scale),height:pixels(h,scale),
  outputWidth:pixels(w,native),outputHeight:pixels(h,native)};
}

// Cap the landscape at two-thirds per axis only on high-DPI screens.
// Conventional and fixed inspection sizes, and lower adaptive scales, pass through.
export function qualityScenery(size){
 const {width,height,outputWidth,outputHeight}=size;
 if(width>=outputWidth||height>=outputHeight||width<=Math.round(outputWidth*2/3))return size;
 return {...size,width:Math.round(outputWidth*2/3),height:Math.round(outputHeight*2/3),
  cloudWidth:width,cloudHeight:height};
}

// Spend a small native-resolution budget on the uncovered landscape.
// Cloud rays keep their independent scale. Drop the extra pixels first
// as the existing controller backs off, without a second FPS controller.
export function cinematicScenery(size,scale,localBudget=false){
 const scene=landscapeSize(size,scale);
 // Preserve cloud history through small landscape adjustments. Snap to
 // a lower budget under sustained pressure, then release both in overload.
 if(!localBudget||scale<1.15||size.width>=size.outputWidth)return scene;
 const cloudScale=scale>=1.35?1.5:1.32;
 return {...scene,
  cloudWidth:Math.min(size.outputWidth,Math.round(size.width*cloudScale/scale)),
  cloudHeight:Math.min(size.outputHeight,Math.round(size.height*cloudScale/scale))};
}
function landscapeSize(size,scale){
 const {width,height,outputWidth,outputHeight}=size;
 if(width>=outputWidth||height>=outputHeight)return size;
 const balanced=qualityScenery(size);
 const base=balanced.width/outputWidth;
 const cap=Math.min(1,Math.sqrt(1850000/(outputWidth*outputHeight)));
 const headroom=Math.min(1,Math.max(0,(scale-1.3)/.2));
 if(!headroom||cap<=base)return balanced;
 const ratio=base+(cap-base)*headroom;
 return {...size,width:Math.round(outputWidth*ratio),height:Math.round(outputHeight*ratio),
  cloudWidth:width,cloudHeight:height};
}
