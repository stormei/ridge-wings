// CC0 Poly Haven Forest Ground 01, Leafy Grass and Gravel Floor 02. Share the renderer’s
// existing compressed textures even when a flight enters a detailed site.
const byLoader=new WeakMap();

export function groundScans(loader){
 let scans=byLoader.get(loader);
 if(scans)return scans;
 let pending=3;
 function scan(url){
  const value=loader.load(url,()=>{pending--;});
  value.tile=true;
  value.anisotropy=8;
  value.colorSpace='srgb';
  return {value};
 }
 scans={
  grass:scan('/scenery/voss-ground-sample/grass-color.jpg'),
  color:scan('/textures/terrain/bjorli/ground-color.jpg'),
  gravel:scan('/textures/terrain/bjorli/gravel-color.jpg'),
  get ready(){return pending===0;}
 };
 byLoader.set(loader,scans);
 return scans;
}
