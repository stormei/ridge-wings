// CPU input to the Babylon texture library. A retained atlas can publish
// new pixels without replacing its GPU texture or its shader bindings.
export class TerrainImage extends EventTarget {
 name='Terrain imagery';
 version=1;
 channel=0;
 generateMipmaps=true;
 userData={};
 rotation=0;
 offset={x:0,y:0};
 center={x:0,y:0};
 repeat={x:1,y:1};
 constructor(image,anisotropy=1,slope=false){
  super();
  this.image=image;
  this.anisotropy=anisotropy;
  this.isDataTexture=slope;
  this.isCanvasTexture=!slope;
  this.colorSpace=slope?'':'srgb';
  this.flipY=!slope;
 }
 set needsUpdate(value){if(value)this.version++;}
 dispose(){this.dispatchEvent(new Event('dispose'));}
}
