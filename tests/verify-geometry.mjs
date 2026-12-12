import assert from 'node:assert/strict';
import {buildRibbon,VARIATIONS} from '../src/geometry.js';
import {CONTROL_GROUPS,DEFAULTS,SHAPE_PRESETS} from '../src/settings.js';
import {Vector3} from 'three';
const a=new Vector3(),b=new Vector3(),c=new Vector3(),ab=new Vector3(),ac=new Vector3();
let tested=0;
for(const [variation,spec] of Object.entries(VARIATIONS)) {
  for(const parameters of [
    ...Object.values(SHAPE_PRESETS).map(p=>({...DEFAULTS,width:spec.width,twist:spec.twist,...p})),
    {...DEFAULTS,...Object.fromEntries(CONTROL_GROUPS.shape.map(([key,,min])=>[key,min]))},
    {...DEFAULTS,...Object.fromEntries(CONTROL_GROUPS.shape.map(([key,,,max])=>[key,max]))},
  ]) {
    const g=buildRibbon({variation,...parameters});
    const p=g.attributes.position,n=g.attributes.normal,idx=g.index.array;
    assert([...p.array,...n.array].every(Number.isFinite),'finite geometry and normals');
    for(let i=0;i<n.count;i++)assert(Math.abs(a.fromBufferAttribute(n,i).length()-1)<1e-5,'unit normals');
    let minArea=Infinity;
    for(let i=0;i<idx.length;i+=3) {
      a.fromBufferAttribute(p,idx[i]);b.fromBufferAttribute(p,idx[i+1]);c.fromBufferAttribute(p,idx[i+2]);
      const area=ab.subVectors(b,a).cross(ac.subVectors(c,a)).length()/2;
      assert(area>1e-10,'no degenerate triangles');minArea=Math.min(minArea,area);
    }
    const {segments,crossCount}=g.userData,stride=crossCount+1;
    const same=(x,y)=>{assert(a.fromBufferAttribute(p,x).distanceTo(b.fromBufferAttribute(p,y))<1e-7,'position seam');assert(a.fromBufferAttribute(n,x).distanceTo(b.fromBufferAttribute(n,y))<1e-7,'normal seam');};
    for(let j=0;j<=crossCount;j++)same(j,segments*stride+j);
    for(let i=0;i<=segments;i++)same(i*stride,i*stride+crossCount);
    // Weld UV seams logically and prove every topological edge has two faces.
    const canonical=i=>{const row=Math.floor(i/stride)%segments,col=(i%stride)%crossCount;return row*crossCount+col;};
    const edges=new Map();
    for(let i=0;i<idx.length;i+=3)for(let k=0;k<3;k++) {
      const x=canonical(idx[i+k]),y=canonical(idx[i+(k+1)%3]),key=x<y?`${x}:${y}`:`${y}:${x}`;
      edges.set(key,(edges.get(key)||0)+1);
    }
    assert([...edges.values()].every(count=>count===2),'closed two-manifold mesh');
    assert.equal(p.count,15785);assert.equal(idx.length/3,30720);
    console.log(`${variation}: pinch ${parameters.pinch}, bulge ${parameters.bulge}, width ${parameters.width} — closed seams, unit normals, no degenerate faces, min triangle area ${minArea.toExponential(2)}`);
    tested++;g.dispose();
  }
}
// Verify each exposed shape control changes actual vertices for every variation.
for(const variation of Object.keys(VARIATIONS))for(const [key,,min,max] of CONTROL_GROUPS.shape){
  const low=buildRibbon({...DEFAULTS,variation,[key]:min}),high=buildRibbon({...DEFAULTS,variation,[key]:max});
  const p=low.attributes.position.array,q=high.attributes.position.array;
  const rms=Math.sqrt(p.reduce((sum,value,i)=>sum+(value-q[i])**2,0)/p.length);
  assert(rms>.0005,`${variation} / ${key} must visibly deform geometry`);low.dispose();high.dispose();
}
console.log(`PASS: ${tested} default/limit meshes. Global self-intersection is assessed separately; topology checks do not prove it.`);
