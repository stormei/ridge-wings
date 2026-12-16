import * as THREE from 'three';
import {plantGeometry} from './species.js';
import {STRIDE} from './habitat.js';

// Four vec4 slots match Babylon's instance stream. The last three floats
// stay zero. A completed page can be uploaded directly, including partial
// contact and arrival updates, with no second CPU copy on a camera turn.
const GPU_STRIDE=16;
export function createForestBatches(root,materials) {
  const templates=new Map();
  function template(level,kind,variant) {
    const id=level*32+kind*3+variant;
    if(!templates.has(id))templates.set(id,level<2?plantGeometry(kind,level,variant):new THREE.PlaneGeometry());
    return templates.get(id);
  }
  function makePage(level,kind,variant) {
    const size=level===0&&kind>=6?1024:[256,2048,16384,16384,8192][level];
    const source=template(level,kind,variant);
    const geometry=new THREE.InstancedBufferGeometry();
    geometry.index=source.index;
    for(const [name,attr] of Object.entries(source.attributes))geometry.setAttribute(name,attr);
    const buffer=new THREE.InstancedInterleavedBuffer(new Float32Array(size*GPU_STRIDE),GPU_STRIDE);
    buffer.setUsage(THREE.DynamicDrawUsage);
    for(const [i,name] of ['baseHeight','shape','ground'].entries())
      geometry.setAttribute(name,new THREE.InterleavedBufferAttribute(buffer,4,i*4));
    geometry.setAttribute('arrival',new THREE.InterleavedBufferAttribute(buffer,1,STRIDE));
    const mesh=new THREE.Mesh(geometry,materials[level]);
    mesh.name='Forest '+(level===4?'shadows':'LOD '+level);
    // Already culled by tile and then individual crown before compaction.
    mesh.frustumCulled=false;
    mesh.renderOrder=level===4?0:2;
    mesh.visible=false;
    root.add(mesh);
    return {mesh,buffer,size,count:0,uploaded:0,triangles:source.index.count/3};
  }
  function bank(){
    const lists=[],lookup=[];
    let bytes=0;
    return {
      get bytes(){return bytes;},
      begin(){
        for(const list of lists){
          list.active=0;
          for(const page of list.pages)page.count=page.uploaded=0;
        }
      },
      add(level,array,i,baseY=array[i+1],arrival=0){
        const kind=level<2?array[i+6]:0,variant=level===0?Math.floor(array[i+5]*3):0;
        const id=level*32+kind*3+variant;
        let list=lookup[id];
        if(!list){list=lookup[id]={active:0,pages:[]};lists.push(list);}
        let page=list.pages[list.active];
        if(page&&page.count===page.size)page=list.pages[++list.active];
        if(!page){
          page=makePage(level,kind,variant);bytes+=page.buffer.array.byteLength;
          list.pages.push(page);
        }
        const out=page.buffer.array,offset=page.count++*GPU_STRIDE;
        out[offset]=array[i];out[offset+1]=baseY;out[offset+2]=array[i+2];out[offset+3]=array[i+3];
        out[offset+4]=array[i+4];out[offset+5]=array[i+5];out[offset+6]=array[i+6];out[offset+7]=array[i+7];
        out[offset+8]=array[i+8];out[offset+9]=array[i+9];out[offset+10]=array[i+10];out[offset+11]=array[i+11];
        out[offset+STRIDE]=arrival;
      },
      refreshContact(eye,sampleHeight,radius){
        // A changed clipmap is already visible this frame. Update just the
        // near part of each active page, including its projected shadows.
        const limit=radius*radius;
        for(const list of lists)for(const {buffer,count} of list.pages){
          const data=buffer.array;
          let first=count*GPU_STRIDE,last=0;
          for(let i=0;i<count*GPU_STRIDE;i+=GPU_STRIDE){
            const x=data[i],z=data[i+2],dx=x-eye.x,dz=z-eye.z;
            if(dx*dx+dz*dz>limit)continue;
            const h=sampleHeight(x,z);
            if(!Number.isFinite(h)||Math.abs(data[i+1]-h)<.001)continue;
            data[i+1]=h;
            first=Math.min(i+1,first);last=i+2;
          }
          if(last>first){
            buffer.addUpdateRange(first,last-first);buffer.needsUpdate=true;
          }
        }
      },
      display(enabled,stats){
        for(const list of lists)for(const page of list.pages) {
          const {mesh,buffer,count,triangles,uploaded}=page;
          mesh.visible=enabled&&count>0;
          if(!mesh.visible)continue;
          mesh.geometry.instanceCount=count;
          // A turn can publish a page over several frames. Append just
          // the new rows and preserve any queued terrain contact repairs.
          if(count>uploaded){
            if(!uploaded)buffer.clearUpdateRanges();
            buffer.addUpdateRange(uploaded*GPU_STRIDE,(count-uploaded)*GPU_STRIDE);
            buffer.needsUpdate=true;
            page.uploaded=count;
          }
          stats.batches++;stats.treeTriangles+=triangles*count;
        }
      },
      dispose(){
        for(const list of lists)for(const {mesh} of list.pages){
          root.remove(mesh);mesh.geometry.dispose();
        }
        lists.length=lookup.length=0;bytes=0;
      }
    };
  }
  // The turn buffer allocates pages only when a look outruns both the
  // padded front view and the next pack. It shares all geometry templates.
  const a=bank(),b=bank(),turn=bank();
  return {a,b,turn,get bytes(){
    let n=a.bytes+b.bytes+turn.bytes;
    for(const g of templates.values()){
      for(const attr of Object.values(g.attributes))n+=attr.array.byteLength;
      n+=g.index.array.byteLength;
    }
    return n;
  },dispose(){a.dispose();b.dispose();turn.dispose();for(const g of templates.values())g.dispose();templates.clear();}};
}
