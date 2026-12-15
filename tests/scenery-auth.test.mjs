import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';
import {sceneryAuthServer} from '../src/server/scenery-auth-server.js';
test('login, guarded writes, logout and origin validation',async()=>{
 const previous=process.env.RIDGEWINGS_EDITOR_PASSWORD;process.env.RIDGEWINGS_EDITOR_PASSWORD='test-password';
 const plugin=sceneryAuthServer();if(previous===undefined)delete process.env.RIDGEWINGS_EDITOR_PASSWORD;else process.env.RIDGEWINGS_EDITOR_PASSWORD=previous;
 let middleware;plugin.configureServer({middlewares:{use(fn){middleware=fn;}}});
 function call(method,url,body,cookie,origin='http://localhost:4173'){return new Promise(resolve=>{
  const req=Object.assign(new EventEmitter(),{method,url,headers:{host:'localhost:4173',origin,'content-type':'application/json',cookie},socket:{remoteAddress:'test'}}),headers={};
  const res={statusCode:200,setHeader(k,v){headers[k]=v;},end(s){resolve({status:res.statusCode,data:JSON.parse(s),headers});}};
  middleware(req,res,()=>resolve({status:204}));if(body)req.emit('data',JSON.stringify(body));req.emit('end');
 });}
 assert.equal((await call('POST','/api/water-presets',{})).status,401);
 assert.equal((await call('POST','/api/scenery-auth',{username:'admin',password:'wrong'})).status,401);
 const login=await call('POST','/api/scenery-auth',{username:'admin',password:'test-password'});assert.equal(login.status,200);
 const cookie=login.headers['Set-Cookie'].split(';')[0];assert.match(login.headers['Set-Cookie'],/HttpOnly/);
 assert.equal((await call('GET','/api/scenery-auth',null,cookie)).data.authenticated,true);
 assert.equal((await call('POST','/api/water-presets',{},cookie)).status,204);
 assert.equal((await call('DELETE','/api/scenery-auth',null,cookie,'https://evil.example')).status,403);
 await call('DELETE','/api/scenery-auth',null,cookie);
 assert.equal((await call('GET','/api/scenery-auth',null,cookie)).data.authenticated,false);
});
