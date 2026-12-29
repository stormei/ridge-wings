import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {AircraftMap} from '../../src/aircraft/gltf-materials.js';
function paint(color,hex){
 const c=Color3.FromInts(hex>>16,hex>>8&255,hex&255).toLinearSpace(true);
 if(color.copyFrom)color.copyFrom(c);else color.setRGB(c.r,c.g,c.b);
}

let liveryAtlas, liveryLoaded;
const liveryReady = {value:false};
function getLiveryAtlas(maxAnisotropy) {
  if (!liveryAtlas) {
    if(typeof Image==='undefined')return null;
    const image=new Image();
    image.src=new URL('./ridgewings-livery.png',import.meta.url).href;
    liveryAtlas=new AircraftMap(image,{srgb:true,anisotropy:maxAnisotropy,sampler:{wrapS:33071,wrapT:33071}});
    liveryLoaded=image.decode().then(()=>{
      liveryAtlas.image.width=image.width;liveryAtlas.image.height=image.height;
      liveryReady.value=true;liveryAtlas.needsUpdate=true;
    },()=>{});
  }
  liveryAtlas.anisotropy = maxAnisotropy;
  return liveryAtlas;
}

// Apply millimetre-scale details in the part's authored coordinates so they
// follow its hinge or wheel axle without another decal draw.
function localFinish(material, key, shading) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    if (!shader.vertexShader.includes('varying vec3 vFinishPoint;')) {
      shader.vertexShader = 'varying vec3 vFinishPoint;\nvarying float vFinishUp;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFinishPoint = position; vFinishUp = normal.y;');
      shader.fragmentShader = 'varying vec3 vFinishPoint;\nvarying float vFinishUp;\n' + shader.fragmentShader;
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + shading);
  };
  material.customProgramCacheKey = () => previousKey + ':' + key;
}

const airbrakeWell = `
  vec2 edge = abs(vec2(abs(vFinishPoint.x) - 2.965, vFinishPoint.z + 2.307)) - vec2(0.616, 0.028);
  float distanceToLip = max(edge.x, edge.y);
  float width = max(fwidth(distanceToLip), 0.0003);
  float inside = (1.0 - smoothstep(-width, width, distanceToLip)) * smoothstep(0.25, 0.65, vFinishUp);
  float deep = 1.0 - smoothstep(-0.004-width, -0.004+width, distanceToLip);
  diffuseColor.rgb *= mix(1.0, mix(0.43, 0.12, deep), inside);
  roughnessFactor = mix(roughnessFactor, 0.68, inside);
`;

function socketFinish(material, radius) {
  localFinish(material, 'rim-socket-' + radius, `
    vec2 p = vFinishPoint.xz / ${radius};
    vec2 a = abs(p);
    float hex = max(a.x, dot(a, vec2(0.5, 0.8660254)));
    float width = max(fwidth(hex), 0.018);
    float face = smoothstep(0.5, 0.85, abs(vFinishUp));
    float socket = face * (1.0 - smoothstep(0.40-width, 0.40+width, hex));
    float bevel = face * exp(-abs(hex - 0.48) / max(0.055, width)) / (1.0 + width);
    diffuseColor.rgb *= 1.0 - 0.82 * socket;
    roughnessFactor = clamp(roughnessFactor + 0.27 * socket - 0.17 * bevel, 0.12, 1.0);
  `);
}

