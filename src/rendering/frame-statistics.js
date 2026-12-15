export function summarizeFrames(frames){
 const sorted=frames.map(f=>f.gap).sort((a,b)=>a-b),mean=k=>frames.reduce((s,f)=>s+f[k],0)/frames.length;
 const slow=sorted.slice(-Math.max(1,Math.ceil(sorted.length*.01)));
 return {fps:1000/mean('gap'),low1:1000/(slow.reduce((sum,gap)=>sum+gap,0)/slow.length),p99:sorted[Math.ceil(sorted.length*.99)-1],p95:sorted[Math.ceil(sorted.length*.95)-1],cpu:mean('cpu'),render:mean('render'),stalls:frames.filter(f=>f.gap>50).length};
}
