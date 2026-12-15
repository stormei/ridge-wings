// Cooperative main-thread work: one candidate/cell is the smallest unit.
// The time budget is soft (a single unit cannot be interrupted).
export function advanceVegetationWork(iterator,{budgetMs=2,maxSteps=2048,now=()=>performance.now()}={}){
 const start=now();let steps=0,done=false;
 do{done=iterator.next().done;steps++}while(!done&&steps<maxSteps&&now()-start<budgetMs);
 return {done,steps,elapsedMs:now()-start};
}
