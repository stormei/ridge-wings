import {saveFlight} from '../flight/flight-recording.js';
import {topics,trialLink,reviewPacket} from '../flight/pilot-trials.js';
import './pilot-feedback.css';

export function pilotFeedback(flight,clock,seek,cursor,download){
 const host=document.querySelector('#pilot-review');
 host.replaceChildren();
 const trial=flight.meta.trial;
 host.hidden=!trial;
 if(!trial)return;
 host.innerHTML=`<strong></strong><div class="moments"></div>
 <button id="give-feedback">Give pilot feedback</button>
 <div><a href="${trialLink(trial.id)}">Fly again</a> · <a href="/?setup=1&section=pilots">All trials</a></div>
 <dialog aria-labelledby="feedback-heading"><form>
 <h2 id="feedback-heading">Pilot feedback</h2>
 <p class="exercise"></p>
 <label>Gliding experience (optional)
 <select name="experience"><option value="">Prefer not to say</option><option>Under 100 hours</option><option>100–499 hours</option><option>500–999 hours</option><option>1,000+ hours</option></select></label>
 <fieldset><legend>How closely did this match real soaring?</legend>
 <p>1 = very different · 5 = very close. Skip anything you couldn’t assess.</p>
 ${Object.entries(topics).map(([k,label])=>`<label>${label}<select name="${k}"><option value="">Not rated</option>${[1,2,3,4,5].map(v=>'<option>'+v+'</option>').join('')}</select></label>`).join('')}
 </fieldset>
 <label>What felt right or wrong? What would you expect instead?
 <textarea rows="3" name="notes" maxlength="2500" placeholder="Norsk eller engelsk · Norwegian or English"></textarea></label>
 <label>Moment <select name="at"><option value="">Whole flight</option></select></label>
 <p>Stored in this browser with your flight. The JSON includes your notes, ratings, time and simulator log. Share it with the test organiser yourself. No automatic upload.</p>
 <div role="status"></div><div class="actions"><button type="button" id="cancel-feedback">Close</button>
 <button type="submit">Save</button><button type="submit" value="export">Save &amp; download</button></div>
 </form></dialog>`;
 const dialog=host.querySelector('dialog'),form=dialog.querySelector('form'),fields=form.elements;
 const status=form.querySelector('[role=status]'),open=host.querySelector('#give-feedback');
 const title=trial.name+' · '+trial.protocol;
 host.querySelector('strong').textContent=title;
 form.querySelector('.exercise').textContent=title;
 const times=flight.meta.markers??[];
 times.forEach((t,i)=>{
  const button=document.createElement('button');
  button.textContent='#'+(i+1)+' '+clock(t);button.onclick=()=>seek(t);
  host.querySelector('.moments').append(button);
 });
 if(flight.feedback)open.textContent='Review feedback';
 open.onclick=()=>{
  status.textContent='';
  const saved=flight.feedback;
  const now=Number(cursor().toFixed(2));
  seek(now);
  fields.at.length=1;
  fields.at.add(new Option('Replay cursor · '+clock(now),String(now)));
  times.forEach((t,i)=>fields.at.add(new Option('Mark '+(i+1)+' · '+clock(t),String(t))));
  if(saved?.at!=null&&![...fields.at.options].some(o=>o.value===String(saved.at)))fields.at.add(new Option('Saved · '+clock(saved.at),String(saved.at)));
  fields.at.value=saved?.at??'';
  fields.notes.value=saved?.notes??'';
  fields.experience.value=saved?.experience??'';
  for(const k of Object.keys(topics))fields[k].value=saved?.ratings[k]??'';
  dialog.showModal();
 };
 host.querySelector('#cancel-feedback').onclick=()=>dialog.close();
 form.onsubmit=async event=>{
  event.preventDefault();
  const exportNow=event.submitter.value==='export';
  const ratings={};
  for(const k of Object.keys(topics))if(fields[k].value)ratings[k]=+fields[k].value;
  const feedback={ratings,notes:fields.notes.value.trim(),experience:fields.experience.value,
   at:fields.at.value===''?null:Number(fields.at.value),saved:new Date().toISOString()};
  const report={...flight,feedback};
  if(!reviewPacket(report)){status.textContent='Add a rating or a comment first.';return;}
  const buttons=form.querySelectorAll('button');
  buttons.forEach(b=>b.disabled=true);
  try{
   await saveFlight(report);
   flight.feedback=feedback;
   open.textContent='Review feedback';
   status.textContent='Saved on this device.';
  }catch{status.textContent='Local save failed. Use Save & download to keep a copy.';}
  finally{buttons.forEach(b=>b.disabled=false);}
  if(exportNow)download(report);
 };
}
