import {BufferGeometry,BufferAttribute} from 'three';
import {wrappedNormals} from './seam.js';

export function shell(p,{segments,section}){
  const stride=section+1,wall=(segments+1)*stride,capStart=2*wall,count=capStart+4*stride;
  const positions=new Float32Array(count*3),uv=new Float32Array(count*2);
  const indices=new Uint16Array(12*section*(segments+1));
  const circle=Array.from({length:stride},(_,j)=>{
    const a=j===section?0:j*2*Math.PI/section;
    return {cos:Math.cos(a),sin:Math.sin(a)};
  });
  let next=0;
  function quad(a,reverse){
    const b=a+stride;
    indices[next++]=a;
    indices[next++]=reverse?a+1:b;
    indices[next++]=reverse?b:a+1;
    indices[next++]=b;
    indices[next++]=reverse?a+1:b+1;
    indices[next++]=reverse?b+1:a+1;
  }
  // Sweep in radial half-planes. The growth and aperture limits separate adjacent turns.
  const cos=Math.cos(.38),sin=Math.sin(.38);
  // Allocate U by arc length on the reference spiral so the large mouth
  // gets more texels. Keep this metric fixed when animating turns or growth.
  const pitch=1.32*2.2,span=Math.expm1(pitch);
  for(let i=0;i<=segments;i++){
    const u=i/segments,t=(u-1)*p.turns,a=t*2*Math.PI-.45;
    const along=Math.expm1(pitch*u)/span;
    const x=Math.cos(a),y=Math.sin(a),r=1.7*Math.exp(p.growth*t);
    const tube=r*p.aperture*(.78+.22*u**8);
    for(let j=0;j<=section;j++){
      const c=circle[j].cos,s=circle[j].sin;
      const ridge=p.ridges?p.ridgeDepth*Math.cos(2*Math.PI*p.ridges*u+.45*s):0;
      for(let side=0;side<=1;side++){
        const radius=tube*(1+ridge)*(1-side*p.thickness),v=side*wall+i*stride+j;
        const distance=r+radius*c,z=p.lift*r+radius*s;
        positions[3*v]=x*distance;
        positions[3*v+1]=y*distance*cos-z*sin;
        positions[3*v+2]=y*distance*sin+z*cos;
        uv[2*v]=along;
        uv[2*v+1]=side?1-j/section:j/section;
        if(i<segments&&j<section)quad(v,side);
      }
    }
  }
  // End annuli reuse exact wall coordinates with independent normals and planar UVs.
  for(const start of [true,false]){
    const base=capStart+(start?0:2*stride);
    for(const inner of [false,true]){
      const offset=(inner?wall:0)+(start?0:segments*stride),r=inner?(1-p.thickness)/2:.5;
      const v=base+(inner?stride:0);
      positions.copyWithin(3*v,3*offset,3*(offset+stride));
      for(let j=0;j<=section;j++){
        uv[2*(v+j)]=.5+r*circle[j].cos;
        uv[2*(v+j)+1]=.5+(start?r:-r)*circle[j].sin;
        if(!inner&&j<section)quad(v+j,start);
      }
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new BufferAttribute(positions,3));
  g.setAttribute('uv',new BufferAttribute(uv,2));
  g.setIndex(new BufferAttribute(indices,1));
  g.center();
  wrappedNormals(g,section,capStart);
  // Each rim lies in a radial plane. Keep it flat right through the UV seam.
  for(const start of [true,false]){
    const angle=(start?-p.turns*2*Math.PI:0)-.45,sign=start?-1:1;
    const base=capStart+(start?0:2*stride),x=-Math.sin(angle)*sign,y=Math.cos(angle)*sign;
    for(let j=0;j<2*stride;j++)g.attributes.normal.setXYZ(base+j,x,y*cos,y*sin);
  }
  g.userData.capStart=capStart;
  g.userData.capSize=2*stride;
  return g;
}
