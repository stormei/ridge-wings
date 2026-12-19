// Aggregate page V8 shallow sizes without saving object contents or raw snapshots.
export async function heapCensus(cdp){
 const chunks=[];
 const receive=({chunk})=>chunks.push(chunk);
 cdp.on('HeapProfiler.addHeapSnapshotChunk',receive);
 try{
  await cdp.send('HeapProfiler.takeHeapSnapshot',{reportProgress:false});
 }finally{cdp.off('HeapProfiler.addHeapSnapshotChunk',receive);}
 const graph=JSON.parse(chunks.join(''));
 if(process.argv.includes('--roots'))console.log('Mesh retainers',JSON.stringify(meshRetainers(graph)));
 const {snapshot:{meta},nodes,strings}=graph;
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

// Shortest strong paths from the V8 snapshot root. Exclude weak edges and
// synthetic ephemeron entries (not unconditional references to the value).
// Group array slots and map entries to avoid printing individual object IDs.
export function meshRetainers({snapshot:{meta},nodes,strings,edges}){
 const nf=meta.node_fields,ef=meta.edge_fields,n=nf.length,e=ef.length;
 const nt=nf.indexOf('type'),nn=nf.indexOf('name'),nc=nf.indexOf('edge_count');
 const et=ef.indexOf('type'),en=ef.indexOf('name_or_index'),to=ef.indexOf('to_node');
 const nodeTypes=meta.node_types[nt],edgeTypes=meta.edge_types[et];
 const count=nodes.length/n,start=new Uint32Array(count+1);
 const parent=new Uint32Array(count),via=new Uint32Array(count),queue=new Uint32Array(count);
 const label=i=>strings[nodes[i*n+nn]];
 const kind=i=>nodeTypes[nodes[i*n+nt]];
 const edge=j=>edgeTypes[edges[j+et]];
 const key=j=>['element','hidden'].includes(edge(j))?'[]':strings[edges[j+en]];
 for(let i=0;i<count;i++)start[i+1]=start[i]+nodes[i*n+nc]*e;
 let tail=1;
 for(let h=0;h<tail;h++){
  const i=queue[h];
  for(let j=start[i];j<start[i+1];j+=e){
   const child=edges[j+to]/n;
   if(!child||parent[child]||edge(j)==='weak')continue;
   if(edge(j)==='internal'&&key(j)?.includes('part of key'))continue;
   parent[child]=i+1;
   via[child]=j;
   queue[tail++]=child;
  }
 }
 const paths=new Map();
 for(let i=1;i<count;i++){
  if(!parent[i]||kind(i)!=='object')continue;
  let mesh=false,category='other';
  for(let j=start[i];j<start[i+1];j+=e){
   if(edge(j)!=='property')continue;
   if(key(j)==='_internalMeshDataInfo')mesh=true;
   if(key(j)==='name'){
    const name=label(edges[j+to]/n);
    if(['Scenery structures','Scenery crowns'].includes(name))category=name;
   }
  }
  if(!mesh)continue;
  const path=[label(i)+' '+category];
  for(let p=i;p&&path.length<18;p=parent[p]-1){
   const k=key(via[p]);
   path.push(/^\d+$/.test(k)?'[]':k);
  }
  const signature=path.reverse().join('.');
  paths.set(signature,(paths.get(signature)??0)+1);
 }
 return [...paths].sort((a,b)=>b[1]-a[1]).slice(0,35);
}
