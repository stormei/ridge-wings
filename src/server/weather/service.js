import {gzip} from 'node:zlib';
import {promisify} from 'node:util';
import {cellKeys,createWeatherCache} from './cache.js';
import {createReports} from '../norway-observations.js';

const compress=promisify(gzip);
export function weatherService({cache=createWeatherCache(),reports=createReports()}={}){
 async function handle(req,res,next){
  let url;
  try{url=new URL(req.url,'http://localhost');}catch{res.writeHead(400).end();return;}
  if(!['/api/weather/forecast','/api/norway-observations'].includes(url.pathname))return next();
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  if(url.searchParams.has('date')&&!/^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date'))){res.writeHead(400).end('{}');return;}
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  let keys;
  if(url.pathname==='/api/weather/forecast'){
   try{keys=cellKeys(url.searchParams.get('cells'));}
   catch{res.writeHead(400).end('{}');return;}
  }
  try{
   const data=keys?await cache.read(keys,url.searchParams.get('date'),url.searchParams.has('today')):await reports();
   let body=JSON.stringify(data);
   if(keys&&/\bgzip\b/.test(req.headers['accept-encoding']??'')){
    body=await compress(body);res.setHeader('Content-Encoding','gzip');
   }
   res.setHeader('Vary','Accept-Encoding');
   res.setHeader('Cache-Control','public, max-age=60');
   res.end(body);
  }catch{res.writeHead(503,{'Retry-After':'120'}).end('{"error":"Weather unavailable"}');}
 }
 return {handle,prepareDay:cache.prepareDay};
}
export function weatherPlugin(){
 function install(server){server.middlewares.use(weatherService().handle);}
 return {name:'ridgewings-weather',configureServer:install,configurePreviewServer:install};
}
