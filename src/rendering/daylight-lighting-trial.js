import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {linearSwatch} from './clouds/sky-colour.js';

// Artistic scene-relative calibration, not a photometric atmosphere solver.
// Apply to a fresh skyPalette each time; never alter source imagery or clouds.
export function daylightLightingTrial(palette,enabled=false){
 const amount=enabled?Number(enabled)*palette.daylight*palette.highSun:0;
 Color3.LerpToRef(palette.zenith,linearSwatch(0x367fc6),amount*.65,palette.zenith);
 Color3.LerpToRef(palette.upper,linearSwatch(0x83b7e2),amount*.65,palette.upper);
 Color3.LerpToRef(palette.horizon,linearSwatch(0xc5dcec),amount*.55,palette.horizon);
 return {sun:1+.12*amount,sky:1-.10*amount,environment:1-.06*amount,
  exposure:1+.045*amount,neutralFill:.20*amount};
}

export function installDaylightLightingControl(environment,{enabled=false}={}){
 const button=document.createElement('button');
 button.type='button';button.style.cssText='position:fixed;left:20px;bottom:65px;z-index:90;padding:10px 15px;border:1px solid #9bb9c5;border-radius:22px;background:#123343e8;color:white;font:600 13px sans-serif;cursor:pointer';
 button.title='Lighting comparison. Original restores the previous lighting; cloud shapes and imagery are unchanged.';
 function apply(){environment.setDaylightLightingTrial(enabled);button.textContent=`Lighting: ${enabled?'DAYLIGHT TEST':'ORIGINAL'}`;button.setAttribute('aria-pressed',String(enabled));}
 button.addEventListener('click',()=>{enabled=!enabled;apply();button.blur();});
 document.body.append(button);apply();
 return ()=>button.remove();
}
