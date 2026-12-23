import {protocol,trials,trialLink,topics,reviewPacket} from '../flight/pilot-trials.js';
import './pilot-trials.css';

export function showTrials(panel){
 panel.innerHTML=`<div class="test-intro"><div><b>BJORLI · ENLB &nbsp; / &nbsp; AS 33 Me</b>
 <h2>Fly the same air twice</h2>
 <p>Allow 5–10 minutes per flight. Each link fixes the start, weather and assistance. Use your usual controls and leave the motor off.</p></div>
 <div><strong>During the flight</strong><p>Press F8 to mark a moment. Choose End &amp; review, rate the flight and download the report. Notes in Norwegian or English are welcome.</p></div></div>
 <div class="test-cards">${trials.map((t,i)=>`<article><small>0${i+1} &nbsp; / &nbsp; ${t.model==='frya'?'CUMULUS':'STABLE AIR'}</small>
 <h2>${t.name}</h2><b>${t.ft.toLocaleString('en')} ft AGL &nbsp; · &nbsp; ${t.from}° / ${t.knots} kt</b>
 <p>${t.task}</p><a href="${trialLink(t.id)}">Load scenario <span>→</span></a></article>`).join('')}</div>
 <p>24 May 2026 · 14:00 local · Realistic assistance · Fixed conditions · ${protocol}. Right-click a scenario link to copy it.</p>
 <details><summary>Review returned pilot reports</summary>
 <p>Select the JSON files pilots have shared with you. Each flight counts once. Files stay on this device.</p>
 <input type="file" multiple accept=".json,application/json" aria-label="Pilot reports"><div role="status"></div></details>`;
 const result=panel.querySelector('[role=status]');
 panel.querySelector('input').onchange=async e=>{
  const records=new Map();let rejected=0,duplicates=0;
  for(const file of e.target.files){
   try{
    const review=reviewPacket(JSON.parse(await file.text()));
    if(!review)throw Error();
    if(records.has(review.id))duplicates++;
    records.set(review.id,review);
   }catch{rejected++;}
  }
  result.textContent=records.size+' flights · '+duplicates+' duplicates · '+rejected+' unreadable or incompatible';
  for(const t of trials){
   const list=[...records.values()].filter(r=>r.scenario===t.id);
   if(!list.length)continue;
   const h=document.createElement('h3');h.textContent=t.name+' · '+list.length;result.append(h);
   const scores=[];
   for(const [key,label] of Object.entries(topics)){
    const values=list.map(r=>r.ratings[key]).filter(Number.isFinite);
    if(values.length)scores.push(label+' '+(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1)+'/5 ('+values.length+')');
   }
   result.append(scores.join(' · '));
   for(const r of list){
    const line=document.createElement('p');
    line.textContent=[r.id.slice(0,8),r.experience,Math.round(r.duration)+' s',r.at===null?'':'At '+r.at+' s',r.notes].filter(Boolean).join(' · ');
    result.append(line);
   }
  }
 };
}
