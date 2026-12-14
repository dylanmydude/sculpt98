import {BufferGeometry,Float32BufferAttribute} from 'three';
import {wrappedNormals} from './seam.js';

// Radial Lp sections avoid the large sampling gaps near the axes of signed powers.
function section(x,y,p){
  return Math.pow(Math.abs(x)**p+Math.abs(y)**p,-1/p);
}

export function inflated(p,{segments,rings}){
  const positions=[],uv=[],indices=[],stride=segments+1;
  const rim=Array.from({length:stride},(_,j)=>{
    const a=j===segments?0:j*2*Math.PI/segments,x=Math.cos(a),y=Math.sin(a);
    return {x:x*p.width/2,y:y*p.height/2,r:section(x,y,8-6*p.rounding),
      petal:p.lobes ? .15*Math.cos(a*p.lobes):0,wrinkle:Math.cos(a*p.pleats)};
  });
  // Keep gathers shallow enough for low-profile cushions at preview resolution.
  const amplitude=(.06-.05*p.tension)*Math.min(1,4*p.inflation/Math.max(p.width,p.height));
  // Sample the seam even with an odd number of rings.
  const middle=Math.floor(rings/2);
  for(let i=1;i<rings;i++){
    const t=(i-middle)/(i<middle?middle:rings-middle);
    const a=t*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
    const radius=section(c,s,3.1-1.1*p.tension);
    const inset=p.seam*Math.exp(-((s/p.seamWidth)**2));
    const gather=amplitude*Math.exp(-((Math.abs(s)-.21)**2)/.029);
    for(const [j,{x,y,r,petal,wrinkle}] of rim.entries()){
      const breadth=1+(r-1+petal)*c*c;
      const radial=radius*c*breadth*(1-inset+gather*wrinkle);
      positions.push(x*radial,y*radial,p.inflation*s*radius);
      uv.push(j/segments,(1+t)/2);
      if(i>1&&j<segments){
        const a=(i-2)*stride+j,b=a+stride;
        indices.push(a,a+1,b,a+1,b+1,b);
      }
    }
  }
  // Distinct pole UVs per wedge prevent collapsed triangles and interpolation across the wrap.
  const poles=positions.length/3;
  for(let j=0;j<segments;j++){
    const pole=poles+2*j,top=(rings-2)*stride+j,u=(j+.5)/segments;
    positions.push(0,0,-p.inflation,0,0,p.inflation);
    uv.push(u,0,u,1);
    indices.push(pole,j+1,j,top,top+1,pole+1);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.setIndex(indices);
  wrappedNormals(g,segments,poles);
  const n=g.attributes.normal;
  for(let i=poles;i<n.count;i+=2){
    n.setXYZ(i,0,0,-1);
    n.setXYZ(i+1,0,0,1);
  }
  return g;
}