// glTF shares these finishes with other fittings. Isolate only the named trim
// before the flight visual collects its owned materials for disposal.
export function prepareAS33ExteriorTrim(model) {
  const finishes = new Map();
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    // Only the electric aircraft has the fin optic. Pulse its emitters once per second.
    if (mesh.material?.name === 'Me skin | ACL diode') {
      const {emissive,color}=mesh.material;
      if(emissive.copyFrom)emissive.set(1, 0.052, 0.006);else emissive.setRGB(1, 0.052, 0.006);
      if(color.copyFrom)color.set(0.25, 0.047, 0.012);else color.setRGB(0.25, 0.047, 0.012);
      mesh.onBeforeRender = () => {
        mesh.material.emissiveIntensity = performance.now() % 1000 < 115 ? 6 : 0.035;
      };
      return;
    }
    const name = mesh.name;
    let finish;
    if (name === 'Main_brake_rotor') {
      // Measure in the rotor's own plane so the brushed track follows the gear.
      mesh.geometry.computeBoundingBox();
      const bounds = mesh.geometry.boundingBox;
      const material = mesh.material.clone();
      const axisY = (bounds.min.y + bounds.max.y) / 2;
      const axisZ = (bounds.min.z + bounds.max.z) / 2;
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec2 vRotorOffset;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', `#include <begin_vertex>\n vRotorOffset = position.yz - vec2(${axisY}, ${axisZ});`
        );
        shader.fragmentShader = 'varying vec2 vRotorOffset;\n' + shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          float radius = length(vRotorOffset);
          float phase = radius * 4600.0;
          float resolved = 1.0 - smoothstep(1.0, 3.0, fwidth(phase));
          float swept = smoothstep(0.035, 0.044, radius);
          roughnessFactor = mix(0.48, 0.30 + 0.055 * sin(phase) * resolved, swept);`
        );
      };
      material.customProgramCacheKey = () => 'as33-rotor-' + axisY + '-' + axisZ;
      mesh.material = material;
      return;
    }
    if (/^(Port|Starboard)_fixed_root_fairing$/.test(name)) {
      // The moulded saddle is exposed to the sky. Isolate its bake strength
      // from the wing skin, which shares this material and packed texture.
      mesh.material = mesh.material.clone();
      mesh.material.userData.as33RootFairing = true;
      return;
    }
    if (/^(Port|Starboard)_Inner_panel/.test(name) && mesh.material.name.startsWith('Warm white gelcoat')) {
      mesh.material = mesh.material.clone();
      localFinish(mesh.material, 'airbrake-well', airbrakeWell);
      return;
    }
    if (/^(Main|Tail)_rim_fastener/.test(name)) finish = [name.startsWith('Main') ? 'main socket' : 'tail socket', 0x969b9f, 0.78, 0.36];
    else if (/^(Port|Starboard)_airbrake_lid_outline/.test(name)) finish = ['airbrake lip', 0x8d8980, 0.08, 0.53];
    else if (/^(Port|Starboard)_airbrake_blade/.test(name) && !mesh.material.name.startsWith('Me skin | airbrake')) finish = ['airbrake blade', 0x545557, 0.32, 0.43];
    else if (/^Canopy_vent_slide_guide/.test(name)) finish = ['vent guides', 0xa5a9a7, 0.67, 0.35];
    else if (name === 'Canopy_vent_finger_grip') finish = ['vent pull', 0x586066, 0.2, 0.32];
    else if (name === 'Canopy_vent_pane_perimeter') finish = ['polished acrylic edge', 0x96a4a5, 0, 0.17];
    else if (name === 'Canopy_gasket') finish = ['canopy rubber', 0x34373a, 0, 0.77];
    else if (/^(Port|Starboard)_wing_root_tape$/.test(name)) finish = ['root tape', 0xeceeea, 0, 0.36];
    else return;
    const [key, color, metalness, roughness] = finish;
    if (!finishes.has(key)) {
      const material = mesh.material.clone();
      paint(material.color,color);
      material.metalness = metalness;
      material.roughness = roughness;
      if (key.endsWith(' socket')) socketFinish(material, key === 'main socket' ? 0.004 : 0.0028);
      finishes.set(key, material);
    }
    mesh.material = finishes.get(key);
  });
}

// The exported thin canopy has outward-facing triangles. Apply the photographic
// smoke tint to exterior transmission while retaining the sky's reflected colour.
function finishCanopy(material) {
  const previous = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    // Low-frequency forming variation bends the reflected horizon across the
    // blown acrylic. Anchor it to the shell so opening the canopy carries it.
    shader.vertexShader = 'varying vec3 vAcrylicPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vAcrylicPosition = transformed;'
    );
    shader.fragmentShader = 'varying vec3 vAcrylicPosition;\nuniform mat3 normalMatrix;\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      #if defined(USE_TRANSMISSION) && !defined(FLIP_SIDED)
        if (gl_FrontFacing) {
          vec3 shellSlope = vec3(0.0035 * sin(dot(vAcrylicPosition, vec3(5.0, 2.0, 3.0))),
                                 0.0, 0.0025 * sin(dot(vAcrylicPosition, vec3(1.0, 4.0, 6.0))));
          vec3 slope = normalMatrix * shellSlope;
          normal = normalize(normal + slope - normal * dot(normal, slope));
        }
      #endif
    `).replace('#include <transmission_fragment>', `
      #if defined(USE_TRANSMISSION) && !defined(FLIP_SIDED)
        if (gl_FrontFacing) {
          float cosIncident = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
          float sinRefractedSq = (1.0 - cosIncident * cosIncident) / (material.ior * material.ior);
          float pathLength = inversesqrt(1.0 - sinRefractedSq);
          // Use the exported port vent's bounds on the existing shell. The
          // overlap shares its depth, so it stays stable in a moving view.
          vec2 vent = abs(vAcrylicPosition.zy - vec2(-1.310, 0.729)) - vec2(0.108, 0.049);
          float edgeDistance = length(max(vent, 0.0)) + min(max(vent.x, vent.y), 0.0) - 0.007;
          float footprint = max(fwidth(edgeDistance), 0.0002);
          float overlap = step(0.0, vAcrylicPosition.x) * (1.0 - smoothstep(-footprint, footprint, edgeDistance));
          material.diffuseContribution *= mix(vec3(1.0), vec3(0.92, 0.945, 0.95), overlap);
          material.diffuseContribution *= pow(vec3(0.80, 0.85, 0.87), vec3(pathLength));
        }
      #endif
      #include <transmission_fragment>
    `);
  };
  material.customProgramCacheKey = () => previousKey + ':as33-formed-acrylic-v4';
}

