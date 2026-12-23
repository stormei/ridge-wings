// High-pass the sampled turbulent velocity, not the aircraft's rate of
// climb. A sustained updraft or a coordinated turn should settle to quiet.
export function createAirBumps(){
 let mean=null,level=0;
 return {
  reset(){mean=null;level=0;},
  get level(){return level;},
  step(dt,air){
   const gust=air?.turbulence;
   if(!Number.isFinite(gust)||!(air.agl>0)){this.reset();return;}
   mean??=gust;
   mean+=(gust-mean)*-Math.expm1(-dt/.85);
   const peak=Math.min(1,Math.abs(gust-mean)/.35)*Math.min(1,air.agl/15);
   level+=(peak-level)*-Math.expm1(-dt/(peak>level?.055:.28));
  }
 };
}
