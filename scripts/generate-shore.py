"""Render the original OpenSource Radar shoreline as a two-times pixel raster."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image

rng = np.random.default_rng(706)
w, h = 1056, 600
y, x = np.mgrid[0:h, 0:w].astype(float)
u, v = x / w, y / h

def texture(width, height, mode=Image.Resampling.BICUBIC):
    grain = Image.fromarray(rng.integers(0, 256, (height, width), dtype=np.uint8))
    return (np.asarray(grain.resize((w, h), mode), dtype=float) - 128) / 128

grain = texture(210, 140)
fine = texture(w, h)
currents = texture(54, 24)
broad = texture(11, 7)
edge = .31 + .077*np.sin(5*u+.1) - .245*u + .018*np.sin(15*u+.45) + .008*np.sin(43*u) + .005*np.sin(110*u)
distance = (v - edge)*h + 2.1*grain + 1.3*currents
water = np.clip((distance+145)/142, 0, 1)
deep = np.array([42, 57, 60])
shallows = np.array([110, 125, 123])
sand = np.array([190, 183, 171])
scene = deep + water[...,None]*(shallows-deep)
sandShade = (5*grain + 8*broad + 5*fine + 3*currents + 13*v)[...,None]
wet = np.clip((distance+2)/48, 0, 1)
beach = sand + sandShade - (1-wet[...,None])*[25, 23, 21]
foam = np.maximum(np.exp(-((distance+.4)/2.5)**2)*.62,
    np.exp(-((distance+13+3.2*currents)/3.1)**2)*.32)
weave = (np.sin(distance*.51 + currents*5)*currents+grain)*np.exp(-((distance+29)/42)**2)
scene += (7*grain + 7*fine + 8*broad + 12*weave)[...,None]
blend = np.clip((distance+1)/4, 0, 1)[...,None]
scene = scene*(1-blend) + beach*blend
scene = scene*(1-foam[...,None]) + np.array([220, 224, 213])*foam[...,None]
# Broken receding bands and discrete dithering add detail without stretching the raster.
for offset, strength, width in [(-36, .12, 2.6), (-18, .24, 1.9), (6, .14, 1.5)]:
    ripple = np.exp(-((distance-offset+3*currents+2.5*grain)/width)**2)
    amount = (ripple*np.clip(.60+grain,0,1)*strength)[...,None]
    scene = scene*(1-amount)+np.array([219,223,212])*amount
checker = ((x.astype(int)+y.astype(int)) % 2)*2-1
scene += (checker*2+fine*3)[...,None]
pixels = np.clip(np.round(scene / 3)*3,0,255).astype(np.uint8)
im = Image.fromarray(pixels)
im.save(Path(sys.argv[1]), 'WEBP', quality=77, method=6)

# Match the animated foam coordinates to the same raster shoreline curve.
points = [(int(i),round(float(edge[0,i])*h,1)) for i in range(0,w,6)]
points.append((w,round(float(edge[0,-1])*h,1)))
line = " ".join(f"{x},{y+1:.1f}" for x,y in points)
Path(sys.argv[1]).with_name("foam.svg").write_text(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">'
    f'<defs><polyline id="edge" points="{line}"/></defs>'
    '<g fill="none" stroke="#e5ece2" stroke-width="1.35" stroke-dasharray="7 1 3 4 12 2 9 6 4 7">'
    '<use href="#edge" y="-15" opacity=".29" stroke-dashoffset="7"/>'
    '<use href="#edge" opacity=".68"/>'
    '<use href="#edge" y="5" opacity=".32" stroke-dashoffset="14"/>'
    '</g></svg>'
)
