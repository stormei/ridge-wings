// Commands are independent of mesh names, aircraft systems and DOM input.
const wrap=(v,n)=>((v%n)+n)%n;
const ranges={zoom:[.25,16],mc:[0,5],brightness:[0,1]};
export function navigationAction(s,name,direction=1){
 direction=direction<0?-1:1;
 const set=(key,value)=>s[key]=Math.max(ranges[key][0],Math.min(ranges[key][1],value));
  if(name==='navPage')s.navPage=wrap(s.navPage+direction,3);
  else if(name==='mapStyle'){if(s.navPage===0)s.mapStyle=wrap(s.mapStyle+direction,3);}
  else if(name==='waypoint'){if(s.navPage!==1)s.waypoint=wrap(s.waypoint+direction,s.inGame&&s.taskPoints?.length?s.taskPoints.length:3);}
  else if(name==='zoom'){if(s.navPage===0)set('zoom',s.zoom*(direction>0?.8:1.25));}
  else if(name.startsWith('navButton:')){const i=Number(name.split(':')[1]);if(i===5)s.navPage=s.navPage===0?2:0;else if(s.navPage===0){if(i===1)s.navNorthUp=!s.navNorthUp;else if(i===2)s.thermalOverlay=!s.thermalOverlay;else if(i===3||i===4)set('mc',s.mc+(i===3?-.5:.5));else if(i===6||i===7)set('brightness',s.brightness+(i===6?-.1:.1));else if(i===8)s.navGrid=!s.navGrid;else return false;}}
  else if(name==='navCard')s.navCard=!s.navCard;
  else if(name==='mc')set('mc',s.mc+direction*.1);
  else return undefined;
  return true;
}
