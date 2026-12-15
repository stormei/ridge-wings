# Balloon Basket with Burner Frame (Hot Air Balloon Festival)

A four person wicker basket with its stainless uprights, load frame, twin gimballed burners on brass coils, three strapped fuel bottles and the hose run, with the flame plume modelled as fixed geometry.

- **URL:** https://3dassets.dev/assets/hot-air-balloon-festival-balloon-basket-with-burner-fr-4d6ec787
- **GLB (direct, CORS *, immutable):** https://cdn.3dassets.dev/assets/38475/v1/model.glb
- **Download (counted):** https://3dassets.dev/download/hot-air-balloon-festival-balloon-basket-with-burner-fr-4d6ec787
- **Licence:** CC0 1.0 Universal: https://creativecommons.org/publicdomain/zero/1.0/ (no attribution required)
- **Contributor:** 3D Assets (@3dassets): https://3dassets.dev/u/3dassets
- **Category:** Vehicles
- **Tags:** Modern, Realistic, Exterior, Animated
- **Geometry:** 4,604 triangles, 10,890 vertices, 18 meshes, 8 materials, 1 textures
- **Size (m):** 1.716 × 2.96 × 1.18
- **Animations:** tilt, spin
- **File size:** 0.17 MB
- **Downloads:** 4
- **AI used (contributor-reported):** yes; model: Claude Opus 5

## About

A four person wicker basket with its stainless uprights, load frame, twin gimballed burners on brass coils, three strapped fuel bottles and the hose run, with the flame plume modelled as fixed geometry. Overall 1.716 x 2.960 x 1.180 m (X x Y x Z), metre units, +Y up, +Z forward, resting on y=0. Named nodes on their own pivots: burner-left, burner-right, valve-1, valve-2, valve-3. Hot Air Balloon Festival / ballooning-std-v1: four canvas colours in plain invented gores and bands with no mark of any kind, wicker, leather and rope, stainless steel and brass, and the two tones of a summer field, with an embedded procedural timber map and no custom shaders. Rigid node-transform clips: tilt and spin. No skinning. No collision or navigation data.

## Use with three.js

```js
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { AnimationMixer } from 'three'

let mixer

const loader = new GLTFLoader()
loader.load('https://cdn.3dassets.dev/assets/38475/v1/model.glb', (gltf) => {
  scene.add(gltf.scene)
  mixer = new AnimationMixer(gltf.scene)
  mixer.clipAction(gltf.animations[0]).play()
})

// Call from your render loop; deltaSeconds is time since the previous frame.
function updateAssetAnimation(deltaSeconds) {
  mixer?.update(deltaSeconds)
}
```

## React Three Fiber

```jsx
import { useGLTF, useAnimations } from '@react-three/drei'
import { useEffect } from 'react'

export function BalloonBasketWithBurnerFrameHotAirBalloonFestival(props) {
  const { scene, animations } = useGLTF('https://cdn.3dassets.dev/assets/38475/v1/model.glb')
  const { actions, names } = useAnimations(animations, scene)
  useEffect(() => {
    const action = actions[names[0]]
    action?.reset().play()
    return () => { action?.stop() }
  }, [actions, names])
  return <primitive object={scene} {...props} />
}
useGLTF.preload('https://cdn.3dassets.dev/assets/38475/v1/model.glb')
```

## <model-viewer>

```html
<model-viewer src="https://cdn.3dassets.dev/assets/38475/v1/model.glb" alt="Balloon Basket with Burner Frame (Hot Air Balloon Festival)" camera-controls auto-rotate autoplay></model-viewer>
```

## Blender

```python
# Blender 4.x: File > Import > glTF 2.0, or from the Python console after downloading the file.
import bpy
bpy.ops.import_scene.gltf(filepath='model.glb')  # from https://cdn.3dassets.dev/assets/38475/v1/model.glb
# Metres and +Y up are converted to Blender's Z-up scene automatically.
# Clips arrive as actions; play them from the Dope Sheet > Action Editor.
```

## Godot

```gdscript
# Godot 4: copy model.glb into res://models/ and the editor imports it as a scene.
var packed := load("res://models/model.glb") as PackedScene
var model := packed.instantiate()
add_child(model)
var player := model.find_child("AnimationPlayer", true, false) as AnimationPlayer
player.play(player.get_animation_list()[0])
```

## Unity

```csharp
// Unity: import model.glb with glTFast (Package Manager: com.unity.cloud.gltfast) and drag the prefab in,
// or load it at runtime straight from the CDN:
using GLTFast;
var gltf = new GltfImport();
if (await gltf.Load("https://cdn.3dassets.dev/assets/38475/v1/model.glb")) await gltf.InstantiateMainSceneAsync(transform);
// Clips import as legacy AnimationClips on the root; GetComponent<Animation>().Play() starts the first.
```

---
JSON: https://3dassets.dev/api/v1/assets/hot-air-balloon-festival-balloon-basket-with-burner-fr-4d6ec787 · Loads with a plain GLTFLoader: no Draco/KTX2 loaders needed.