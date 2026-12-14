// Bounded M7 feasibility fixture. Run in isolation with node --expose-gc.
import { MeshBasicMaterial, REVISION } from 'three';
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
import { implicitFamilies } from '../src/geometry/implicit-descriptors.js';
import * as generator from '../src/geometry/generators/implicit.js';

function threeMesh(id,p,{grid}){
  // One outer sample layer per side for Three's finite differences.
  const {sample}=generator[id+'Field'](p),n=grid+3;
  const mesh=new MarchingCubes(n,new MeshBasicMaterial(),true,false,120000);
  mesh.isolation=0;
  let i=0;
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    mesh.field[i++]=-sample((x-1)*(2/grid)-1,(y-1)*(2/grid)-1,(z-1)*(2/grid)-1);
  }
  mesh.update();
  mesh.material.dispose();
  return mesh.geometry;
}

function describe(g,grid){
  const {position,normal,uv}=g.attributes;
  const vertices=g.index?position.count:g.drawRange.count;
  const triangles=(g.index?.count??vertices)/3;
  const index=i=>g.index?g.index.getX(i):i;
  let collapsedUV=0,flippedUV=0,nonUnit=0;
  const weld=new Map(),ids=new Uint32Array(vertices),edges=new Map();
  function edge(a,b){
    const key=Math.min(a,b)*vertices+Math.max(a,b);
    const e=edges.get(key)??[0,0];
    e[0]++;
    e[1]+=a>b?1:-1;
    edges.set(key,e);
  }
  for(let i=0;i<vertices;i++){
    const key=Math.round(position.getX(i)*1e5)+','+Math.round(position.getY(i)*1e5)+','+Math.round(position.getZ(i)*1e5);
    if(!weld.has(key))weld.set(key,i);
    ids[i]=weld.get(key);
    if(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)>1e-4)nonUnit++;
  }
  for(let i=0;i<3*triangles;i+=3){
    const a=index(i),b=index(i+1),c=index(i+2);
    edge(ids[a],ids[b]);edge(ids[b],ids[c]);edge(ids[c],ids[a]);
    const area=(uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a))-
      (uv.getY(b)-uv.getY(a))*(uv.getX(c)-uv.getX(a));
    if(Math.abs(area)<1e-10)collapsedUV++;
    else if(area<0)flippedUV++;
  }
  const indexBytes=g.index?.array.byteLength??0;
  const geometryBytes=position.count*32+indexBytes;
  // Main typed buffers only. JS arrays, object overhead and renderer excluded.
  const scratchBytes=g.index?16*(grid+1)**3+36*weld.size:28*(grid+3)**3+432;
  let badEdges=0;
  for(const [count,winding] of edges.values())if(count!==2||winding!==0)badEdges++;
  return {vertices,triangles,welded:weld.size,badEdges,nonUnit,collapsedUV,flippedUV,
    activeBytes:vertices*32+indexBytes,geometryBytes,typedBytes:geometryBytes+scratchBytes};
}

const results=[];
for(const [id,d] of Object.entries(implicitFamilies)){
  const p=Object.fromEntries(Object.entries(d.params).map(([k,v])=>[k,v.default]));
  for(const [quality,r] of Object.entries(d.quality)){
    for(const method of ['three','indexed']){
      const build=()=>method==='three'?threeMesh(id,p,r):generator[id](p,r);
      const times=[];
      for(let i=0;i<12;i++){
        const t=performance.now(),g=build();
        g.dispose();
        if(i>=3)times.push(performance.now()-t);
      }
      times.sort((a,b)=>a-b);
      // Allocation deltas are process observations, not a peak-heap guarantee.
      global.gc?.();
      const before=process.memoryUsage(),g=build(),after=process.memoryUsage();
      results.push({id,quality,grid:r.grid,method,...describe(g,r.grid),
        minMs:+times[0].toFixed(2),medianMs:+times[4].toFixed(2),maxMs:+times[8].toFixed(2),
        heapDeltaBytes:after.heapUsed-before.heapUsed,
        bufferDeltaBytes:after.arrayBuffers-before.arrayBuffers});
      g.dispose();
    }
  }
}
console.log(JSON.stringify({node:process.version,three:REVISION,gc:Boolean(global.gc),results},null,2));