// Each registration or fin marking occupies a small rectangle. Its UVs extend
// beyond that rectangle. Coarse mip levels contain ink even on the border,
// which clamp-to-edge stretches into stripes above and below the number.
function finishPaintedMarking(material, atlas, fin) {
  // UVs on opposite sides of the nose extend past opposite ends of the
  // registration rectangle. Each row carries correctly oriented lettering.
  const artwork = fin ? `
    vec2 local = (vMapUv - vec2(0.16, -1.02)) / vec2(0.68, 0.39);
    float row = 384.0;
    float height = 128.0;
  ` : `
    bool mirrored = vMapUv.x > 1.0;
    float startU = mirrored ? 3.72 : -3.82;
    vec2 local = (vMapUv - vec2(startU, 1.19)) / vec2(1.10, 0.98);
    float row = mirrored ? 192.0 : 0.0;
    float height = 192.0;
  `;

  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = function(shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.as33Livery = {value:atlas};
    shader.uniforms.as33LiveryReady = liveryReady;
    shader.fragmentShader = 'uniform sampler2D as33Livery; uniform bool as33LiveryReady;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec4 markingInk = texture2D(map, vMapUv);
      vec2 outside = max(-vMapUv, vMapUv - 1.0);
      vec2 footprint = max(fwidth(vMapUv), vec2(0.00001));
      vec2 fade = smoothstep(vec2(0.0), footprint, outside);
      diffuseColor *= mix(markingInk, texelFetch(map, ivec2(0), 0), max(fade.x, fade.y));
      ${artwork}
      vec2 atlasUV = vec2(local.x, (row + local.y * height) / 512.0);
      vec2 dx = dFdx(atlasUV), dy = dFdy(atlasUV);
      if (as33LiveryReady && all(greaterThan(local, vec2(0.0))) && all(lessThan(local, vec2(1.0)))) {
        diffuseColor.rgb *= textureGrad(as33Livery, atlasUV, dx, dy).rgb;
      }
    `);
  };
  material.customProgramCacheKey = () => key + ':ridgewings-v1:' + fin;
}

// The painted shell, fin and visibility markings use different base colours
// but share the wing gelcoat's packed occlusion/roughness bake.
export function bindAS33ExteriorLighting(model, reflection, maxAnisotropy, redraw) {
  const finished = new Set();
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const material of [].concat(mesh.material)) {
      if (finished.has(material)) continue;
      // The static inspection view draws on demand. Wake it only at flash transitions.
      if (redraw && material.name === 'Me skin | ACL diode' && typeof window !== 'undefined') {
        let timer;
        const schedule = () => {
          const phase = performance.now() % 1000;
          timer = window.setTimeout(() => {
            redraw();
            schedule();
          }, Math.ceil((phase < 115 ? 115 : 1000) - phase));
        };
        schedule();
        material.addEventListener('dispose', () => window.clearTimeout(timer));
        finished.add(material);
        continue;
      }
      if (material.name === 'Aircraft tyre tread' || material.name === 'Aircraft tyre sidewall') {
        // Rubber on the running surface picks up a broader, lighter contact band.
        const tread = material.name === 'Aircraft tyre tread';
        paint(material.color,tread ? 0x373635 : 0x242527);
        material.roughness = tread ? 0.87 : 0.62;
        finished.add(material);
        continue;
      }
      if (material.name === 'Canopy bonded border') {
        paint(material.color,0x494c4b);
        material.roughness = 0.46;
        finished.add(material);
        continue;
      }
      if (material.name === 'Me engine door | exposed inner laminate') {
        paint(material.color,0x96958b);
        material.metalness = 0;
        material.roughness = 0.64;
        finished.add(material);
        continue;
      }
      const sealingTape = material.name === 'AS 33 ivory sealing tape';
      const bayRebate = material.name === 'Bay door | shaded rebate';
      const painted = /^(Warm white gelcoat|AS 33 prototype registration|AS 33 fin identification|Vermilion visibility markings)/i.test(material.name);
      const acrylic = (material.surface==='coated'||material.isMeshPhysicalMaterial) && material.transmission > 0 &&
        (mesh.userData.as33Glass || /^Cast acrylic(?:\.|$)/i.test(material.name));
      if (!painted && !acrylic && !sealingTape && !bayRebate) continue;
      finished.add(material);
      if (bayRebate || sealingTape) {
        // The rebate is recessed under the door. The tape overlays the skin.
        // Resolve coplanar fragments without moving either animated surface.
        material.polygonOffset = true;
        material.polygonOffsetFactor = bayRebate ? 1 : -1;
        material.polygonOffsetUnits = bayRebate ? 1 : -1;
      }
      if (bayRebate) {
        paint(material.color,0x797670);
        material.roughness = 0.73;
        continue;
      }
      if (acrylic) finishCanopy(material);
      if (material.map && /^AS 33 (fin identification|prototype registration)/i.test(material.name)) finishPaintedMarking(material, getLiveryAtlas(maxAnisotropy), /^AS 33 fin/i.test(material.name));
      if (reflection) {
        material.envMap = reflection;
        material.envMapIntensity = 1;
      }
      if (painted && (material.surface==='coated'||material.isMeshPhysicalMaterial)) {
        localFinish(material, 'gelcoat-polish', `
          float polish = sin(dot(vFinishPoint, vec3(2.3, 3.7, 2.1))) *
                         cos(dot(vFinishPoint, vec3(1.1, 2.5, 4.0)));
          roughnessFactor = clamp(roughnessFactor + 0.023 * polish, 0.08, 1.0);
        `);
        material.metalness = 0;
        material.metalnessMap = null;
        material.clearcoat = 0.58;
        material.clearcoatRoughness = 0.15;
        if (material.aoMap && material.roughnessMap) {
          material.aoMapIntensity = material.userData.as33RootFairing ? 0.40 : 0.84;
          // Reuse the G channel on its authored UV set. The paint roughness
          // ranges from ~0.216 to 0.235, with a smoother gloss above it.
          material.clearcoatRoughnessMap = material.roughnessMap;
          material.clearcoatRoughness = 0.65;
        }
        for (const map of [material.map, material.roughnessMap, material.aoMap, material.clearcoatNormalMap]) {
          if (map && map.anisotropy < maxAnisotropy) {
            map.anisotropy = maxAnisotropy;
            map.needsUpdate = true;
          }
        }
      }
      material.needsUpdate = true;
    }
  });
  if (redraw && liveryLoaded) liveryLoaded.then(redraw);
}
