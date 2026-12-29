import {airfieldPoint} from './bjorli-apron-height.js';

// Small, irregular groups along the clubhouse access road and behind the
// hangar. Positions and heights in metres are visual estimates. All pass
// through the normal terrain, runway, water and obstruction vetoes.
const stands=[
 [-60,16,8,'birch'],[-59,11,11,'pine'],[-62,8,6,'mountain'],
 [-61,4,12,'spruce'],[-57,2,9,'birch'],[-54,-2,7,'pine'],
 [-58,-5,10,'pine'],[-51,-7,5,'mountain'],[-51,-10,8,'birch'],
 [-52,-13,12,'spruce'],[-49,-18,9,'pine'],[-44,-16,6,'birch'],
 [-55,-22,8,'pine'],[-48,-24,11,'spruce'],[-50,-28,7,'mountain'],
 [-59,15,2,'shrub'],[-59,8,1.7,'shrub'],[-49,-12,2.3,'shrub'],
 [-54,-16,1.9,'shrub'],[-46,-19,2.4,'shrub']
];
export const clubhouseTrees=stands.map(([x,z,height,species])=>({...airfieldPoint(x,z),height,species}));
