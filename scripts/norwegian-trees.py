"""Extract model inputs from Norwegian FOR-instance v1 ULS. CC BY 4.0.
Puliti et al. https://doi.org/10.5281/zenodo.8287792
Run from repository root with Python 3.13, numpy and laspy.
"""
from pathlib import Path
from hashlib import sha256
import io
import json
import subprocess
import sys
import zlib

import laspy
import numpy as np

root = Path("tmp/no40")
root.mkdir(parents=True, exist_ok=True)
url = "https://zenodo.org/records/8287792/files/FORinstance_dataset.zip"
# Pinned ZIP member ranges avoid downloading the unrelated campaigns.
ranges = {
    "plot10": (95425388, 140423331, "a2271ea0ae4b53e79062709c6d8c942171738e57d8dcbe311b950faf8444bf7e"),
    "plot23": (892403873, 1006563108, "1ad7ba7655bc4ac507eaaabbc0160aaf8b8c9d3b60c41ec5a9e2f45d670b794b"),
}
# treeSP, plotID, treeID, scan height in metres. The same species order
# is used by bake-botanical. Heights are from the LAS returns. See docs/engineering/enlb-norway.md.
trees = [
    [(3, 1, 25.47), (10, 2, 25.08), (3, 10, 25.38), (10, 12, 24.28)],  # Norway spruce
    [(10, 1, 24.61), (10, 9, 23.81), (10, 15, 21.27), (10, 11, 22.34)],  # Scots pine
    [(2, 21, 23.52), (3, 6, 22.31), (3, 12, 21.86), (2, 3, 20.48)],  # birch
]


def load(plot):
    name = "plot10" if plot == 10 else "plot23"
    start, end, digest = ranges[name]
    path = root / name
    if not path.exists() and "--download" in sys.argv:
        subprocess.run(["curl", "-fsSL", "--range", f"{start}-{end}", "--retry", "3",
                        "--max-filesize", str(end-start+1), url, "-o", str(path)], check=True)
    payload = path.read_bytes()
    if sha256(payload).hexdigest() != digest:
        raise ValueError(f"Unexpected FOR-instance range {name}")
    offset = 55686583 if plot == 3 else 0
    member = f"NIBIO/plot_{plot}_annotated.las".encode()
    if not payload[offset+30:].startswith(member):
        raise ValueError("Unexpected member")
    return laspy.read(io.BytesIO(zlib.decompress(payload[offset+30+len(member):], -15)))


def extract(xyz, label, species, height):
    low = xyz[:, 2].min()
    assert abs(np.ptp(xyz[:, 2])-height) < .01
    y = (xyz[:, 2]-low)/height
    planar = xyz[:, :2]
    # Measured stem sections, linearly filled where obscured by foliage.
    wood = label == 4
    nodes = []
    for h in np.linspace(0, 1, 26):
        section = planar[wood & (np.abs(y-h) < .025)]
        if len(section) >= 3:
            nodes.append([h, *np.median(section, axis=0)])
    assert len(nodes) >= 6
    samples = np.array(nodes)
    heights = np.linspace(0, 1, 26)
    x, z = [np.interp(heights, samples[:, 0], v) for v in samples[:, 1:].T]
    center = np.array([x[0], z[0]])
    # Use crown returns, excluding isolated low outliers. Thin repeat
    # laser hits to one per occupied 8 cm voxel before stratifying.
    foliage = xyz[label == 5]
    _, ids = np.unique(np.floor((foliage-foliage.min(0))/.08).astype('i4'), axis=0, return_index=True)
    points = foliage[ids]
    v = (points[:, 2]-low)/height
    keep = v >= max(.09, np.quantile(v,.02)-.075)
    p = points[keep, :2]-center
    v = v[keep]
    # Limit the effect of leaning stems on tree diameter. Preserve the
    # lean itself and allow a little more width at open crown edges.
    axis = np.column_stack((np.interp(v,heights,x),np.interp(v,heights,z)))-center
    width = max(2*np.quantile(np.abs(p-axis),.996),1.55*np.quantile(np.abs(p),.997))
    keep = np.max(np.abs(p),axis=1) <= width*.57
    crown = np.column_stack((p[:, 0]/width,v,p[:, 1]/width))[keep]
    stem = np.column_stack(((x-x[0])/width,heights,(z-z[0])/width))
    count = min(len(crown),12288)
    assert count > 1000 and np.max(np.abs(stem[:,[0,2]])) < .5
    crown = crown[np.linspace(0,len(crown)-1,count,dtype=int)]
    print(species, height, round(width,2), count, np.quantile(crown[:,1],[.03,.5,.98]).round(2))
    return dict(points=crown.round(5).tolist(),stem=stem.round(5).tolist())


result = [[None]*4 for _ in trees]
for plot in (2,3,10):
    cloud = load(plot)
    for k, selections in enumerate(trees):
        for form, (pid, tid, height) in enumerate(selections):
            if pid == plot:
                selected = cloud.treeID == tid
                assert np.all(cloud.treeSP[selected] == k+1)
                result[k][form] = extract(cloud.xyz[selected], np.asarray(cloud.classification)[selected], k+1, height)
    del cloud
masters = [dict(**row[0],variants=row[1:]) for row in result]
(root/"masters.json").write_text(json.dumps(masters,separators=(',',':'))+'\n')
