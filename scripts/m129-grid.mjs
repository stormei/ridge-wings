// Real nested module workers in an isolated browser and the ordinary fallback.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'vite';

const browser=await chromium.launch({channel:'chrome'});
try{
 for(const isolate of [true,false]){
  process.env.FLIGHT_ISOLATED=isolate?'1':'0';
  const server=await createServer({server:{host:'127.0.0.1',port:4219},logLevel:'error'});
  const page=await browser.newPage();
  try{
   await server.listen();
   await page.goto(server.resolvedUrls.local[0]+'flightline-glider.svg');
   const result=await page.evaluate(async()=>{
    const {createTerrainGridBuilder}=await import('/src/scenery/terrain/terrain-grid-kernel.js');
    const airport={lat:62.235,lon:8.245278,elevationM:583,runwayM:850,waterElevationM:611,waterPolygons:[]};
    const dtm10={width:9,height:7,data:new Uint8ClampedArray(9*7*4)},dtm1=new Uint8ClampedArray(16000000);
    for(const pixels of [dtm10.data,dtm1])for(let i=0;i<pixels.length;i+=4){pixels[i]=23;pixels[i+1]=(i*7)%251;}
    const setup={airport,dtm10,dtm1};
    const ref=createTerrainGridBuilder(setup);
    const worker=new Worker('/src/scenery/terrain/terrain-grid-worker.js',{type:'module'});
    try{
     const report=[];
     for(const [id,segments] of [160,320,32,144,144].entries()){
      const input={name:'near',segments,lon0:airport.lon-.025,lon1:airport.lon+.025,
       lat0:airport.lat+.01,lat1:airport.lat-.01,heightZoom:13,lift:.04,heading:2,tiles:new Map(),normalSize:16};
      const {result,error}=await new Promise((resolve,reject)=>{
       worker.onmessage=e=>resolve(e.data);
       worker.onerror=e=>reject(Error(e.message));
       worker.postMessage({id,setup:id?undefined:setup,input});
       setTimeout(()=>reject(Error('Grid job timed out')),10000);
      });
      if(error)throw Error(error);
      const expected=await ref(input);
      for(const key of ['positions','baseHeights','biomes','elevationNormals']){
       const data=x=>new Uint8Array((key==='elevationNormals'?x.data:x).buffer);
       const a=data(expected[key]),b=data(result[key]);
       if(a.length!==b.length||a.some((v,i)=>b[i]!==v))throw Error('Grid mismatch '+key);
      }
      report.push([result.wasmVertices,result.parallelVertices,result.reusedVertices]);
     }
     return {isolated:crossOriginIsolated,cores:navigator.hardwareConcurrency,report};
    }finally{worker.terminate();}
   });
   console.log(result);
   assert.equal(result.isolated,isolate);
   const parallel=isolate&&result.cores>=4;
   assert.deepEqual(result.report,[160,320,32,144,144].map((n,i)=>{
    const count=(n+1)**2;
    return [i===4?0:count,i<4&&parallel&&n>=128?count:0,i===4?count:0];
   }));
  }finally{await page.close();await server.close();}
 }
}finally{await browser.close();}
