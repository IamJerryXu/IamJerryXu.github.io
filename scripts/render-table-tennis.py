"""Build an editable Blender scene and optional alternate Cycles plates.

From the repo root, run
blender -b --factory-startup -P scripts/render-table-tennis.py -- /tmp/off-duty
Append --plates to render both clean backgrounds alongside the .blend.
The game loads the checked-in WebP plates independently of Blender.
"""
import json
from pathlib import Path
import struct
import sys

import bpy


def build(source, directory, plates=False):
    # Work in a new scene, leaving the caller's scene and project untouched.
    scene = bpy.data.scenes.new("Off Duty")
    bpy.context.window.scene = scene
    bpy.ops.import_scene.gltf(filepath=str(source))
    data = source.read_bytes()
    doc = json.loads(data[20:20 + struct.unpack_from("<I", data, 12)[0]])
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1728
    scene.render.resolution_y = 1320
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world = bpy.data.worlds.new("Hall")
    scene.world.color = (.08, .1, .15)
    cameras = []
    for cam in doc["cameras"]:
        obj = scene.objects[cam["name"]]
        obj.data.sensor_fit = "VERTICAL"
        obj.data.angle_y = cam["perspective"]["yfov"]
        cameras.append(obj)
    scene.camera = cameras[1]
    for obj in scene.objects:
        if obj.type == "LIGHT":
            light = obj.data
            light.type = "AREA"
            light.shape = "RECTANGLE"
            light.size, light.size_y = 2.8, 1.15
            light.energy = 420 if obj.location.z > 3 else 260
            obj.rotation_euler = (0, 0, 0)
    bpy.ops.wm.save_as_mainfile(filepath=str(directory / "Off-Duty.blend"))
    if not plates:
        return
    # Keep the fixed posts and their clamps. The browser animates the rest.
    for obj in scene.objects:
        if obj.name.startswith(("Blade /", "Ball 40 mm", "Net warp", "Net weft", "Net binding")):
            obj.hide_render = True
    for camera, name in zip(cameras, ("overview", "eye")):
        scene.camera = camera
        scene.render.filepath = str(directory / (name + ".png"))
        bpy.ops.render.render(write_still=True, scene=scene.name)


if __name__ == "__main__":
    if not bpy.app.background or "--" not in sys.argv:
        raise SystemExit(__doc__)
    args = sys.argv[sys.argv.index("--") + 1:]
    source = Path(__file__).resolve().parents[1] / "demos/off-duty/court-assets/Off-Duty-Court.glb"
    output = Path(args[0]).expanduser().resolve()
    output.mkdir(parents=True, exist_ok=False)
    build(source, output, "--plates" in args)
