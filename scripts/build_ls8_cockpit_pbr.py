"""Build a conservative LS8 cockpit roughness atlas from FlightGear artwork.

The source diffuse is retained unchanged. This derives only broad finish
variation and fine edge response; geometry-specific depth remains in the
separate baked AO atlas and runtime meshes.
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/source/flightgear-ls8/Models/interior.png"
OUTPUT = ROOT / "public/textures/aircraft/ls8-cockpit-roughness.png"


def main() -> None:
    image = Image.open(SOURCE).convert("RGB")
    luminance = image.convert("L")
    broad = luminance.filter(ImageFilter.GaussianBlur(10))
    fine = ImageChops.difference(luminance, luminance.filter(ImageFilter.GaussianBlur(1.4)))
    pixels = []
    for value, broad_value, edge in zip(luminance.getdata(), broad.getdata(), fine.getdata()):
        # Dark upholstery/rubber remains matte; brighter painted controls and
        # worn high points become subtly smoother without looking metallic.
        roughness = 236 - max(0, broad_value - 92) * 0.16 - min(edge, 42) * 0.32
        roughness += max(0, 58 - value) * 0.07
        pixels.append(max(194, min(246, round(roughness))))
    roughness_image = Image.new("L", image.size)
    roughness_image.putdata(pixels)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    roughness_image.save(OUTPUT, optimize=True)
    print(f"Wrote {OUTPUT} ({image.width}x{image.height})")


if __name__ == "__main__":
    main()
