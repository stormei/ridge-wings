// Keep pavement selection independent of the field79 forest and sky trials.
export function scannedPavement(search){
 const params=new URLSearchParams(search);
 return params.get('terrainM4')==='1'&&params.get('terrainM83')!=='0';
}
export const pavement83=scannedPavement(globalThis.location?.search);

// The strip's alpha channel stores exposed aggregate (1) versus smoother
// sealed bitumen (0). Narrow joint coverage integrates across a texel.
// All widths are metres. The actual paving schedule is unknown.
export function pavingRow(pixels,w,j,along,drift,rough){
 const pitch=12/w;
 const start=j*w*4;
 const shift=.045*Math.sin(along*.051)+rough*.06;
 const end=Math.min(along,850-along);
 const landing=Math.min(1,end/34)*Math.max(0,1-end/255);
 const abrasion=.26+.68*landing;
 for(let i=0;i<w;i++){
  const k=start+i*4,x=(i+.5)*pitch-6;
  const grain=pixels[k+2]/255-.5;
  const centre=x-drift;
  const track=Math.abs(Math.abs(centre)-.98);
  const tyres=Math.max(0,1-track/.32)*abrasion;
  const rubber=tyres*(.8+.3*grain);
  // Three paving runs, with the centre run uninterrupted by wheel paths.
  const joint=Math.abs(Math.abs(x-shift)-2.04+grain*.025);
  const seal=Math.max(0,Math.min(1,(.042+pitch*.5-joint)/pitch));
  const coarse=Math.max(0,1-joint/.19);
  const oxidised=Math.min(1,Math.max(0,(Math.abs(x)-2.1)*.35));
  const edge=pixels[k+1]/255;
  const film=Math.max(seal*(.63+rough*.37),rubber);
  pixels[k+3]=255*(1-film);
  pixels[k]*=1+.06*oxidised+.13*coarse-.13*rubber-.21*seal+.1*edge*grain;
 }
}
