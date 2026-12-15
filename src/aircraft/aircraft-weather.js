const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
// Cirrus is excluded from the spatial shadow atlas. Keep its broad
// attenuation even when the aircraft has direct line of sight between cumuli.
export function highCloudTransmission(cover,base,altitude){
 return 1-.2*clamp(cover)*(1-smooth((altitude-base)/500));
}
// Coverage/altitude approximation, not a readback of Takram's shadow atlas.
// Keep sunlight above the cloud tops and transition continuously through them.
export function aircraftWeather({cover,highCover,midCover=0,highBase=6500,base,depth,altitude,sunHeight}){
 const below=1-smooth((altitude-base)/Math.max(1,depth));
 const coverage=(depth>0?clamp(cover):0)*below;
 const overcast=smooth((coverage-.35)/.6);
 const middle=clamp(midCover)*(1-smooth((altitude-3500)/650));
 const direct=(1-.94*overcast)*(1-.55*middle)*highCloudTransmission(highCover,highBase,altitude);
 const daylight=smooth((sunHeight+.06)/.22);
 return {coverage,direct,diffuse:(.35+.65*daylight)*(1+.6*overcast+.16*middle),overcast};
}
