import {VEGETATION_AIRPORTS} from '../../scenery/vegetation/vegetation-studio-data.js';
export async function readAuthResponse(response){
 const text=await response.text();let data;
 try{data=JSON.parse(text);}catch{throw Error('The editor login service is unavailable. Restart the local server and reload this page.');}
 if(!response.ok)throw Error(data.error||'Sign-in failed');
 if(typeof data.authenticated!=='boolean')throw Error('Invalid response from the editor login service.');
 return data;
}
export async function hasEditorSession(){try{return (await readAuthResponse(await fetch('/api/scenery-auth',{cache:'no-store'}))).authenticated;}catch{return false;}}
export function showSceneryPortal(authenticated=false){
 document.body.classList.add('scenery-portal-active');
 const style=document.createElement('style');style.textContent='.scenery-portal-active> :not(.scenery-portal):not(style):not(script){display:none!important}.scenery-portal-active{background:var(--menu-bg);color:#edf6fa}.scenery-portal{max-width:min(460px,calc(100vw - 32px));margin:10vh auto;padding:32px;background:var(--menu-panel);border:1px solid var(--menu-line);border-radius:var(--menu-radius);font:15px/1.5 var(--menu-font)}.scenery-portal label{display:block;margin:16px 0}.scenery-portal input,.scenery-portal select{display:block;width:100%;box-sizing:border-box;padding:10px}.scenery-portal button,.scenery-portal a{display:block;margin:14px 0;padding:10px;color:#d8f2ff}.scenery-portal button{background:var(--menu-raised);border:1px solid var(--menu-line);border-radius:var(--menu-radius);cursor:pointer}';document.head.append(style);
 const panel=document.createElement('main');panel.className='scenery-portal';document.body.append(panel);
 style.textContent+='.scenery-portal .studio-card{padding:20px;margin:18px 0;border:1px solid var(--menu-line);border-radius:var(--menu-radius);background:var(--menu-panel)}.studio-card h2{margin:0;font-size:20px}.studio-card p{color:var(--menu-muted);margin:8px 0}.scenery-portal .studio-open{background:var(--menu-raised);border:1px solid var(--menu-line);border-radius:var(--menu-radius);text-decoration:none;text-align:center;font-weight:600}.scenery-portal .studio-open:hover,.scenery-portal .studio-open:focus-visible{background:var(--menu-hover);outline:2px solid var(--menu-accent)}.scenery-portal h1{margin-top:0}';
 function draw(){
  panel.innerHTML=authenticated?'<h1>Editor home</h1><p>Choose an editor. Use Home in the top menu to return here.</p><section class="studio-card"><h2>Water studio</h2><p>Molde fjord · waves, reflections and shoreline blending.</p><a class="studio-open" href="/?location=molde&aircraft=as33me&watereditor=1">Open Water studio</a></section><section class="studio-card"><h2>Vegetation studio</h2><p>Paint vegetation areas and adjust tree types and density.</p><label>Airport<select id="sp-airport"></select></label><a class="studio-open" id="sp-vegetation">Open Vegetation studio</a></section><button id="sp-logout">Log out</button><a href="/">Return to landing page</a>':'<h1>Scenery editor</h1><p>Sign in to open the editing studios.</p><form><label>Username<input name="username" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button type="submit">Sign in</button><p role="status"></p></form><a href="/">Return to landing page</a>';
  if(authenticated){const select=panel.querySelector('select');for(const [id,name] of Object.entries(VEGETATION_AIRPORTS))select.add(new Option(name,id));
   const update=()=>panel.querySelector('#sp-vegetation').href=`/?location=${select.value}&aircraft=as33me&vegetationeditor=1`;select.onchange=update;update();
   panel.querySelector('button').onclick=async()=>{await fetch('/api/scenery-auth',{method:'DELETE'});authenticated=false;draw();};
  }else panel.querySelector('form').onsubmit=async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button'),status=form.querySelector('[role=status]');button.disabled=true;
   try{const r=await fetch('/api/scenery-auth',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});const data=await readAuthResponse(r);if(!data.authenticated)throw Error('Sign-in failed');authenticated=true;draw();}catch(error){status.textContent=error.message||'Editor server unavailable';button.disabled=false;}
  };
 }
 draw();
}
