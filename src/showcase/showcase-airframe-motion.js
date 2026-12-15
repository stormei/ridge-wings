// Authored showcase gusts, not the gameplay weather/flight dynamics model.
// Smooth seeded noise avoids an obvious repeated rocking cycle.
function noise(t,seed){
 const hash=n=>{const x=Math.sin(n*127.1+seed*311.7)*43758.5453;return (x-Math.floor(x))*2-1;};
 const i=Math.floor(t),f=t-i,u=f*f*f*(f*(f*6-15)+10);
 return hash(i)*(1-u)+hash(i+1)*u;
}
export function showcaseAirframeMotion(time,bank=0){
 const gust=.72*noise(time*.63,3)+.28*noise(time*1.71,7);
 const lateral=noise(time*.48,13);
 return {
  roll:lateral*.045+noise(time*1.1,17)*.012,
  pitch:gust*.018,
  heave:noise(time*.34,23)*.18,
  load:Math.min(1.8,1/Math.max(.7,Math.cos(bank))+.45*gust),
  differential:lateral*.8,
 };
}
