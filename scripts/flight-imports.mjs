// Follow literal module edges, including dynamic imports and module workers.
// Report direct dependencies separately from the production chunk audit.
import {parseSync} from 'rolldown/utils';
import {dirname,join,relative,resolve,sep} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';

export function sourceGraph(base='.'){
 const graph=new Map();
 for(const folder of ['src','aircraft']){
  const root=resolve(base,folder);
  for(const entry of readdirSync(root,{recursive:true,withFileTypes:true})){
   if(!entry.isFile()||!/[.][cm]?[jt]s$/.test(entry.name))continue;
   const path=join(entry.parentPath,entry.name);
   const id=relative(base,path).split(sep).join('/');
   const deps=new Set();
   graph.set(id,deps);
   function visit(node){
    if(!node||typeof node!=='object')return;
    const source=node.source??(node.type==='NewExpression'&&node.callee.name==='URL'?node.arguments[0]:null);
    if(typeof source?.value==='string'&&node.importKind!=='type'&&node.exportKind!=='type'){
     const name=source.value.split('?')[0];
     deps.add(name.startsWith('.')?join(dirname(id),name).split(sep).join('/'):name.replace(/^\//,''));
    }
    for(const child of Object.values(node))visit(child);
   }
   visit(parseSync(id,readFileSync(path,'utf8')).program);
  }
 }
 return graph;
}

export function threeImporters(graph,root){
 if(root&&!graph.has(root))throw Error('Missing flight entry '+root);
 const reachable=new Set(root?[root]:graph.keys());
 for(const id of reachable){
  for(const dep of graph.get(id))if(graph.has(dep))reachable.add(dep);
 }
 const importers=[...reachable].filter(id=>[...graph.get(id)].some(dep=>/^three(?:$|\/)/.test(dep))).sort();
 return {modules:reachable.size,count:importers.length,importers};
}
