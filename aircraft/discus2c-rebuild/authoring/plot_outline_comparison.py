from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
import numpy as np,json
root=Path('reference-only/discus-msfs/comparison');W=1600;H=1000;canvas=Image.new('RGB',(1600,1560),'#10171f');draw=ImageDraw.Draw(canvas);fontpath='/System/Library/Fonts/Supplemental/Arial.ttf'
font=ImageFont.truetype(fontpath,26);small=ImageFont.truetype(fontpath,19);titlefont=ImageFont.truetype(fontpath,32)
draw.text((35,20),'Discus exterior: aligned outline comparison',font=titlefont,fill='white');draw.text((35,65),'Grey: overlap    Orange: imported reference only    Cyan: rebuilt only',font=small,fill='#d9e1e7')
report={}
for i,name in enumerate(['top','side','front']):
 a=np.asarray(Image.open(root/(name+'-reference.png')).convert('RGBA'))[:,:,3]>127;b=np.asarray(Image.open(root/(name+'-rebuilt.png')).convert('RGBA'))[:,:,3]>127
 rgb=np.zeros((H,W,3),dtype=np.uint8);rgb[:]=[16,23,31];rgb[a&b]=[180,192,200];rgb[a&~b]=[255,145,50];rgb[b&~a]=[44,207,239]
 image=Image.fromarray(rgb);ys,xs=np.where(a|b);box=(0,max(0,ys.min()-25),W,min(H,ys.max()+26));image=image.crop(box)
 targeth=440;image.thumbnail((1500,targeth));canvas.paste(image,((W-image.width)//2,130+i*470+(targeth-image.height)//2));draw.text((35,110+i*470),name.upper(),font=font,fill='white')
 report[name]={'silhouette_iou':int((a&b).sum())/int((a|b).sum()),'reference_area_px':int(a.sum()),'rebuilt_area_px':int(b.sum()),'note':'Orthographic binary-outline overlap. This is not a 3D accuracy or identity percentage.'}
canvas.save(root/'outline-comparison.png');(root/'outline-comparison.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
