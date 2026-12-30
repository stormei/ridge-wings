import {plantTemplate} from './plant-template.js';
import {plantGeometry} from './species.js';
import {forestFloorGeometry} from './forest-floor.js';
import {STRIDE} from './habitat.js';

// Four vec4 slots match Babylon's instance stream. Slot 13 holds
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
class Placements {
  stride=GPU_STRIDE;
  version=0;
  updateRanges=[];
  constructor(count){
    this.count=count;
    this.array=new Float32Array(count*GPU_STRIDE);
  }
  addUpdateRange(start,count){this.updateRanges.push({start,count});}
  clearUpdateRanges(){this.updateRanges.length=0;}
  field(offset){
    const {array,stride}=this;
    return {data:this,getX:i=>array[i*stride+offset],getY:i=>array[i*stride+offset+1],
      getZ:i=>array[i*stride+offset+2],getW:i=>array[i*stride+offset+3]};
  }
}

export function createForestGroup(owner){
  return {parent:owner,visible:true,userData:{},children:[]};
}

export function createForestBatches(root,materials,branched=false,frame=null) {
  const templates=new Map();
  function template(level,kind,variant) {
    const id=level*32+kind*3+variant;
    if(!templates.has(id)){
      const cinematicTrees=materials[level].userData.cinematicTrees===true;
      const {summer,floraDetail}=materials[level].userData;
      const g=level===0&&(cinematicTrees&&kind>=7||summer&&kind===7)?
        forestFloorGeometry(kind,variant,floraDetail,summer,!cinematicTrees):
        level<2?plantGeometry(kind,level,variant,cinematicTrees||branched&&kind<5,
          materials[level].userData.understory,materials[level].userData.detailedFlora,materials[level].userData.rockPlants,
          materials[level].userData.closeFlora,materials[level].userData.foldedSprays,materials[level].userData.floraDetail,materials[level].userData.summer,materials[level].userData.fieldFeatures?.m79):
        cinematicTrees&&level===2?crownFan():billboard();
      templates.set(id,g);
    }
    return templates.get(id);
  }
  function makePage(level,kind,variant) {
    const size=level===0&&kind>=6?1024:[256,2048,16384,16384,8192][level];
    const source=template(level,kind,variant);
    const buffer=new Placements(size);
    // Views for ground contact, shadows and inspection share the upload array.
    const attributes={...source.attributes,baseHeight:buffer.field(0),shape:buffer.field(4),
      ground:buffer.field(8),arrival:buffer.field(STRIDE)};
    const geometry={id:++nextPage,template:source,buffer,index:source.index,attributes,instanceCount:0};
    const mesh={geometry,material:materials[level],level,parent:root,visible:false,
      name:'Forest '+(level===4?'shadows':'LOD '+level)};
    root.children.push(mesh);
    return {mesh,buffer,size,count:0,uploaded:0,valid:0,triangles:source.index.count/3};
  }
  function bank(){
    const lists=[],lookup=[];
    let bytes=0;
    return {
      get bytes(){return bytes;},
      begin(){
        for(const list of lists){
          list.active=0;
          for(const page of list.pages){
            // A hidden page can miss submission. Only reuse rows acknowledged
            // by the renderer, including when an unfinished pack is restarted.
            if(page.buffer.updateRanges.length)page.valid=0;
            page.count=page.uploaded=0;
          }
        }
      },
      add(level,array,i,baseY=array[i+1],arrival=0,detail=0){
        const kind=level<2?array[i+6]:0,variant=level===0?Math.min(2,Math.floor(array[i+5]*3)):0;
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
        if(page.count<=page.valid){
          // Stop comparing as soon as the new sequence diverges. Most
          // changed pages diverge immediately. No second array or hash.
          if(!frame&&out[offset]===array[i]&&out[offset+1]===Math.fround(baseY)&&
            out[offset+2]===array[i+2]&&out[offset+STRIDE]===Math.fround(arrival)&&
            out[offset+STRIDE+1]===Math.fround(detail)){
            let k=3;
            while(k<STRIDE&&out[offset+k]===array[i+k])k++;
            if(k===STRIDE)return;
          }
          page.valid=page.count-1;
        }
        out[offset]=array[i];out[offset+1]=baseY;out[offset+2]=array[i+2];out[offset+3]=array[i+3];
        // The forest vertex shader consumes absolute instance positions,
        // independently of the scene graph used by buildings and props.
        if(frame){
          out[offset]=frame.x+frame.sx*array[i];
          out[offset+1]=frame.y+baseY;
          out[offset+2]=frame.z+array[i+2];
        }
        out[offset+4]=array[i+4];out[offset+5]=array[i+5];out[offset+6]=array[i+6];out[offset+7]=array[i+7];
        out[offset+8]=array[i+8];out[offset+9]=array[i+9];out[offset+10]=array[i+10];out[offset+11]=array[i+11];
        out[offset+STRIDE]=arrival;out[offset+STRIDE+1]=detail;
      },
      refreshContact(eye,sampleHeight,radius){
        // A changed clipmap is already visible this frame. Update just the
        // near part of each active page, including its projected shadows.
        const limit=radius*radius;
        for(const list of lists)for(const {buffer,count} of list.pages){
          const data=buffer.array;
          let first=count*GPU_STRIDE,last=0;
          for(let i=0;i<count*GPU_STRIDE;i+=GPU_STRIDE){
            const x=frame?(data[i]-frame.x)/frame.sx:data[i];
            const z=frame?data[i+2]-frame.z:data[i+2],dx=x-eye.x,dz=z-eye.z;
            if(dx*dx+dz*dz>limit)continue;
            const local=sampleHeight(x,z);
            const h=frame&&Number.isFinite(local)?local+frame.y:local;
            if(!Number.isFinite(h)||Math.abs(data[i+1]-h)<.001)continue;
            data[i+1]=h;
            first=Math.min(i+1,first);last=i+2;
          }
          if(last>first){
            buffer.addUpdateRange(first,last-first);buffer.version++;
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
            if(!uploaded&&buffer.updateRanges.length){
              // Contact can change the shared prefix after the last add.
              page.valid=0;
              buffer.clearUpdateRanges();
            }
            const first=Math.max(uploaded,page.valid);
            if(count>first){
              buffer.addUpdateRange(first*GPU_STRIDE,(count-first)*GPU_STRIDE);
              buffer.version++;
            }
            page.valid=page.uploaded=count;
          }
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
    for(const g of templates.values()){
      for(const attr of Object.values(g.attributes))n+=attr.array.byteLength;
      n+=g.index.array.byteLength;
    }
    return n;
  },dispose(){a.dispose();b.dispose();turn.dispose();for(const g of templates.values())g.dispose();templates.clear();}};
}
