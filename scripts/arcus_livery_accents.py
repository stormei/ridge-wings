"""Original cosmetic pinstripe accents; no registration/safety lettering.

Shares the existing bilateral fuselage and upper-inboard-wing atlas charts.
Logical pixels are bottom-up, matching Blender image buffers and the bake.
"""
import numpy as np

def livery_mask(width, height):
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    u, v = (xx+.5)/width, (yy+.5)/height
    mask = np.zeros((height, width), np.float32)
    # Fine aft-shoulder line, separate from the existing HB-2526 registration.
    z, y = -4.95+u*8.50, -.55+v*2*1.10
    t = np.clip((z+1.45)/.85, 0, 1)
    line = np.clip(.5+(.008*np.sin(np.pi*t)-np.abs(y-(.105+.018*t)))/.004, 0, 1)
    mask = np.maximum(mask, line*(v<.5)*(z>-1.45)*(z<-.60))
    # Two short tapered orange strokes on each upper wing root. The single
    # upper-wing chart supplies both sides; the underside remains unmarked.
    span, chord = .18+u*2*1.42, -.45+(v-.5)*2*1.55
    t = np.clip((span-.78)/.44, 0, 1)
    for offset in (0., .045):
        centre = .14+.10*t+offset
        stroke = np.clip(.5+(.007*(1-t)-np.abs(chord-centre))/.003, 0, 1)
        mask = np.maximum(mask, stroke*(v>=.5)*(u<.5)*(span>.78)*(span<1.22))
    return mask
