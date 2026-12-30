export const stackSpace=2*1024*1024;
export function gridLane(module,memory,helper){
 const wasm=new WebAssembly.Instance(module,{env:{memory}}).exports;
 if(wasm.__heap_base.value>=stackSpace)throw Error('Grid stack overlap');
 if(helper)wasm.__stack_pointer.value=stackSpace;
 return {rows:wasm.rows,flag:new Int32Array(memory.buffer,stackSpace,1)};
}
