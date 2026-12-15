// Solve a descending initial condition at chosen CAS. Never runs in-flight;
// there is no hidden attitude/speed controller. All derivatives come from FDM.
export function solveArcusTrim({set,get,runIc,speedKts=58}){
 const keys=['ic/alpha-deg','ic/gamma-deg','fcs/elevator-cmd-norm'];
 const residual=['accelerations/udot-ft_sec2','accelerations/wdot-ft_sec2','accelerations/qdot-rad_sec2'];
 set('ic/vc-kts',speedKts);set('fcs/pitch-trim-cmd-norm',0);
 const evaluate=x=>{keys.forEach((k,i)=>set(k,x[i]));for(let i=0;i<20;i++)runIc();return residual.map(k=>get(k));};
 const norm=r=>Math.hypot(r[0],r[1],r[2]*100);let x=[4.5,-1.6,0],r=evaluate(x);
 for(let iteration=0;iteration<14;iteration++){
  if(norm(r)<.003)return {converged:true,alphaDeg:x[0],gammaDeg:x[1],elevator:x[2],speedKts,residual:norm(r)};
  const columns=[.02,.02,.002].map((h,i)=>{const y=[...x];y[i]+=h;return evaluate(y).map((v,j)=>(v-r[j])/h);});
  const m=r.map((v,i)=>[...columns.map(c=>c[i]),-v]);let singular=false;
  for(let col=0;col<3;col++){let pivot=col;for(let row=col+1;row<3;row++)if(Math.abs(m[row][col])>Math.abs(m[pivot][col]))pivot=row;[m[col],m[pivot]]=[m[pivot],m[col]];const d=m[col][col];if(!Number.isFinite(d)||Math.abs(d)<1e-10){singular=true;break;}for(let j=col;j<4;j++)m[col][j]/=d;for(let row=0;row<3;row++)if(row!==col){const a=m[row][col];for(let j=col;j<4;j++)m[row][j]-=a*m[col][j];}}
  if(singular)break;let accepted=false;
  for(const scale of [1,.5,.25,.125]){const y=x.map((v,i)=>v+m[i][3]*scale);if(y[0]<-3||y[0]>12||y[1]<-12||y[1]>0||Math.abs(y[2])>.99)continue;const next=evaluate(y);if(norm(next)<norm(r)){x=y;r=next;accepted=true;break;}}
  if(!accepted)break;
 }
 evaluate(x);return {converged:false,alphaDeg:x[0],gammaDeg:x[1],elevator:x[2],speedKts,residual:norm(r)};
}
