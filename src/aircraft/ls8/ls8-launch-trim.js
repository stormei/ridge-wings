// Calm-air equilibrium of the installed dry, 15 m LS8 JSBSim model at its
// existing -0.42 elevator neutral. This is initialization, NOT an autopilot or
// a speed-hold correction. Pilot trim and normal aerodynamic response remain.
export const LS8_LAUNCH_TRIM=Object.freeze({casKts:46.8,alphaDeg:7.58,gammaDeg:-1.9,elevator:-.42});
export function applyLs8LaunchTrim(set){
 const t=LS8_LAUNCH_TRIM;
 set('ic/vc-kts',t.casKts);set('ic/alpha-deg',t.alphaDeg);set('ic/gamma-deg',t.gammaDeg);
 set('fcs/elevator-cmd-norm',t.elevator);set('fcs/pitch-trim-cmd-norm',0);set('fcs/speedbrake-cmd-norm',0);
}

// Solve a steady descending launch at the existing neutral elevator, using
// JSBSim's actual mass, CG and aero model. Only initial conditions are changed;
// no speed/pitch feedback operates during flight. runIc evaluates accelerations
// without advancing simulation time.
export function solveLs8LaunchTrim({set,get,runIc,trace=()=>{}}){
 const keys=['ic/vc-kts','ic/alpha-deg','ic/gamma-deg'];
 const residualKeys=['accelerations/udot-ft_sec2','accelerations/wdot-ft_sec2','accelerations/qdot-rad_sec2'];
 const base=[LS8_LAUNCH_TRIM.casKts,LS8_LAUNCH_TRIM.alphaDeg,LS8_LAUNCH_TRIM.gammaDeg];
 let x=[...base];
 // Re-evaluate at zero elapsed time to settle JSBSim's alpha-rate/force history;
 // a single runIc leaves history-dependent derivatives and a noisy Jacobian.
 const evaluate=v=>{keys.forEach((key,i)=>set(key,v[i]));for(let i=0;i<20;i++)runIc();return residualKeys.map(k=>get(k));};
 const norm=r=>Math.hypot(r[0],r[1],r[2]*100);
 let r=evaluate(x);
 for(let iteration=0;iteration<12;iteration++){
  trace({iteration,x,r});
  if(r.every(Number.isFinite)&&norm(r)<.002)return {converged:true,casKts:x[0],alphaDeg:x[1],gammaDeg:x[2],residual:norm(r)};
  const increments=[.05,.02,.02];
  const columns=increments.map((h,i)=>{const v=[...x];v[i]+=h;return evaluate(v).map((n,j)=>(n-r[j])/h);});
  const matrix=r.map((v,i)=>[...columns.map(c=>c[i]),-v]);
  let singular=false;
  for(let col=0;col<3;col++){
   let pivot=col;for(let row=col+1;row<3;row++)if(Math.abs(matrix[row][col])>Math.abs(matrix[pivot][col]))pivot=row;
   [matrix[col],matrix[pivot]]=[matrix[pivot],matrix[col]];
   const d=matrix[col][col];if(!Number.isFinite(d)||Math.abs(d)<1e-9){singular=true;break;}
   for(let j=col;j<4;j++)matrix[col][j]/=d;
   for(let row=0;row<3;row++)if(row!==col){const a=matrix[row][col];for(let j=col;j<4;j++)matrix[row][j]-=a*matrix[col][j];}
  }
  if(singular)break;
  const step=matrix.map(row=>row[3]);let accepted=false;
  for(const scale of [1,.5,.25,.125]){
   const candidate=x.map((v,i)=>v+step[i]*scale);
   if(candidate[0]<35||candidate[0]>100||candidate[1]<0||candidate[1]>12||candidate[2]<-10||candidate[2]>0)continue;
   const next=evaluate(candidate);
   if(norm(next)<norm(r)){x=candidate;r=next;accepted=true;break;}
  }
  if(!accepted)break;
 }
 // Never leave finite-difference trial values in the running aircraft.
 evaluate(base);
 return {converged:false,casKts:base[0],alphaDeg:base[1],gammaDeg:base[2]};
}
