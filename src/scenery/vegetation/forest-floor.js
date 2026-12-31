import {plantTemplate} from './plant-template.js';
import {random,GRAVEL,LITTER} from './habitat.js';

// Same unit height and diameter as the plant meshes. One instance
// describes a tuft or a small group of debris, with no alpha texture.
export function forestFloorGeometry(kind,variant,floraDetail=false,summer=false,compact=false) {
  let step=0;
  const rand=()=>random(5191+kind*7919+variant*53,step++);
  const position=[],normal=[],uv=[],part=[],index=[];
  function point(x,y,z,nx,ny,nz){
    const length=Math.hypot(nx,ny,nz);
    position.push(x,y,z);
    normal.push(nx/length,ny/length,nz/length);
    uv.push(.5,y);
    part.push(3);
  }
  if(kind===GRAVEL){
    // Three irregular five-sided stones with buried bases and a tilted top.
    for(let i=0;i<3;i++){
      const a=2.094*i+rand()*.45;
      const x=Math.cos(a)*.27,z=Math.sin(a)*.27;
      const width=.075+rand()*.103,top=width*(4.4+rand());
      const start=part.length;
      point(x+width*.22,top,z,0,1,0);
      for(let j=0;j<5;j++){
        const angle=j*1.256637+rand()*.36;
        const u=Math.cos(angle),v=Math.sin(angle);
        point(x+width*u*.71,top*(.32+.54*rand()),z+width*v*.55,u,.91,v);
        point(x+width*u,-.24,z+width*v*.79,u,.32,v);
        const p=start+1+j*2,q=start+1+(j+1)%5*2;
        index.push(start,q,p,p,q,q+1,p,q+1,p+1);
      }
    }
  }else if(kind===LITTER){
    // Folded leaves, with a raised centre rib. Their long axes vary
    // independently within the group so individual leaves catch light.
    for(let i=0;i<6;i++){
      const x=(rand()-.5)*.72,z=(rand()-.5)*.72;
      const angle=6.283185*rand(),u=Math.cos(angle),v=Math.sin(angle);
      const p=part.length,len=.09+.055*rand(),width=.23*len;
      point(x+u*len,.08,z+v*len,0,1,0);
      point(x-u*len,.24+.32*rand(),z-v*len,0,1,0);
      for(const sign of [-1,1]){
        point(x-v*width*sign,.04,z+u*width*sign,-v*sign,1,u*sign);
      }
      index.push(p,p+1,p+3,p,p+2,p+1);
    }
  }else{
    // Three knots of thin blades leaning together, plus shorter dry
    // blades around their bases. Use three faces only on the taller blades.
    const dx=(rand()-.5)*.19,dz=(rand()-.5)*.19;
    for(let j=0;j<3;j++){
      const angle=2.094*j+.29*rand(),r=.11+rand()*.15;
      const cx=Math.cos(angle)*r,cz=Math.sin(angle)*r;
      if(summer){
        // A rooted sedge fan replaces two short single-triangle blades.
        // Retain the three bent leaders and the original triangle count.
        const p=part.length,u=Math.cos(angle),v=Math.sin(angle);
        // Fan each knot out from the root and twist it through the knee.
        // Share the profile between both edges to keep the stem continuous.
        const top=compact?.45+.54*rand():.68;
        const reach=compact?.065+.16*rand():0;
        const twist=compact?(rand()-.5)*1.55:0;
        for(const end of (compact?[0,.5,1]:[0,1]))for(const side of [-1,1]){
          const width=compact?.076+.17*end:.105+.09*end;
          const a=angle+end*twist,tx=Math.cos(a),tz=Math.sin(a);
          const lean=end*end;
          point(cx+side*tz*width+(dx+u*reach)*lean,end*top-.12*(1-end),
            cz-side*tx*width+(dz+v*reach)*lean,tx,.35+end*(compact?.98:.5),tz);
          uv[uv.length-2]=.5+side*.5;
          uv[uv.length-1]=end;
          part[part.length-1]=1.25;
        }
        index.push(p,p+1,p+2,p+2,p+1,p+3);
        if(compact)index.push(p+2,p+3,p+4,p+4,p+3,p+5);
      }
      // The compact profile uses only the three arched sedge fans.
      if(compact)continue;
      for(let i=0;i<(summer?3:5);i++){
        const a=i*2.4+rand()*.68,u=Math.cos(a),v=Math.sin(a);
        const offset=.035+.10*rand(),x=cx+u*offset,z=cz+v*offset;
        const w=.006+.009*rand(),p=part.length;
        point(x-v*w,-.09,z+u*w,u,.29,v);
        point(x+v*w,-.09,z-u*w,u,.29,v);
        const reach=floraDetail?.07+offset: .10;
        const tx=x+dx+u*reach,ty=(.32+rand()*.68)*(i<3?1:.63),tz=z+dz+v*reach;
        if(i<3){
          // Turn the middle section off the root plane and arch tall
          // blades towards the shared lean of the tussock.
          const turn=floraDetail?(offset-.085)*12:0;
          const aU=u*Math.cos(turn)-v*Math.sin(turn),aV=v*Math.cos(turn)+u*Math.sin(turn);
          const mx=x+.27*(tx-x),mz=z+.27*(tz-z),my=ty*(floraDetail?.69:.58);
          point(mx-aV*w*.64,my,mz+aU*w*.64,aU,.52,aV);
          point(mx+aV*w*.64,my,mz-aU*w*.64,aU,.52,aV);
          point(tx,ty,tz,u,.92,v);
          index.push(p,p+1,p+2,p+2,p+1,p+3,p+2,p+3,p+4);
        }else{
          point(tx,ty,tz,u,.82,v);
          index.push(p,p+1,p+2);
        }
        // Small folded flowers on the ends of selected uncut blades.
        if(i===0&&variant===2){
          for(let k=0;k<4;k++){
            const a=k*Math.PI/2,b=a+Math.PI/2;
            point(tx,ty,tz,0,1,0);
            for(const angle of [a,b])point(tx+.027*Math.cos(angle),ty+.035,tz+.027*Math.sin(angle),u,1,v);
            for(let n=1;n<=3;n++)uv[uv.length-2*n]=-1;
            const q=part.length-3;
            index.push(q,q+1,q+2);
          }
        }
      }
    }
  }
  return plantTemplate(position,uv,index,normal,part);
}
