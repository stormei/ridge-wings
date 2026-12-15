import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
export function sceneryAuthServer(){
 const sessions=new Map(),attempts=new Map();
 const hash=process.env.RIDGEWINGS_EDITOR_PASSWORD?scryptSync(process.env.RIDGEWINGS_EDITOR_PASSWORD,'ridgewings-editor-v1',32):Buffer.from('ef44a28fae716dbff3f0d23bfd682c24b97ecbd3a72d804d0fa8d40d7a4bd671','hex');
 const install=server=>{server.middlewares.use((req,res,next)=>{
  const path=req.url?.split('?')[0],authPath=path==='/api/scenery-auth';
  if(!authPath&&!(path==='/api/water-presets'&&req.method==='POST'))return next();
  const now=Date.now();for(const [k,v] of sessions)if(v<now)sessions.delete(k);
  for(const [k,v] of attempts)if(v.until<now)attempts.delete(k);
  const token=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('rw_editor='))?.slice(10);
  const allowed=sessions.has(token);
  const send=(code,data)=>{res.statusCode=code;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify(data));};
  if(!authPath){if(!allowed)return send(401,{error:'Editor login required'});return next();}
  if(req.method==='GET')return send(200,{authenticated:allowed});
  if(req.method!=='POST'&&req.method!=='DELETE')return send(405,{error:'Method not allowed'});
  if(req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`)return send(403,{error:'Same-origin request required'});
  if(req.method==='DELETE'){sessions.delete(token);res.setHeader('Set-Cookie','rw_editor=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');return send(200,{authenticated:false});}
  if(!String(req.headers['content-type']).startsWith('application/json'))return send(415,{error:'JSON required'});
  const ip=req.socket.remoteAddress,rate=attempts.get(ip)??{count:0,until:now+60000};
  if(rate.count>=8)return send(429,{error:'Too many attempts. Wait one minute.'});rate.count++;attempts.set(ip,rate);
  let body='';req.on('data',chunk=>{body+=chunk;if(body.length>2048)req.destroy();});
  req.on('end',()=>{try{const input=JSON.parse(body);if(typeof input.password!=='string'||input.password.length>256)throw Error();
   const valid=timingSafeEqual(scryptSync(input.password,'ridgewings-editor-v1',32),hash)&&input.username===(process.env.RIDGEWINGS_EDITOR_USER||'admin');
   if(!valid)return send(401,{error:'Incorrect username or password.'});
   const id=randomBytes(32).toString('hex');sessions.set(id,now+8*3600000);attempts.delete(ip);
   res.setHeader('Set-Cookie',`rw_editor=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${req.headers.origin?.startsWith('https:')?'; Secure':''}`);send(200,{authenticated:true});
  }catch{send(400,{error:'Invalid login request'});}});
 });};
 return {name:'scenery-editor-auth',configureServer:install,configurePreviewServer:install};
}
