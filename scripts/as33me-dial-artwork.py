"""Draw the AS 33 Me metric airspeed and mechanical vario faces for the cockpit model."""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


SIZE = 1024
CENTER = SIZE / 2
DIAL = "#303337"
INK = "#f7f7ec"
OUTPUT = Path(__file__).resolve().parents[1] / "aircraft" / "as33-me" / "authoring"


def polar(radius, angle):
    angle = math.radians(angle)
    return (CENTER + radius * math.sin(angle), CENTER - radius * math.cos(angle))


def label(draw, xy, text, size):
    font = ImageFont.load_default(size=size)
    draw.text(xy, text, fill=INK, font=font, anchor="mm", stroke_width=1)


def arc(draw, radius, start, end, width, color):
    draw.arc((CENTER-radius, CENTER-radius, CENTER+radius, CENTER+radius),
             start-90, end-90, fill=color, width=width)


def tick(draw, angle, radius, length, width):
    draw.line((polar(radius, angle), polar(radius-length, angle)), fill=INK, width=width)


def airspeed():
    image = Image.new("RGB", (SIZE, SIZE), DIAL)
    draw = ImageDraw.Draw(image)
    # Matches the existing simulated pointer angular calibration.
    scale = [(40,-182),(60,-138),(80,-82),(100,-25),(120,22),
             (150,69),(200,144),(250,213),(300,269)]
    for (lo, start), (hi, end) in zip(scale, scale[1:]):
        for speed in range(lo, hi, 10):
            angle = start+(end-start)*(speed-lo)/(hi-lo)
            is_main = speed == lo
            radius = 449 if speed < 200 else 290
            tick(draw, angle, radius, 51 if is_main else 25, 11 if is_main else 6)
        label(draw, polar(363 if lo < 200 else 225, start), str(lo), 60)
    tick(draw, 269, 290, 50, 10)
    label(draw, polar(214, 269), "300", 56)
    arc(draw, 451, -177, 145, 6, "#deddd1")
    arc(draw, 462, -16, 146, 20, "#64af84")
    arc(draw, 302, 143, 263, 21, "#ebc649")
    tick_color = [(-35, "#edca62"),(-44, "#6797d8"),(269, "#d86659")]
    for angle, color in tick_color:
        r = 310 if angle > 200 else 465
        draw.line((polar(r+9,angle),polar(r-29,angle)),fill=color,width=15)
    label(draw, (CENTER, 345), "km/h", 35)
    label(draw, (CENTER, 395), "WINTER", 26)
    image.save(OUTPUT / "airspeed-face.png")


def variometer():
    image = Image.new("RGB", (SIZE, SIZE), DIAL)
    draw = ImageDraw.Draw(image)
    for value in range(-5,6):
        angle = -90+27.5*value
        tick(draw,angle,442,81,18)
        label(draw,polar(326,angle),str(abs(value)),85)
    for direction in (-1,1):
        endpoint = 512+direction*123
        draw.line(((512,512+direction*55),(512,endpoint)),fill=INK,width=12)
        draw.polygon(((512,endpoint+direction*15),(493,endpoint-direction*12),
                      (531,endpoint-direction*12)),fill=INK)
    label(draw,(512,513),"WINTER",30)
    label(draw,(741,499),"m/s",34)
    image.save(OUTPUT / "mechanical-vario-face.png")


if __name__ == "__main__":
    airspeed()
    variometer()
