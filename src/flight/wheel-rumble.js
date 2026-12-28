// Grip amplitudes, not aircraft forces. Texture follows metres travelled
// at physics rate, with envelopes wide enough for the 65 ms motor refresh.
export const surfaceLabels={dry:'Dry asphalt',wet:'Wet asphalt',asphalt:'Asphalt',
 concrete:'Concrete',gravel:'Gravel',grass:'Grass'};

export function wheelSurface(onStrip,material){
 if(!onStrip)return 'grass';
 return material==='dry'||!material?'asphalt':material;
}

export function wheelRumble(out,material,speed,distance){
 out.wheelStrong=out.wheelWeak=0;
 if(!material||speed<=.5)return;
 const gain=Math.min(1,(speed-.5)/3)*(.66+.34*Math.min(1,speed/24));
 switch(material){
  case 'concrete':{
   // Expansion joints at 5 m intervals. A broad low pulse and a short click.
   const age=distance%5/speed;
   out.wheelStrong=gain*(.13+.76*Math.exp(-age/.088));
   out.wheelWeak=gain*(.11+.48*Math.exp(-age/.045));
   break;
  }
  case 'gravel':{
   // A repeatable series of loose patches, strongest in the fast motor.
   const seed=Math.imul(Math.floor(distance/1.3),0x9e3779b1);
   const grit=(Math.imul(seed^(seed>>>16),0x85ebca6b)>>>0)/4294967296;
   out.wheelStrong=gain*(.23+.32*grit);
   out.wheelWeak=gain*(.47+.52*grit);
   break;
  }
  case 'grass':
   out.wheelStrong=gain*(.68+.19*Math.sin(distance*.57)+.12*Math.sin(distance*1.27));
   out.wheelWeak=gain*(.18+.08*Math.sin(distance*1.8));
   break;
  default:
   out.wheelStrong=gain*(.19+.025*Math.sin(distance*.81));
   out.wheelWeak=gain*(.31+.04*Math.sin(distance*1.29));
 }
}
