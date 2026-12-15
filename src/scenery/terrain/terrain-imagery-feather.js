export function featherImageryDetail(source,fadeFraction,reduction=8,makeCanvas=(width,height)=>{const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;return canvas;}){
 const size=source.width,smallSize=Math.max(128,Math.round(size/reduction)),small=makeCanvas(smallSize,smallSize),result=makeCanvas(size,size);
 const smallContext=small.getContext('2d',{willReadFrequently:true});smallContext.imageSmoothingEnabled=true;smallContext.imageSmoothingQuality='high';smallContext.drawImage(source,0,0,small.width,small.height);
 const context=result.getContext('2d',{willReadFrequently:true});context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';context.drawImage(small,0,0,size,size);
 const edge=Math.max(24,Math.round(size*fadeFraction)),bands=12;
 for(let band=0;band<bands;band++){const outer=Math.round(edge*band/bands),inner=Math.round(edge*(band+1)/bands);context.save();context.beginPath();context.rect(outer,outer,size-outer*2,size-outer*2);context.rect(inner,inner,size-inner*2,size-inner*2);context.clip('evenodd');context.globalAlpha=(band+.5)/bands;context.drawImage(source,0,0);context.restore()}
 context.drawImage(source,edge,edge,size-edge*2,size-edge*2,edge,edge,size-edge*2,size-edge*2);return result;
}
