import bpy
from pathlib import Path

project = Path(__file__).resolve().parents[1]
model_dir = project / "public" / "models" / "sailplane"
model_dir.mkdir(parents=True, exist_ok=True)

texture = bpy.data.images.get("FLFRTS.JPG")
if texture is None:
    raise RuntimeError("Embedded FLFRTS.JPG texture was not found")

texture_path = model_dir / "FLFRTS.jpg"
texture.save_render(str(texture_path))
texture.filepath = str(texture_path)

fuselage = bpy.data.materials["FUSELAGE"]
fuselage.use_nodes = True
nodes = fuselage.node_tree.nodes
nodes.clear()
output = nodes.new("ShaderNodeOutputMaterial")
shader = nodes.new("ShaderNodeBsdfPrincipled")
image = nodes.new("ShaderNodeTexImage")
image.image = texture
image.interpolation = "Linear"
shader.inputs["Roughness"].default_value = 0.32
shader.inputs["Metallic"].default_value = 0.02
fuselage.node_tree.links.new(image.outputs["Color"], shader.inputs["Base Color"])
fuselage.node_tree.links.new(shader.outputs["BSDF"], output.inputs["Surface"])

pilot_material = bpy.data.materials.get("PILOT_TEXTURE") or bpy.data.materials.new("PILOT_TEXTURE")
pilot_material.use_nodes = True
pilot_nodes = pilot_material.node_tree.nodes
pilot_nodes.clear()
pilot_output = pilot_nodes.new("ShaderNodeOutputMaterial")
pilot_shader = pilot_nodes.new("ShaderNodeBsdfPrincipled")
pilot_image = pilot_nodes.new("ShaderNodeTexImage")
pilot_image.image = texture
pilot_shader.inputs["Roughness"].default_value = 0.72
pilot_material.node_tree.links.new(pilot_image.outputs["Color"], pilot_shader.inputs["Base Color"])
pilot_material.node_tree.links.new(pilot_shader.outputs["BSDF"], pilot_output.inputs["Surface"])
bpy.data.objects["PILOT"].data.materials.clear()
bpy.data.objects["PILOT"].data.materials.append(pilot_material)

gear = bpy.data.materials["GEAR"]
gear.diffuse_color = (0.025, 0.035, 0.045, 1.0)
glass = bpy.data.materials["GLASS"]
glass.diffuse_color = (0.04, 0.15, 0.22, 0.48)
glass.surface_render_method = "DITHERED"

bpy.ops.object.select_all(action="DESELECT")
for obj in bpy.context.scene.objects:
    if obj.type == "MESH":
        obj.select_set(True)

bpy.ops.export_scene.gltf(
    filepath=str(model_dir / "glider.glb"),
    export_format="GLB",
    export_apply=True,
    use_selection=True,
)
