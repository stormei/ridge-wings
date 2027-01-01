import {plantTemplate} from './plant-template.js';
import {plantGeometry} from './species.js';
import {forestFloorGeometry} from './forest-floor.js';
import {STRIDE,forestBlend} from './habitat.js';

// Compute pages use four vec4 slots. Direct WebGPU pages omit the two
// unused trailing words, retaining every shader input. Slot 13 holds
// extra mid range for trees or the short grass flag for tufts. A completed page can be uploaded directly, including partial
// contact and arrival updates, with no second CPU copy on a camera turn.
const GPU_STRIDE=16;

// The atlas still covers the entire projected silhouette. A fifth vertex
// lets the vertex shader lift the middle towards the eye and bend the
// shoulder without adding a second instance or another texture sample.
function crownFan(){
  return plantTemplate([-.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0, 0,0,1],
    [0,0,1,0,1,1,0,1,.5,.5],[0,1,4,1,2,4,2,3,4,3,0,4]);
}

function billboard(){
  return plantTemplate([-.5,.5,0,.5,.5,0,-.5,-.5,0,.5,-.5,0],[0,1,1,1,0,0,1,0],[0,2,1,2,3,1],
    [0,0,1,0,0,1,0,0,1,0,0,1]);
}

let nextPage=0;
// A handful of contiguous writes beats one queue submission per tree.
// Ranges are in floats, aligned to complete placements.
function mark(ranges,offset,end,stride){
  const last=ranges[ranges.length-1];
  if(!last||ranges.length<4&&offset>last.start+last.count+16*stride){
    ranges.push({start:offset,count:end-offset});
  }else{
    const stop=Math.max(end,last.start+last.count);
    last.start=Math.min(offset,last.start);
    last.count=stop-last.start;
  }
}
class Placements {
  version=0;
  updateRanges=[];
  constructor(count,stride){
    this.stride=stride;
    this.count=count;
    this.array=new Float32Array(count*stride);
  }
  addUpdateRange(start,count){mark(this.updateRanges,start,start+count,this.stride);}
  clearUpdateRanges(){this.updateRanges.length=0;}
  field(offset){
    const {array,stride}=this;
    return {data:this,getX:i=>array[i*stride+offset],getY:i=>array[i*stride+offset+1],
      getZ:offset+2<stride?i=>array[i*stride+offset+2]:()=>0,
      getW:offset+3<stride?i=>array[i*stride+offset+3]:()=>0};
  }
}

export function createForestGroup(owner){
  return {parent:owner,visible:true,userData:{},children:[]};
}

// Standard atlas rows are consecutive quarter-seed groups. Cinematic
// rows match crownForm(seed, abundance), including the two crown heights.
export function botanicalVariant(seed,abundance,cinematic){
  if(!cinematic)return Math.min(3,Math.floor(seed*4));
  const pair=Math.min(Math.fround(seed*3),2.99999);
  if(pair<2)return Math.floor(pair);
  return pair-2>.76-.52*Math.max(0,Math.min(1,abundance))?3:2;
}

