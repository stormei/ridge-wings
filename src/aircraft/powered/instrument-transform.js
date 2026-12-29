import {createFlightRoot} from '../flight-part.js';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core/Maths/math.vector.js';
import {Lerp} from '@babylonjs/core/Maths/math.scalar.functions.js';

export function interpolate(table,x){
 if(!table.length)return x;
 if(x<=table[0][0])return table[0][1];
 for(let i=1;i<table.length;i++)if(x<=table[i][0]){
  const a=table[i-1],b=table[i];
  return Lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]));
 }
 return table.at(-1)[1];
}

const rotation=Quaternion.Identity(),offset=new Vector3();
// FlightGear translations use metres, rotary tracks use degrees.
export function applyInstrumentTransform({pivot,axis,translate,neutral},value){
 if(translate){
  offset.copyFrom(neutral);
  axis.scaleAndAddToRef(value,offset);
  pivot.position.copyFrom(offset);
 }else{
  Quaternion.RotationAxisToRef(axis,value*Math.PI/180,rotation);
  pivot.quaternion.copyFrom(rotation);
 }
}

// FlightGear defines the pivot in owner coordinates. Resolve it before
// reparenting and preserve each animated part's existing world transform.
export function createInstrumentPivot(owner,parts,centre){
 const parent=parts.every(p=>p.parent===parts[0].parent)?parts[0].parent:owner;
 owner.updateWorldMatrix(true,true);
 const local=owner.node.getWorldMatrix().multiply(Matrix.Invert(parent.node.getWorldMatrix()));
 const pivot=createFlightRoot(owner.node.getScene(),'FlightGear joint');
 Vector3.TransformCoordinatesToRef(Vector3.FromArray(centre),local,pivot.position);
 parent.attach(pivot);pivot.updateWorldMatrix(true,false);
 const inverse=Matrix.Invert(pivot.node.getWorldMatrix());
 for(const part of parts){
  const matrix=part.node.getWorldMatrix().multiply(inverse);
  pivot.attach(part);
  matrix.decompose(part.scale,part.quaternion,part.position);
 }
 return pivot;
}
