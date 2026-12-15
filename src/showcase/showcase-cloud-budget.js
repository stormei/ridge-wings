// Wall-clock feedback for the showcase's 30 fps loop, not a GPU benchmark.
// Ignore loading/tab-resume spikes; hysteresis prevents resolution pumping.
export function createCloudBudget({initial=.6,ceiling=.7}={}){
 let scale=initial,samples=0,total=0,fastWindows=0;
 return {sample(milliseconds){
  if(!Number.isFinite(milliseconds)||milliseconds<1||milliseconds>200){samples=0;total=0;fastWindows=0;return null;}
  total+=milliseconds;
  if(++samples<90)return null;
  const mean=total/samples;total=0;samples=0;
  let next=scale;
  if(mean>45){next=Math.max(.45,scale-.05);fastWindows=0;}
  else if(mean<36){if(++fastWindows>=4){next=Math.min(ceiling,scale+.05);fastWindows=0;}}
  else fastWindows=0;
  next=Math.round(next*100)/100;
  if(next===scale)return null;
  scale=next;return scale;
 }};
}
