export interface SpectrumSettings {
 size: number;
 domainMeters: number;
 minWavelength: number;
 maxWavelength: number;
 band?: 'short' | 'medium' | 'long';
}
export const ADVANCED_SPECTRA: readonly SpectrumSettings[] = [
 {size:256,domainMeters:32,minWavelength:.35,maxWavelength:5,band:'short'},
 {size:256,domainMeters:128,minWavelength:3,maxWavelength:20,band:'medium'},
 {size:256,domainMeters:512,minWavelength:12,maxWavelength:64,band:'long'},
];
/** Complementary energy windows: overlaps sum to one, not double energy. */
export function spectralWindowGLSL(s: SpectrumSettings): string {
 const w='wavelength';
 if(s.band==='short')return `smoothstep(.35,.5,${w})*(1.-smoothstep(3.,5.,${w}))`;
 if(s.band==='medium')return `smoothstep(3.,5.,${w})*(1.-smoothstep(12.,20.,${w}))`;
 if(s.band==='long')return `smoothstep(12.,20.,${w})*(1.-smoothstep(48.,64.,${w}))`;
 return `smoothstep(${s.minWavelength.toFixed(8)},${(s.minWavelength*1.4).toFixed(8)},${w})*(1.-smoothstep(${(s.maxWavelength*.8).toFixed(8)},${s.maxWavelength.toFixed(8)},${w}))`;
}
export const FJORD_SPECTRUM: Readonly<SpectrumSettings> = {
 size: 128, domainMeters: 64, minWavelength: 1.5, maxWavelength: 20,
};
export function validateSpectrum(s: SpectrumSettings): void {
 if(!Number.isInteger(s.size)||s.size<8||s.size>512||(s.size&(s.size-1)))throw new Error('FFT size must be a power of two, 8–512');
 if(![s.domainMeters,s.minWavelength,s.maxWavelength].every(Number.isFinite)||s.domainMeters<=0||s.minWavelength<2*s.domainMeters/s.size||s.maxWavelength<=s.minWavelength||s.maxWavelength>s.domainMeters)throw new Error('Invalid spectral wavelength window');
}
// Reference formula for tests/diagnostics only. Runtime spectrum and evolution
// are generated on the GPU, without CPU wave arrays or texture uploads.
export function jonswap(omega: number, wind: number, fetch: number): number {
 if(omega<=0||wind<=0||fetch<=0)return 0;
 const g=9.81,peak=22*Math.cbrt(g*g/(wind*fetch));
 const alpha=.076*Math.pow(wind*wind/(fetch*g),.22),sigma=omega<=peak?.07:.09;
 const r=Math.exp(-.5*Math.pow((omega-peak)/(sigma*peak),2));
 return alpha*g*g/Math.pow(omega,5)*Math.exp(-1.25*Math.pow(peak/omega,4))*Math.pow(3.3,r);
}
export function fftIndices(index: number, span: number, size: number): {a:number;b:number;angle:number;sign:number} {
 const half=span/2,local=index%span,j=local%half;
 let a=index-local+j,b=a+half;
 if(span===2){const reverse=(v:number)=>{let r=0;for(let n=size;n>1;n/=2){r=r*2+v%2;v=Math.floor(v/2);}return r;};a=reverse(a);b=reverse(b);}
 return {a,b,angle:2*Math.PI*j/span,sign:local<half?1:-1};
}
