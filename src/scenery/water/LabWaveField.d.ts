import type {Texture,WebGLRenderer,WebGLRenderTarget} from 'three';
export const SPECTRAL_DOMAINS: number[];
export type FjordSpectrumOptions={directionSpread?:number;scaleVariation?:number;waveSeed?:number};
export function createFjordSpectrum(size:number,domain:number,seed?:number,options?:FjordSpectrumOptions):Float32Array;
export function createSpectralFjordField(size?:number,options?:{anisotropicMoments?:boolean;fusedFft?:boolean}):{
 textures:Texture[]; targets:WebGLRenderTarget[]; scales:number[];
 setSpectrum(options?:FjordSpectrumOptions):void;
 update(renderer:WebGLRenderer,seconds:number,allCascades?:boolean):void;
 dispose():void;
};