export function createForestBatches(root,materials,branched=false,frame=null,compact=false) {
  const templates=new Map();
  const naturalFlora=materials[0].userData.naturalFlora||materials[0].userData.bjorliForest;
  function template(level,kind,variant) {
    const id=level*128+kind*8+variant;
    if(!templates.has(id)){
      const cinematicTrees=materials[level].userData.cinematicTrees===true;
      const {summer,floraDetail}=materials[level].userData;
      const sedge=kind===7&&floraDetail&&naturalFlora;
      const g=level<2&&kind<5&&materials[0].userData.botanical?
        materials[0].userData.botanicalGeometry(kind,level,variant):
        level===0&&(cinematicTrees&&kind>=7||summer&&kind===7||sedge)?
        forestFloorGeometry(kind,variant,floraDetail,summer||sedge,!cinematicTrees):
        level<2?plantGeometry(kind,level,variant,cinematicTrees||branched&&kind<5,
          materials[level].userData.understory,materials[level].userData.detailedFlora,materials[level].userData.rockPlants,
          materials[level].userData.closeFlora,materials[level].userData.foldedSprays,materials[level].userData.floraDetail,materials[level].userData.summer,naturalFlora||materials[level].userData.fieldFeatures?.m79,naturalFlora):
        cinematicTrees&&level===2?crownFan():billboard();
      templates.set(id,g);
    }
    return templates.get(id);
  }
  function makePage(level,kind,variant) {
    const size=level===0&&kind>=6?1024:[256,2048,16384,16384,8192][level];
    const source=template(level,kind,variant);
    const buffer=new Placements(size,compact&&level>=2?14:GPU_STRIDE);
    // Views for ground contact, shadows and inspection share the upload array.
    const attributes={...source.attributes,baseHeight:buffer.field(0),shape:buffer.field(4),
      ground:buffer.field(8),arrival:buffer.field(STRIDE)};
    const geometry={id:++nextPage,template:source,buffer,index:source.index,attributes,instanceCount:0};
    const mesh={geometry,material:materials[level],level,parent:root,visible:false,
      name:'Forest '+(level===4?'shadows':'LOD '+level)};
    root.children.push(mesh);
    return {mesh,buffer,size,count:0,uploaded:0,valid:0,changes:[],triangles:source.index.count/3};
  }
  function publish(page){
    const {buffer,count,uploaded}=page;
    page.mesh.geometry.instanceCount=count;
    // A turn can publish a page over several frames. Append just
    // the new rows and preserve any queued terrain contact repairs.
    if(count>uploaded){
      if(!uploaded&&buffer.updateRanges.length){
        // Contact can change the shared prefix after the last add.
        page.valid=0;
        page.changes.length=0;
        buffer.clearUpdateRanges();
      }
      const first=Math.max(uploaded,page.valid);
      if(count>first)mark(page.changes,first*buffer.stride,count*buffer.stride,buffer.stride);
      if(page.changes.length){
        for(const r of page.changes)buffer.addUpdateRange(r.start,r.count);
        page.changes.length=0;
        buffer.version++;
      }
      page.valid=page.uploaded=count;
    }
  }
  function bank(){
    const lists=[],lookup=[],complete=[];
    let bytes=0;
    return {
      get bytes(){return bytes;},
      // A page is sealed once packing advances to its successor. Hand at
      // most one complete direct page to the renderer per packing slice.
      stage(upload){
        const page=complete.shift();
        if(!page||page.mesh.visible)return;
        publish(page);
        upload(page.mesh);
      },
      begin(){
        complete.length=0;
        for(const list of lists){
          list.active=0;
          for(const page of list.pages){
            // A hidden page can miss submission. Only reuse rows acknowledged
            // by the renderer, including when an unfinished pack is restarted.
            if(page.buffer.updateRanges.length||page.changes.length)page.valid=0;
            page.changes.length=0;
            page.count=page.uploaded=0;
          }
        }
      },
      add(level,array,i,baseY=array[i+1],arrival=0,detail=0){
        const kind=level<2?array[i+6]:0;
        const varied=level===1&&kind<5&&naturalFlora;
        // Select form independently of the first-order stem rotation.
        const roll=array[i+5]*73.17;
        let variant=varied?Math.floor((roll-Math.floor(roll))*8):
          level===0?Math.min(2,Math.floor(array[i+5]*3)):0;
        // The botanical pack has the same four forms at both mesh
        // levels. The older reference override remains on the fallback.
        if(level<2&&kind<5&&materials[0].userData.botanical){
          variant=botanicalVariant(array[i+5],array[i+10],materials[0].userData.cinematicTrees);
        }else if(level===0&&variant===0&&kind<3&&materials[0].userData.te3Forest&&array[i+11]>0&&
           roll-Math.floor(roll)<forestBlend(array[i],array[i+2]))variant=3;
        const id=level*128+kind*8+variant;
        let list=lookup[id];
        if(!list){list=lookup[id]={active:0,pages:[]};lists.push(list);}
        let page=list.pages[list.active];
        if(page&&page.count===page.size){
          if(page.buffer.stride===14)complete.push(page);
          page=list.pages[++list.active];
        }
        if(!page){
          page=makePage(level,kind,variant);bytes+=page.buffer.array.byteLength;
          list.pages.push(page);
        }
        const {array:out,stride}=page.buffer,offset=page.count++*stride;
        const x=frame?Math.fround(frame.x+frame.sx*array[i]):array[i];
        const y=Math.fround(frame?frame.y+baseY:baseY);
        const z=frame?Math.fround(frame.z+array[i+2]):array[i+2];
        if(page.count<=page.valid){
          if(out[offset]===x&&out[offset+1]===y&&out[offset+2]===z&&
            out[offset+STRIDE]===Math.fround(arrival)&&out[offset+STRIDE+1]===Math.fround(detail)){
            let k=3;
            while(k<STRIDE&&out[offset+k]===array[i+k])k++;
            if(k===STRIDE)return;
          }
          mark(page.changes,offset,offset+stride,stride);
          // Once an insertion shifts a dense run, use a single tail write.
          const run=page.changes[page.changes.length-1];
          if(run.count>=32*stride)page.valid=page.count;
        }
        out[offset]=x;out[offset+1]=y;out[offset+2]=z;out[offset+3]=array[i+3];
        out[offset+4]=array[i+4];out[offset+5]=array[i+5];out[offset+6]=array[i+6];out[offset+7]=array[i+7];
        out[offset+8]=array[i+8];out[offset+9]=array[i+9];out[offset+10]=array[i+10];out[offset+11]=array[i+11];
        out[offset+STRIDE]=arrival;out[offset+STRIDE+1]=detail;
      },
      refreshContact(eye,sampleHeight,radius){
        // A changed clipmap is already visible this frame. Update just the
        // near part of each active page, including its projected shadows.
        const limit=radius*radius;
        for(const list of lists)for(const {buffer,count} of list.pages){
          const {array:data,stride}=buffer;
          let changed=false;
          for(let i=0;i<count*stride;i+=stride){
            const x=frame?(data[i]-frame.x)/frame.sx:data[i];
            const z=frame?data[i+2]-frame.z:data[i+2],dx=x-eye.x,dz=z-eye.z;
            if(dx*dx+dz*dz>limit)continue;
            const local=sampleHeight(x,z);
            const h=frame&&Number.isFinite(local)?local+frame.y:local;
            if(!Number.isFinite(h)||Math.abs(data[i+1]-h)<.001)continue;
            data[i+1]=h;
            buffer.addUpdateRange(i,stride);changed=true;
          }
          if(changed)buffer.version++;
        }
      },
      display(enabled,stats){
        for(const list of lists)for(const page of list.pages) {
          const {mesh,count,triangles}=page;
          mesh.visible=enabled&&count>0;
          if(!mesh.visible)continue;
          publish(page);
          stats.batches++;stats.treeTriangles+=triangles*count;
        }
      },
      dispose(){
        for(const list of lists)for(const {mesh} of list.pages){
          root.children.splice(root.children.indexOf(mesh),1);mesh.parent=null;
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
    const models=materials[0].userData.botanicalGeometry;
    if(models)n+=models.bytes;
    for(const g of templates.values()){
      if(g.botanical)continue;
      for(const attr of Object.values(g.attributes))n+=attr.array.byteLength;
      n+=g.index.array.byteLength;
    }
    return n;
  },dispose(){a.dispose();b.dispose();turn.dispose();for(const g of templates.values())g.dispose();templates.clear();}};
}
