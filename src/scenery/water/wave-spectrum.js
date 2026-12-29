// Short fjord chop, not ocean swell. Keep slope energy while halving the
// physical wavelengths (and therefore the implied wave heights).
export const SPECTRAL_DOMAINS=[16,60];
export function fftStageIndices(index,span,size){
 const half=span/2,local=index%span,j=local%half;
 let a=index-local+j,b=a+half;
 if(span===2){
  const reverse=value=>{let r=0;for(let n=size;n>1;n/=2){r=r*2+value%2;value=Math.floor(value/2);}return r;};
  a=reverse(a);b=reverse(b);
 }
 return {a,b,angle:2*Math.PI*j/span,sign:local<half?1:-1};
}

// Seeded, fetch-limited Phillips-style spectrum. Thousands of independent
// complex amplitudes, not a small set of hand-picked wave carriers.
export function createFjordSpectrum(size,domain,seed=7139,{directionSpread=0,scaleVariation=0}={}){
 if(size<8||size>256||(size&(size-1)))throw new Error('FFT size must be a power of two from 8 to 256');
 let state=seed>>>0;
 const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296;};
 const raw=new Float64Array(size*size*2);let energy=0;
 const fine=domain===SPECTRAL_DOMAINS[0],knee=2*Math.PI/(fine?3:12),cutoff=2*Math.PI/(fine?.375:1.5);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const kx=2*Math.PI*(x<size/2?x:x-size)/domain,ky=2*Math.PI*(y<size/2?y:y-size)/domain;
  const k2=kx*kx+ky*ky;if(!k2||x===size/2||y===size/2)continue;
  const spread=Math.max(0,Math.min(1,directionSpread)),variation=Math.max(0,Math.min(1,scaleVariation));
  const direction=(1-spread)*(.12+.88*kx*kx/k2)+spread*.56;
  // Broaden the spectral band, with continuous radial weighting. Keep the
  // same RMS slope energy below, rather than making the surface stronger.
  const localKnee=knee/(1+variation*.8),localCutoff=cutoff*(1+variation*.35);
  const power=Math.exp(-localKnee*localKnee/k2-k2/(localCutoff*localCutoff))*direction/(k2*k2)*(kx>=0?1:.08);
  const radius=Math.sqrt(-2*Math.log(random())*power),phase=random()*2*Math.PI;
  const i=(y*size+x)*2;raw[i]=radius*Math.cos(phase);raw[i+1]=radius*Math.sin(phase);
  energy+=2*k2*(raw[i]*raw[i]+raw[i+1]*raw[i+1]);
 }
 const scale=(fine?.085:.045)/Math.sqrt(energy),data=new Float32Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4,j=((size-y)%size*size+(size-x)%size)*2;
  data[i]=raw[i/2]*scale;data[i+1]=raw[i/2+1]*scale;
  data[i+2]=raw[j]*scale;data[i+3]=-raw[j+1]*scale;
 }
 return data;
}

export const SHORT_SPECTRUM=Object.freeze({size:64,domainM:.75,gravity:9.81,tensionOverDensity:.000074,exposureS:1/60,budget:.8});
export function spectrumVariance(data,size,domain,exposureS=0){
 const full=[0,0],filtered=[0,0];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const kx=2*Math.PI*(x<size/2?x:x-size)/domain,ky=2*Math.PI*(y<size/2?y:y-size)/domain,k=Math.hypot(kx,ky),i=(y*size+x)*4;
  const power=2*(data[i]**2+data[i+1]**2),omega=Math.sqrt(9.81*k+.000074*k**3),phase=omega*exposureS*.5,sinc=phase?Math.sin(phase)/phase:1;
  for(let axis=0;axis<2;axis++){const v=power*[kx*kx,ky*ky][axis];full[axis]+=v;filtered[axis]+=v*sinc*sinc;}
 }
 return {full,filtered};
}
export function createShortSpectrumSeed(){
 const {size,domainM,exposureS}=SHORT_SPECTRUM;
 // The same seeded Phillips construction as the existing fjord, with its
 // physical wavelength band shifted into short gravity/capillary ripples.
 const data=createFjordSpectrum(size,16,14291,{directionSpread:.75});
 const initial=spectrumVariance(data,size,domainM),scale=1/Math.sqrt(initial.full[0]+initial.full[1]);
 for(let i=0;i<data.length;i++)data[i]*=scale;
 return {data,...spectrumVariance(data,size,domainM,exposureS)};
}
