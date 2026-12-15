// Offline reference export only. The simulator reads the resulting arrays
// directly on WebGPU. Run the original WebGL project's Vite on port 4186.
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 await page.route('**/bake-fields',r=>r.fulfill({contentType:'text/html',body:'<body/>'}));
 await page.goto('http://127.0.0.1:4186/bake-fields');
 const maps=await page.evaluate(async()=>{
  const {WebGLRenderer}=await import('/node_modules/.vite/deps/three.js');
  const {LocalWeather,Turbulence,CloudShape,CloudShapeDetail}=await import('/node_modules/.vite/deps/@takram_three-clouds.js');
  const renderer=new WebGLRenderer(),gl=renderer.getContext(),fields=[];
  for(const Factory of [LocalWeather,Turbulence,CloudShape,CloudShapeDetail]){
   const m=new Factory();
   m.render(renderer);
   const n=m.size,volume=m.texture.isData3DTexture;
   const pixels=new Uint8Array(n*n*4),bytes=new Uint8Array(volume?n*n*n:pixels.length);
   for(let layer=0;layer<(volume?n:1);layer++){
    renderer.setRenderTarget(m.renderTarget,layer);
    gl.readPixels(0,0,n,n,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Failed reading '+Factory.name);
    if(volume)for(let i=0;i<n*n;i++)bytes[layer*n*n+i]=pixels[i*4];
    else bytes.set(pixels);
   }
   renderer.setRenderTarget(null);
   fields.push(bytes.toBase64());
   m.dispose();
  }
  renderer.dispose();
  return fields;
 });
 const names=['weather','turbulence','shape','detail'];
 const fields=maps.map((map,i)=>{
  const data=Buffer.from(map,'base64');
  assert.equal(data.length,[512*512*4,128*128*4,128**3,32**3][i]);
  assert.ok(new Set(data).size>30);
  return data;
 });
 const dir='src/rendering/babylon/fields';
 await mkdir(dir,{recursive:true});
 for(const [i,name] of names.entries()){
  console.log(name,fields[i].length,new Set(fields[i]).size);
  await writeFile(dir+'/'+name+'.bin',fields[i]);
 }
}finally{await browser.close();}
