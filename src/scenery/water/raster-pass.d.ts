import type {Scene} from '@babylonjs/core/scene.js';
import type {RenderTargetTexture} from '@babylonjs/core/Materials/Textures/renderTargetTexture.js';
import type {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';

export type RasterPass={fragmentShader:string,uniforms:Record<string,{value:number|RenderTargetTexture|RawTexture|null}>,dispose():void};
export type Raster={scene:Scene,draw(pass:RasterPass,target:RenderTargetTexture):void,dispose():void};
export function rasterPass(spec:Pick<RasterPass,'uniforms'|'fragmentShader'>):RasterPass;
export function waveTarget(scene:Scene,size:number,mips?:boolean):RenderTargetTexture;
export function waveSeed(scene:Scene,size:number,data:Float32Array):RawTexture;
export function createWaveRaster(scene:Scene):Raster;
export function drawWaterPass(engine:ReturnType<Scene['getEngine']>,draw:()=>void):void;
