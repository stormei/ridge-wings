"""Apply the local bare-rock surface survey to the crest DTM before the shadow bakes."""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("crest_dtm", help="Original Kartverket float DTM export")
parser.add_argument("crest_dom", help="Local float DOM export described in source.txt")
args = parser.parse_args()
path = Path(__file__).resolve().parents[1] / "public/terrain/trollveggen/crest-dtm.png"
rgb = np.array(Image.open(path).convert("RGB"))
ground = np.asarray(Image.open(args.crest_dtm))
surface = np.asarray(Image.open(args.crest_dom))
if ground.shape != (2300,2200) or surface.shape != (1558,1545):
    raise ValueError("Expected the original georeferenced export grids")

rows, cols = np.mgrid[860:1241,860:1181]
lat = 62.494-(rows+.5)*.021/2300
lon = 7.700+(cols+.5)*.044/2200
u = (lon-7.705)*1545/.030-.5
v = (62.491-lat)*1558/.014-.5
i,j = np.floor(u).astype(int),np.floor(v).astype(int)
fx,fy = u-i,v-j
measured = ((1-fy)*((1-fx)*surface[j,i]+fx*surface[j,i+1]) +
            fy*((1-fx)*surface[j+1,i]+fx*surface[j+1,i+1]))
delta = measured-ground[rows,cols]
# Reject isolated returns and large discrepancies across near-vertical faces.
# Neither raster locates those sides reliably enough to move the ridgeline.
windows = np.lib.stride_tricks.sliding_window_view(np.pad(delta,1,mode="edge"),(3,3))
median = np.median(windows,axis=(-1,-2))
agreement = np.clip((8-np.abs(delta-median))/6,0,1)*np.clip((25-np.abs(delta))/10,0,1)
radius = np.hypot((cols-1020)/160,(rows-1050)/190)
weight = np.clip((1-radius)/.38,0,1)
corrected = np.rint((ground[rows,cols]+delta*agreement*weight**2*(3-2*weight))*10).astype(np.uint16)
rgb[rows,cols,0] = corrected >> 8
rgb[rows,cols,1] = corrected & 255
Image.fromarray(rgb).save(path)
