"""Independent LAS fixture for RGB rasterisation and point filtering."""
import json,math,subprocess,sys,tempfile,unittest
from pathlib import Path
import laspy,numpy as np
from PIL import Image
from pyproj import Transformer
ROOT=Path(__file__).resolve().parents[1]
class RgbRasterTest(unittest.TestCase):
 def test_top_surface_withheld_and_outside_points(self):
  with tempfile.TemporaryDirectory() as temporary:
   root=Path(temporary);header=laspy.LasHeader(point_format=7,version='1.4');header.scales=np.array([.001,.001,.001]);header.offsets=np.array([360000.,6720000.,0.]);points=laspy.LasData(header)
   e=np.array([.1,.1,.6,.9,5.,.6]);s=np.array([.1,.1,.6,.9,5.,.6]);lon=6.4998+e/(111320*math.cos(math.radians(60.6381)));lat=60.6381-s/111320
   points.x,points.y=Transformer.from_crs(4326,25832,always_xy=True).transform(lon,lat);points.z=np.array([1,3,2,4,5,9])
   points.red=np.array([20,250,100,90,80,1],dtype=np.uint16)*256;points.green=np.array([30,40,110,100,90,1],dtype=np.uint16)*256;points.blue=np.array([40,50,120,110,100,1],dtype=np.uint16)*256;points.withheld=np.array([0,0,0,0,0,1],dtype=np.uint8);points.write(root/'input.las')
   subprocess.run([sys.executable,str(ROOT/'scripts/rasterize-voss-rgb.py'),'--input',str(root),'--output',str(root/'out'),'--bounds','0','0','1','1','--project','Synthetic quality fixture'],check=True,stdout=subprocess.DEVNULL)
   image=np.asarray(Image.open(root/'out/texture.png'))
   self.assertEqual(tuple(image[0,0,:3]),(250,40,50));self.assertEqual(tuple(image[2,2,:3]),(100,110,120))
   meta=json.loads((root/'out/manifest.json').read_text());self.assertEqual(meta['pointsInBounds'],4);self.assertEqual(meta['rgbDivisors'],[256])
if __name__=='__main__':unittest.main()
