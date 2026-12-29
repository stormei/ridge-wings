// Optical defaults from @takram/three-clouds 0.7.6, MIT.
// See public/assets/takram-notices.txt. Heights are local metres.
function layer(channel,shapeAmount,shapeDetailAmount,coverageFilterWidth,shadow){
  return {channel,shapeAmount,shapeDetailAmount,coverageFilterWidth,shadow,
    weatherExponent:1,shapeAlteringBias:.35,altitude:0,height:0,densityScale:0,
    densityProfile:{expTerm:0,exponent:0,linearTerm:.75,constantTerm:.25}};
}

export function createCloudProfile(){
  const shallow=layer('r',1,1,.6,true),tall=layer('g',1,1,.6,true);
  const high=layer('b',.4,0,.5,false),middle=layer('b',.8,.25,.55,false);
  high.height=500;
  middle.altitude=3500;
  middle.densityProfile.linearTerm=.2;
  middle.densityProfile.constantTerm=.6;
  const layers=[shallow,tall,high,middle];
  return ({base,depth,highBase,highCover,midCover})=>{
    shallow.altitude=tall.altitude=base;
    shallow.height=Math.max(.001,.55*depth);
    tall.height=Math.max(.001,depth);
    shallow.densityScale=tall.densityScale=depth<=0?0:.2;
    high.altitude=highBase;
    high.densityScale=highCover<=0?0:.003;
    middle.shadow=midCover>0;
    middle.height=middle.shadow?650:0;
    middle.densityScale=middle.shadow?.04:0;
    return layers;
  };
}
