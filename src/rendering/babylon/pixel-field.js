import {Constants} from '@babylonjs/core/Engines/constants.js';
import {Observable} from '@babylonjs/core/Misc/observable.js';
import {RawTexture} from '@babylonjs/core/Materials/Textures/rawTexture.js';

// Linear, clamp-to-edge data with no vertical flip or mip chain. A field
// can be shared by several scenes. Each library owns its own GPU copy.
export class PixelField {
  version=0;
  onDisposeObservable=new Observable();
  constructor(data,width,height,format,type=Constants.TEXTURETYPE_UNSIGNED_BYTE){
    this.image={data,width,height};
    this.format=format;
    this.type=type;
  }
  set needsUpdate(value){if(value)this.version++;}
  create(scene){
    const {data,width,height}=this.image;
    const texture=new RawTexture(data,width,height,this.format,scene,false,false,
      Constants.TEXTURE_BILINEAR_SAMPLINGMODE,this.type);
    texture.gammaSpace=false;
    texture.anisotropicFilteringLevel=1;
    return texture;
  }
  dispose(){this.onDisposeObservable.notifyObservers(this);}
}
