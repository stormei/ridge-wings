const HALF_EXTENT_M=8000;
export {HALF_EXTENT_M as BJORLI_DTM10_HALF_EXTENT_M};
const HEIGHT_OFFSET_DM=1000;
let data=null,width=0,height=0;
export function bjorliDtm10Grid(){return data?{data,width,height}:null;}

export async function loadBjorliDtm10(){
 if(data)return;
 const image=await new Promise((resolve,reject)=>{const value=new Image();value.onload=()=>resolve(value);value.onerror=reject;value.src='/terrain/bjorli-dtm10.png'});
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
 data=context.getImageData(0,0,canvas.width,canvas.height).data;width=canvas.width;height=canvas.height;
}

export function sampleDtm10Grid(data,width,height,east,south){
 if(!data||Math.abs(east)>HALF_EXTENT_M||Math.abs(south)>HALF_EXTENT_M)return null;
 const pixelHeight=(x,y)=>{const offset=(y*width+x)*4;return ((data[offset]<<8)|data[offset+1])-HEIGHT_OFFSET_DM;};
 const px=(east+HALF_EXTENT_M)/(HALF_EXTENT_M*2)*(width-1),py=(south+HALF_EXTENT_M)/(HALF_EXTENT_M*2)*(height-1);
 const x0=Math.max(0,Math.min(width-2,Math.floor(px))),y0=Math.max(0,Math.min(height-2,Math.floor(py))),sx=px-x0,sy=py-y0;
 const top=pixelHeight(x0,y0)*(1-sx)+pixelHeight(x0+1,y0)*sx,bottom=pixelHeight(x0,y0+1)*(1-sx)+pixelHeight(x0+1,y0+1)*sx;
 return(top*(1-sy)+bottom*sy)/10;
}
export function sampleBjorliDtm10(east,south){return sampleDtm10Grid(data,width,height,east,south);}

export function isBjorliDtm10Ready(){return data!==null}
