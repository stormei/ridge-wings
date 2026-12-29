import type {Raster} from './raster-pass.js';
import type {Scene} from '@babylonjs/core/scene.js';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
export const SPECTRAL_DOMAINS: number[];
export type FjordSpectrumOptions={directionSpread?:number;scaleVariation?:number;waveSeed?:number};
export function createFjordSpectrum(size:number,domain:number,seed?:number,options?:FjordSpectrumOptions):Float32Array;
export function createSpectralFjordField(scene:Scene,size?:number,options?:{anisotropicMoments?:boolean;fusedFft?:boolean}):{
 textures:RenderTargetTexture[]; targets:RenderTargetTexture[]; scales:number[];
 setSpectrum(options?:FjordSpectrumOptions):void;
 update(renderer:Raster,seconds:number,allCascades?:boolean):void;
 dispose():void;
};
