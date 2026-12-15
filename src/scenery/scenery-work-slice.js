// Yield streamed terrain construction between short CPU slices. Await only
// when the budget expires; a microtask per row would itself delay rendering.
export function createWorkSlice({budgetMs=2,now=()=>performance.now(),yieldWork=()=>new Promise(resolve=>setTimeout(resolve,0))}={}){
 let started=now();
 return ()=>{
  if(now()-started<budgetMs)return undefined;
  return yieldWork().then(()=>{started=now();});
 };
}
