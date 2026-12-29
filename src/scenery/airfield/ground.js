import {Matrix,Quaternion,Vector2,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Color3} from '@babylonjs/core/Maths/math.color.js';
import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Texture} from '@babylonjs/core/Materials/Textures/texture.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';
import {PixelField} from '../../rendering/babylon/pixel-field.js';
import {TerrainStreamAttribute as Stream,publishNormalsAndBounds} from '../terrain/terrain-surface.js';
import {gridSurface} from '../terrain/terrain-grid-surface.js';

export function smoothstep(x,a,b){
 const t=Math.min(1,Math.max(0,(x-a)/(b-a)));
 return t*t*(3-2*t);
}
export const linear=hex=>Color3.FromInts(hex>>16,(hex>>8)&255,hex&255).toLinearSpace(true);
export const floats=(values,size)=>new Stream(new Float32Array(values),size);

// Keep the original triangle order and terrain contact samples. Only a
// height revision needs to republish normals and bounds.
export function groundGeometry(positions,{colors,uv,indices,normals,deferSurface=false}={}){
 const attributes={position:floats(positions,3)};
 if(colors)attributes.color=floats(colors,3);
 if(uv)attributes.uv=floats(uv,2);
 const Index=attributes.position.count>65535?Uint32Array:Uint16Array;
 const index=new Stream(indices?new Index(indices):Index.from({length:attributes.position.count},(_,i)=>i),1);
 const g={attributes,index,userData:{},
  computeVertexNormals(){publishNormalsAndBounds(this,gridSurface(attributes.position.array,index.array));},
  computeBoundingSphere(){if(attributes.position.version!==this.userData.terrainBoundsVersion)this.computeVertexNormals();},
  dispose(){this.attributes=null;this.index=null;}
 };
 // Roads publish their first normals and bounds after the terrain drape.
 if(!deferSurface)g.computeVertexNormals();
 if(normals)attributes.normal=floats(normals,3);
 return g;
}

export function plane(width,length,n=1,shape,rows=n){
 const p=[],uv=[],indices=[],normals=[];
 for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
  p.push((i/n-.5)*width,(.5-j/rows)*length,0);
  normals.push(0,0,1);
  uv.push(i/n,1-j/rows);
  if(i<n&&j<rows){
   const a=j*(n+1)+i,b=a+n+1;
   indices.push(a,b,a+1,b,b+1,a+1);
  }
 }
 shape?.(p,uv);
 return groundGeometry(p,{uv,indices,normals});
}

// Linear procedural masks have north-first rows. Painted canvas textures
// use sRGB mipmaps and the opposite row order.
export class GroundMap extends PixelField {
 generateMipmaps=true;
 constructor(data,width,height,{repeatU=false,repeatV=false,anisotropy=1,canvas=false}={}){
  super(data,width,height,Constants.TEXTUREFORMAT_RGBA);
  Object.assign(this,{repeatU,repeatV,anisotropy,canvas,flipY:canvas});
 }
 create(scene){
  const {data,width,height}=this.image;
  const map=new RawTexture(this.canvas?null:data,width,height,this.format,scene,true,this.canvas,
   Texture.TRILINEAR_SAMPLINGMODE,this.type,0,this.canvas);
  if(this.canvas)scene.getEngine().updateDynamicTexture(map.getInternalTexture(),data,true);
  map.gammaSpace=this.canvas;
  map.wrapU=this.repeatU?Texture.WRAP_ADDRESSMODE:Texture.CLAMP_ADDRESSMODE;
  map.wrapV=this.repeatV?Texture.WRAP_ADDRESSMODE:Texture.CLAMP_ADDRESSMODE;
  map.anisotropicFilteringLevel=this.anisotropy;
  return map;
 }
}
export const paintMap=(canvas,anisotropy=8)=>new GroundMap(canvas,canvas.width,canvas.height,{canvas:true,anisotropy});

// The shared PBR library owns the Babylon material and its WGSL plugins.
export function groundStyle({color=0xffffff,...options}={}){
 return Object.assign(new EventTarget(),{name:'',userData:{},color:linear(color),normalScale:Vector2.One(),
  opacity:1,alphaTest:0,side:0,depthTest:true,depthWrite:true,colorWrite:true,fog:true,
  polygonOffsetFactor:0,polygonOffsetUnits:0,version:0,roughness:1,...options,
  dispose(){this.dispatchEvent(new Event('dispose'));}
 });
}

export class GroundPart {
 position=Vector3.Zero();
 rotation=Vector3.Zero();
 scale=Vector3.One();
 world=Matrix.Identity();
 local=Matrix.Identity();
 orientation=Quaternion.Identity();
 children=[];
 userData={};
 visible=true;
 name='';
 shearX=0;
 shearZ=0;
 constructor(geometry,material){this.geometry=geometry;this.material=material;}
 add(part){this.children.push(part);part.parent=this;}
 traverse(fn){fn(this);for(const child of this.children)child.traverse(fn);}
 traverseVisible(fn){if(this.visible){fn(this);for(const child of this.children)child.traverseVisible(fn);}}
 updateWorld(parent){
  // Local XYZ Euler order, including the oblique painted apron label.
  const {x,y,z}=this.rotation;
  const a=Math.sin(x/2),b=Math.cos(x/2),c=Math.sin(y/2),d=Math.cos(y/2),e=Math.sin(z/2),f=Math.cos(z/2);
  this.orientation.set(a*d*f+b*c*e,b*c*f-a*d*e,b*d*e+a*c*f,b*d*f-a*c*e);
  Matrix.ComposeToRef(this.scale,this.orientation,this.position,this.local);
  if(this.shearX||this.shearZ){
   this.local.m[4]=this.shearX;
   this.local.m[6]=this.shearZ;
  }
  this.local.multiplyToRef(parent,this.world);
 }
 removeFromParent(){
  if(!this.parent)return;
  const list=this.ownerList?this.parent[this.ownerList]:
   this.parent instanceof GroundPart?this.parent.children:this.parent.airfieldParts;
  list.splice(list.indexOf(this),1);
  this.parent=null;
 }
 dispose(){
  this.removeFromParent();
  this.traverse(part=>{
   part.onRelease?.();
   // CPU templates can outlive a single draw. Babylon releases the GPU
   // geometry when its last referencing mesh retires.
   part.geometry=null;
   for(const map of [part.material?.map,part.material?.roughnessMap,part.material?.normalMap]){
    if(map instanceof PixelField)map.dispose();
   }
   part.material?.dispose();
  });
 }
}

// External scenery owners supply only visibility, attachment and site pose.
export function attachGround(owner,part){
 if(owner instanceof GroundPart){owner.add(part);return part;}
 (owner.airfieldParts??=[]).push(part);
 part.parent=owner;
 return part;
}
