export function imageryFeatherWidth(size,fadeFraction){
 return Math.max(24,Math.round(size*fadeFraction));
}

function canvas2D(width,height){
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=height;
 return canvas;
}

function smoothContext(canvas){
 const context=canvas.getContext('2d',{willReadFrequently:true});
 context.imageSmoothingEnabled=true;
 context.imageSmoothingQuality='high';
 return context;
}

// Use the same reduction and sampling grid for all strips. Translating the
// output, rather than rescaling each crop, keeps the filter phase and edge
// weights identical to a full feather. The output canvas clips the rest.
export function featherImageryPatches(source,fadeFraction,reduction=8,makeCanvas=canvas2D,patches){
 const size=source.width,smallSize=Math.max(128,Math.round(size/reduction));
 const edge=imageryFeatherWidth(size,fadeFraction),bands=12;
 const small=makeCanvas(smallSize,smallSize);
 smoothContext(small).drawImage(source,0,0,smallSize,smallSize);
 return patches.map(({x,y,width,height})=>{
  const feather=makeCanvas(width,height),context=smoothContext(feather);
  if(x>=edge&&y>=edge&&x+width<=size-edge&&y+height<=size-edge){
   context.drawImage(source,x,y,width,height,0,0,width,height);
   return {x,y,feather};
  }
  context.save();
  context.translate(-x,-y);
  context.drawImage(small,0,0,size,size);
  for(let band=0;band<bands;band++){
   const outer=Math.round(edge*band/bands),inner=Math.round(edge*(band+1)/bands);
   context.save();context.beginPath();
   context.rect(outer,outer,size-outer*2,size-outer*2);
   context.rect(inner,inner,size-inner*2,size-inner*2);
   context.clip('evenodd');
   context.globalAlpha=(band+.5)/bands;
   context.drawImage(source,0,0);
   context.restore();
  }
  context.drawImage(source,edge,edge,size-edge*2,size-edge*2,edge,edge,size-edge*2,size-edge*2);
  context.restore();
  return {x,y,feather};
 });
}

export function featherImageryDetail(source,fadeFraction,reduction=8,makeCanvas=canvas2D){
 const full={x:0,y:0,width:source.width,height:source.height};
 return featherImageryPatches(source,fadeFraction,reduction,makeCanvas,[full])[0].feather;
}
