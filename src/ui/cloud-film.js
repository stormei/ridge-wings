import './cloud-film.css';

export function createCloudFilmControls(){
 document.body.classList.add('cloud-film');
 const ui=document.createElement('section');
 ui.id='cloud-film';
 ui.innerHTML=`
  <a class="film-exit" href="/">Exit · Esc</a>
  <div class="film-card">
   <small>BJORLI &nbsp; / &nbsp; AS 33 Me</small>
   <h1>Cloud edge</h1>
   <p role="status">Preparing flight…</p>
   <nav hidden><button type="button">Replay</button><a href="/?setup=1">Flight setup</a></nav>
  </div>`;
 document.body.append(ui);
 const card=ui.querySelector('.film-card'),status=ui.querySelector('p');
 ui.querySelector('button').onclick=()=>location.reload();
 window.addEventListener('keydown',event=>{
  if(event.key==='Escape')location.assign('/');
  if(!event.target.closest?.('#cloud-film'))event.stopImmediatePropagation();
 },true);
 return {
  progress(label){if(status.textContent!==label)status.textContent=label;},
  play(){card.hidden=true;ui.classList.add('playing');},
  end(){
   ui.classList.remove('playing');
   card.hidden=false;status.hidden=true;ui.querySelector('nav').hidden=false;
  }
 };
}
