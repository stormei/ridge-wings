import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {airflowColor} from '../../flight/airflow-color.js';
import {thermalCoreOffset} from '../../flight/flight-recording.js';
import {thermallingReplayCues} from '../../flight/thermalling-replay-cues.js';

export function createThermalTurnView(canvas,{onCue,formatTime}){
 const ctx=canvas.getContext('2d'),tint=new Color3();
 const cueLayer=document.createElement('div');cueLayer.className='thermal-cue-layer';cueLayer.hidden=true;canvas.after(cueLayer);
 let tracks=[],radius=0,cueMarkers=[],selectedCue=null,selectedComparison=null;

 return {
  setVisible(visible){canvas.hidden=cueLayer.hidden=!visible;},
  selectCue(cue,comparison=null){
   selectedCue=cue;selectedComparison=comparison;
   for(const marker of cueMarkers)marker.button.setAttribute('aria-pressed',String(marker.cue===cue));
  },
  setTracks(segments){
   cueLayer.replaceChildren();cueMarkers=[];selectedCue=selectedComparison=null;
   tracks=segments.map(segment=>segment.map(sample=>{
    const offset=thermalCoreOffset(sample);
    return offset&&{...offset,colour:airflowColor(tint,sample.lift).toGammaSpace(true).toHexString()};
   }));
   if(tracks.length!==2||!tracks.every(track=>track.length>=2&&track.every(Boolean))){tracks=[];return false;}
   radius=Math.max(50,...tracks.flatMap(track=>track.map(p=>Math.hypot(p.east,p.north))));
   for(const [index,segment] of segments.entries())for(const cue of thermallingReplayCues(segment)){
    const turn=index===0?'Previous':'Latest',action=cue.action==='ease'?'Ease bank':'Tighten bank';
    const button=document.createElement('button');button.type='button';button.dataset.action=cue.action;
    button.textContent=`${index+1} ${action==='Ease bank'?'E':'T'}`;
    button.title=`${turn} turn · ${action} · ${formatTime(cue.t)}`;
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed','false');
    button.onclick=()=>onCue(cue,turn,action);
    cueLayer.append(button);cueMarkers.push({button,cue});
    for(const point of cue.ghost)radius=Math.max(radius,Math.hypot(point.east,point.north));
   }
   return true;
  },
  get cueCount(){return cueMarkers.length;},
  draw(cursor){
   if(!tracks.length||canvas.hidden)return;
   const width=canvas.clientWidth,height=canvas.clientHeight;
   if(width<1||height<1)return;
   const dpr=Math.min(devicePixelRatio,2),pixelWidth=Math.round(width*dpr),pixelHeight=Math.round(height*dpr);
   if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){canvas.width=pixelWidth;canvas.height=pixelHeight;}
   ctx.setTransform(dpr,0,0,dpr,0,0);
   const cx=width/2,cy=height/2;
   const extent=Math.max(radius,selectedComparison?.actualDistance??0);
   const scale=Math.min(width,height)*.36/extent;
   const x=p=>cx+p.east*scale,y=p=>cy-p.north*scale;

   ctx.fillStyle='#0b1d29';ctx.fillRect(0,0,width,height);
   ctx.strokeStyle='#8eafc138';ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(cx-extent*scale,cy);ctx.lineTo(cx+extent*scale,cy);
   ctx.moveTo(cx,cy-extent*scale);ctx.lineTo(cx,cy+extent*scale);ctx.stroke();
   ctx.font='12px system-ui';ctx.fillStyle='#a4bdca';ctx.textAlign='center';
   ctx.fillText('N',cx,cy-extent*scale-12);
   const step=[10,25,50,100,250,500,1000,2500,5000].find(value=>value>=extent/4)??Math.ceil(extent/20000)*5000;
   ctx.textAlign='left';
   for(let metres=step;metres<=extent;metres+=step){
    ctx.beginPath();ctx.arc(cx,cy,metres*scale,0,2*Math.PI);ctx.stroke();
    ctx.fillText(`${metres} m`,cx+6,cy+metres*scale-3);
   }

   // Paint the solid latest turn first so the previous turn's dashes stay visible where the two overlap.
   for(const index of [1,0]){
    const track=tracks[index];let distance=0;
    ctx.lineWidth=index===0?2.5:4;
    ctx.setLineDash(index===0?[7,6]:[]);
    for(let i=1;i<track.length;i++){
     const a=track[i-1],b=track[i],ax=x(a),ay=y(a),bx=x(b),by=y(b);
     const length=Math.hypot(bx-ax,by-ay);
     if(!length)continue;
     const gradient=ctx.createLinearGradient(ax,ay,bx,by);
     gradient.addColorStop(0,a.colour);gradient.addColorStop(1,b.colour);
     ctx.lineDashOffset=distance%13;
     ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(bx,by);
     if(index===0){ctx.strokeStyle='#0b1d29';ctx.lineWidth=6;ctx.stroke();ctx.lineWidth=2.5;}
     ctx.strokeStyle=gradient;ctx.stroke();
     distance+=length;
    }
   }
   ctx.setLineDash([]);ctx.lineDashOffset=0;
   if(selectedCue){
    const ghost=selectedCue.ghost,end=ghost.at(-1);
    ctx.beginPath();ctx.moveTo(x(ghost[0]),y(ghost[0]));
    for(const point of ghost.slice(1))ctx.lineTo(x(point),y(point));
    ctx.strokeStyle='#0b1d29';ctx.lineWidth=5;ctx.stroke();
    ctx.setLineDash([4,5]);ctx.strokeStyle='#e7eef4';ctx.lineWidth=2.5;ctx.stroke();
    ctx.setLineDash([]);
    const gx=x(end),gy=y(end);
    if(selectedComparison){
     const {actual,actualDistance,ghostDistance}=selectedComparison,ax=x(actual),ay=y(actual);
     ctx.lineWidth=1;ctx.strokeStyle='#e7eef490';ctx.setLineDash([3,4]);
     ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(gx,gy);ctx.stroke();
     ctx.setLineDash([]);ctx.strokeStyle='#ffd27d95';
     ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(ax,ay);ctx.stroke();
     ctx.strokeStyle='#e7eef4';ctx.lineWidth=1.5;
     ctx.beginPath();ctx.arc(gx,gy,7,0,2*Math.PI);ctx.stroke();
     ctx.beginPath();ctx.moveTo(ax,ay-5);ctx.lineTo(ax+5,ay);ctx.lineTo(ax,ay+5);ctx.lineTo(ax-5,ay);ctx.closePath();
     ctx.fillStyle='#ffd27d';ctx.fill();ctx.strokeStyle='#0b1d29';ctx.stroke();
     ctx.font='600 12px system-ui';ctx.lineWidth=3;ctx.strokeStyle='#0b1d29';
     const ghostLabel=`Ghost ${ghostDistance.toFixed(1)} m`,actualLabel=`Recorded ${actualDistance.toFixed(1)} m`;
     const ghostWidth=ctx.measureText(ghostLabel).width,actualWidth=ctx.measureText(actualLabel).width;
     const labelX=(left,textWidth)=>Math.max(4,Math.min(width-textWidth-4,left));
     const ghostLeft=labelX(gx<=ax?gx-12-ghostWidth:gx+12,ghostWidth);
     const actualLeft=labelX(gx<=ax?ax+12:ax-12-actualWidth,actualWidth);
     const actualY=actualLeft<ghostLeft+ghostWidth+4&&ghostLeft<actualLeft+actualWidth+4&&Math.abs(ay-gy)<16?ay+18:ay+4;
     ctx.fillStyle='#e7eef4';ctx.strokeText(ghostLabel,ghostLeft,gy+4);ctx.fillText(ghostLabel,ghostLeft,gy+4);
     ctx.fillStyle='#ffd27d';ctx.strokeText(actualLabel,actualLeft,actualY);ctx.fillText(actualLabel,actualLeft,actualY);
    }else{
     ctx.beginPath();ctx.arc(gx,gy,7,0,2*Math.PI);ctx.stroke();
    }
   }
   ctx.strokeStyle=ctx.fillStyle='#fff1ce';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.arc(cx,cy,9,0,2*Math.PI);ctx.stroke();
   ctx.beginPath();ctx.arc(cx,cy,2.5,0,2*Math.PI);ctx.fill();
   for(const {button,cue} of cueMarkers){
    button.style.left=`${x(cue)}px`;button.style.top=`${y(cue)}px`;
   }
   const offset=cursor&&thermalCoreOffset(cursor);
   if(!offset)return;
   ctx.save();ctx.translate(x(offset),y(offset));ctx.rotate(cursor.psi);
   ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,6);ctx.lineTo(0,3);ctx.lineTo(-7,6);ctx.closePath();
   ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle='#0b1d29';ctx.stroke();ctx.restore();
  }
 };
}
