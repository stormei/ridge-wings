import * as THREE from 'three';

// Draw the exterior tooling surfaces. Omit tiny fittings and markings so the
// actual triangle layout remains readable at the orbit camera's distance.
const exterior = /^(FUSELAGE|WING_[LR](?:_|$)|WINGLET|WING_ROOT|HORIZONTAL_STABILIZER|VERTICAL_STABILIZER|(?:AILERON|FLAP|RUDDER|ELEVATOR).*skin|CANOPY_FRAME)/i;

export function createArcusModelReveal(aircraft, model, {surface=mesh=>exterior.test(mesh.name)||mesh.userData.arcusAuthoredGlass}={}) {
 const aircraftInverse = {value:new THREE.Matrix4()};
 const front = {value:-11};
 const wire = new THREE.MeshBasicMaterial({color:0xbcefff, toneMapped:false, wireframe:true, transparent:true, depthWrite:false});
 wire.onBeforeCompile = shader => {
  shader.uniforms.revealAircraftInverse = aircraftInverse;
  shader.uniforms.revealFront = front;
  shader.vertexShader = 'uniform mat4 revealAircraftInverse; varying float revealSpan;\n' + shader.vertexShader.replace(
   '#include <project_vertex>',
   '#include <project_vertex>\nrevealSpan = (revealAircraftInverse * modelMatrix * vec4(transformed, 1.0)).x;'
  );
  shader.fragmentShader = 'uniform float revealFront; varying float revealSpan;\n' + shader.fragmentShader.replace(
   '#include <clipping_planes_fragment>',
   '#include <clipping_planes_fragment>\nif (revealSpan > revealFront) discard;'
  );
 };
 const clay = new THREE.MeshStandardMaterial({color:0x94b2c1, flatShading:true, roughness:.94,
  transparent:true, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
 const backing=new THREE.MeshBasicMaterial({color:0x294352,transparent:true,
  polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
 backing.onBeforeCompile=wire.onBeforeCompile;
 const originals = [], overlays = [];
 let masked = false;
 function maskOriginals(value) {
  if (value === masked) return;
  for (const [mesh,mask] of originals) mesh.layers.mask = value ? 0 : mask;
  masked = value;
 }
 function begin() {
  aircraft.traverse(o => { if (o.isMesh) originals.push([o,o.layers.mask]); });
  const surfaces = [];
  model.traverse(o => {
   if (o.isMesh && surface(o)) surfaces.push(o);
  });
  for (const surface of surfaces) {
   for (const material of [clay,wire,backing]) {
    const overlay = new THREE.Mesh(surface.geometry,material);
    overlay.layers.set(1);
    overlay.renderOrder = material === wire ? 8 : material === clay ? 7 : 6;
    surface.add(overlay);
    overlays.push(overlay);
   }
  }
 }
 function finish() {
  maskOriginals(false);
  for (const overlay of overlays) overlay.removeFromParent();
  overlays.length = originals.length = 0;
 }
 return {
  update(seconds) {
   if (seconds == null || seconds >= 16) {
    if (originals.length) finish();
    return;
   }
   if (!originals.length) begin();
   maskOriginals(seconds < 13);
   aircraft.updateWorldMatrix(true,false);
   aircraftInverse.value.copy(aircraft.matrixWorld).invert();
   const ease = THREE.MathUtils.smootherstep;
   front.value = THREE.MathUtils.lerp(-10.5,10.5,ease(seconds,0,3));
   backing.opacity=.88*(1-ease(seconds,6,8));
   wire.opacity = 1-ease(seconds,6.5,9);
   clay.opacity = ease(seconds,6,8)*(1-ease(seconds,13,16));
   clay.depthWrite = seconds < 13;
   for (const overlay of overlays) overlay.visible = overlay.material.opacity > 0;
  },
  dispose() { finish(); backing.dispose(); wire.dispose(); clay.dispose(); }
 };
}
