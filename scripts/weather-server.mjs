import {createServer} from 'node:http';
import {weatherService} from '../src/server/weather/service.js';

const weather=weatherService();
const server=createServer((req,res)=>weather.handle(req,res,()=>res.writeHead(404).end()));
server.listen(Number(process.env.PORT||4198),'127.0.0.1',()=>console.log('RidgeWings weather listening on',server.address().port));
function warm(){weather.prepareDay().catch(error=>console.warn(error.message));}
warm();
setInterval(warm,60000).unref();
