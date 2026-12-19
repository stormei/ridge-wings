// Aggregate page V8 shallow sizes without saving object contents or raw snapshots.
export async function heapCensus(cdp){
 const chunks=[];
 const receive=({chunk})=>chunks.push(chunk);
 cdp.on('HeapProfiler.addHeapSnapshotChunk',receive);
 try{
  await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
 }finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',receive);}
 const {snapshot:{meta},nodes,strings}=JSON.parse(chunks.join(''));
 const fields=meta.node_fields,types=meta.node_types[fields.indexOf('type')];
 const name=fields.indexOf('name'),type=fields.indexOf('type'),size=fields.indexOf('self_size');
 const groups=new Map();
 for(let i=0;i<nodes.length;i+=fields.length){
  const kind=types[nodes[i+type]];
  const label=kind==='object'?kind+' '+strings[nodes[i+name]]:kind;
  const group=groups.get(label)??{label,count:0,bytes:0};
  group.count++;
  group.bytes+=nodes[i+size];
  groups.set(label,group);
 }
 return [...groups.values()].sort((a,b)=>b.bytes-a.bytes);
}
