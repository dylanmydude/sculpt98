import assert from 'node:assert/strict';
import { Ray, Vector2, Vector3 } from 'three';
import { FINISHES } from '../src/appearance/descriptors.js';
import { createFinishMaps } from '../src/appearance/finishes.js';
import { implicitFamilies } from '../src/geometry/implicit-descriptors.js';
import * as generator from '../src/geometry/generators/implicit.js';
import { lattice } from '../src/geometry/noise.js';

const a=new Vector3(),b=new Vector3(),c=new Vector3(),face=new Vector3(),normal=new Vector3();
const ray=new Ray(),hit=new Vector3();
function intersects(t,s){
  for(let i=0;i<3;i++){
    ray.origin.copy(t[i]);
    ray.direction.subVectors(t[(i+1)%3],t[i]);
    const length=ray.direction.length();
    ray.direction.normalize();
    if(ray.intersectTriangle(...s,false,hit)){
      const distance=hit.distanceTo(t[i]);
      if(distance>1e-7&&distance<length-1e-7)return true;
    }
  }
  return false;
}

// Each triangle lies inside a single extraction cell. Batch adjacent
// 2x2x2 cells for segment tests. Batches meet only at shared contour
// edges, checked independently by welded edge incidence.
function checkCell(cells,field,grid,ids){
  let key=0;
  for(let i=0;i<3;i++){
    const cell=v=>((v.getComponent(i)-field.center[i])/field.scale[i]+1)*grid/2;
    const x=cell(a),y=cell(b),z=cell(c),k=Math.floor((x+y+z)/3);
    assert(k>=0&&k<grid&&Math.min(x,y,z)>=k-1e-5&&Math.max(x,y,z)<=k+1+1e-5);
    key=key*grid+Math.floor(k/2);
  }
  if(!cells.has(key))cells.set(key,[]);
  const bin=cells.get(key);
  const tri=[a.clone(),b.clone(),c.clone()];
  let pairs=0;
  for(const other of bin){
    if(other.ids.some(v=>ids.includes(v)))continue;
    assert(!intersects(tri,other.tri)&&!intersects(other.tri,tri),'Non-neighbour intersection');
    pairs++;
  }
  bin.push({ids,tri});
  return pairs;
}

function inspect(g,grid,field){
  const {position:p,normal:n,uv}=g.attributes,idx=g.index.array;
  assert(p.count>0&&p.count<=120000&&p.count===n.count&&p.count===uv.count);
  assert(idx.length>0&&idx.length%3===0&&idx.length<=360000);
  assert(Number.isFinite(g.boundingSphere.radius)&&g.boundingSphere.radius>0);
  assert(p.array.every(Number.isFinite)&&uv.array.every(v=>v>=0&&v<=1));
  const weld=new Map(),ids=new Uint32Array(p.count),edges=new Map(),cells=new Map();
  const parent=new Uint32Array(p.count);
  function root(i){
    while(i!==parent[i]){
      parent[i]=parent[parent[i]];
      i=parent[i];
    }
    return i;
  }
  for(let i=0;i<p.count;i++){
    assert(Math.abs(normal.fromBufferAttribute(n,i).length()-1)<1e-5);
    const key=Math.round(p.getX(i)*1e5)+','+Math.round(p.getY(i)*1e5)+','+Math.round(p.getZ(i)*1e5);
    if(!weld.has(key))weld.set(key,i);
    const v=weld.get(key);
    ids[i]=parent[i]=v;
    if(i!==v){
      assert(a.fromBufferAttribute(p,i).equals(b.fromBufferAttribute(p,v)),'Seam position mismatch');
      assert(normal.equals(c.fromBufferAttribute(n,v)),'Seam normal mismatch');
    }
  }
  assert(weld.size<p.count,'Missing chart splits');
  function addEdge(i,j){
    assert(i!==j);
    const key=i<j?i*p.count+j:j*p.count+i;
    // First orientation is 1 or 3. Opposite traversal closes the pair.
    const entry=edges.get(key);
    if(entry===undefined)edges.set(key,i<j?1:3);
    else{
      assert.equal(entry,i<j?3:1,'Repeated directed or non-manifold edge');
      edges.set(key,0);
    }
  }
  let volume=0,alignment=0,minAlignment=1,pairs=0;
  for(let i=0;i<idx.length;i+=3){
    const x=idx[i],y=idx[i+1],z=idx[i+2];
    assert(x<p.count&&y<p.count&&z<p.count);
    const u=ids[x],v=ids[y],w=ids[z];
    addEdge(u,v);addEdge(v,w);addEdge(w,u);
    parent[root(u)]=root(v);
    parent[root(w)]=root(v);
    const area=(uv.getX(y)-uv.getX(x))*(uv.getY(z)-uv.getY(x))-
      (uv.getY(y)-uv.getY(x))*(uv.getX(z)-uv.getX(x));
    assert(area>1e-10,'Collapsed or inverted texture chart');
    a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);c.fromBufferAttribute(p,z);
    if(field)pairs+=checkCell(cells,field,grid,[u,v,w]);
    face.crossVectors(b.sub(a),c.sub(a));
    assert(face.length()>1e-10,'Degenerate face');
    volume+=a.dot(face)/6;
    if(field){
      normal.fromBufferAttribute(n,x).add(b.fromBufferAttribute(n,y)).add(c.fromBufferAttribute(n,z));
      const dot=face.normalize().dot(normal.normalize());
      minAlignment=Math.min(minAlignment,dot);
      alignment+=dot;
    }
  }
  for(const status of edges.values())assert.equal(status,0,'Open edge');
  assert(volume>0,'Inverted volume');
  const components=new Set(Array.from(weld.values(),root)).size;
  const genus=components-(weld.size-edges.size+idx.length/3)/2;
  assert(Number.isInteger(genus)&&genus>=0);
  if(field){
    assert.equal(components,1,'Disconnected preset');
    assert(pairs>0,'No non-neighbour pairs tested');
    assert(minAlignment>0&&alignment*3/idx.length>.97,'Preset normal and winding mismatch');
  }
  return {vertices:p.count,triangles:idx.length/3,uvSplits:p.count-weld.size,genus,components,
    pairs,meanAlignment:+(alignment*3/idx.length).toFixed(4)};
}

// Sample real finish maps at standard mesh UVs. A chart seam is allowed
// to change texture phase, but it must keep its position and normal.
function sampleFinishes(g){
  const {position,uv}=g.attributes,point=new Vector2(),results={};
  for(const [type,d] of Object.entries(FINISHES)){
    const params=Object.fromEntries(Object.entries(d.params).map(([k,v])=>[k,v.default]));
    if('orientation' in params)params.orientation=.4;
    const maps=createFinishMaps({type,params});
    try{
      if(type==='polished'){
        assert.equal(maps.bytes,0);
        continue;
      }
      const normal=maps.normal,rough=maps.roughness;
      normal.updateMatrix();rough.updateMatrix();
      assert(normal.matrix.equals(rough.matrix));
      const {data,width,height}=normal.image;
      assert.equal(width,256);assert.equal(height,256);
      const texels=new Set(),roughness=new Set(),phase=new Map();
      let changes=0;
      for(let i=0;i<uv.count;i++){
        normal.transformUv(point.fromBufferAttribute(uv,i));
        assert(point.x>=0&&point.x<=1&&point.y>=0&&point.y<=1);
        const x=Math.min(width-1,Math.floor(point.x*width)),y=Math.min(height-1,Math.floor(point.y*height));
        const offset=(x+y*width)*4;
        texels.add(offset);roughness.add(rough.image.data[offset+1]);
        assert(data[offset+2]>127&&data[offset+3]===255);
        const key=position.getX(i)+','+position.getY(i)+','+position.getZ(i);
        if(phase.has(key)&&phase.get(key)!==offset)changes++;
        else phase.set(key,offset);
      }
      assert(texels.size>256&&roughness.size>1&&changes>0,'Missing UV texture variation');
      results[type]={sampledTexels:texels.size,roughnessLevels:roughness.size,splitTexelChanges:changes};
    }finally{maps.dispose();}
  }
  return results;
}

const results=[];
for(const [id,d] of Object.entries(implicitFamilies)){
  const defaults=Object.fromEntries(Object.entries(d.params).map(([key,value])=>[key,value.default]));
  const {preview,standard,export:high}=d.quality;
  const result={id,cases:0,disposed:0,maxVertices:0,maxTriangles:0,maxComponents:0,presets:[]};
  function build(params,r){
    const g=generator[id](params,r);
    g.addEventListener('dispose',()=>result.disposed++);
    result.cases++;
    return g;
  }
  function test(params,r,preset=false){
    const g=build(params,r);
    const field=preset?generator[id+'Field'](params):null;
    const info=inspect(g,r.grid,field);
    if(preset&&r===standard&&!result.finishSampling)result.finishSampling=sampleFinishes(g);
    result.maxVertices=Math.max(result.maxVertices,info.vertices);
    result.maxTriangles=Math.max(result.maxTriangles,info.triangles);
    result.maxComponents=Math.max(result.maxComponents,info.components);
    if(preset){
      const same=build({...params},{...r});
      for(const key of ['position','normal','uv'])assert.deepEqual(g.attributes[key].array,same.attributes[key].array);
      assert.deepEqual(g.index.array,same.index.array);
      same.dispose();
    }
    g.dispose();
    return info;
  }
  for(const preset of d.presets){
    const scans=[];
    for(const [quality,r] of Object.entries(d.quality)){
      scans.push({quality,...test({...defaults,...preset.params},r,true)});
    }
    assert(scans.every(info=>info.genus===scans[0].genus),'Preset topology changed between quality steps');
    result.presets.push({name:preset.name,scans});
  }
  for(const bound of ['min','max']){
    const limit={};
    for(const [key,desc] of Object.entries(d.params)){
      limit[key]=desc[bound];
      test({...defaults,[key]:desc[bound]},standard);
    }
    test(limit,preview);test(limit,high);
  }
  // Every legal grid size, independent deterministic parameter streams.
  for(let grid=preview.grid;grid<=high.grid;grid++){
    const p={};
    for(const [i,[key,v]] of Object.entries(Object.entries(d.params))){
      const t=(1+lattice(i,grid,1,42))/2;
      p[key]=+(v.min+Math.round(t*(v.max-v.min)/v.step)*v.step).toFixed(4);
    }
    test(p,{grid});
  }
  for(const grid of [preview.grid-1,high.grid+1,Infinity,NaN,standard.grid+.5]){
    assert.throws(()=>generator[id](defaults,{grid}),/grid resolution/);
  }
  if(id==='liquid'){
    for(const count of [1,7,2.1,Infinity,NaN]){
      assert.throws(()=>generator[id]({...defaults,count},preview),/source count/);
    }
    for(const seed of [0,1,42,4294967295]){
      test({...defaults,seed,jitter:.25,threshold:1.3,blend:.15},high);
    }
    for(const jitter of [0,.2]){
      const x=build({...defaults,seed:123,jitter},preview),y=build({...defaults,seed:124,jitter},preview);
      const compare=jitter?assert.notDeepEqual:assert.deepEqual;
      compare(x.attributes.position.array,y.attributes.position.array);
      x.dispose();y.dispose();
    }
    const x=build({...defaults,count:2},preview),y=build({...defaults,count:2,radius6:.4},preview);
    assert.deepEqual(x.attributes.position.array,y.attributes.position.array);
    x.dispose();y.dispose();
    const coincident={...defaults,threshold:1.3,blend:.9,jitter:0};
    for(let i=1;i<=6;i++)Object.assign(coincident,{['x'+i]:0,['y'+i]:0,['z'+i]:0,['radius'+i]:.4});
    test(coincident,high);
  }else{
    for(const isovalue of [-.4,0,.4])for(const thickness of [.46,.83])for(const r of [preview,high]){
      test({...defaults,isovalue,thickness,domain:3.2,frequency:.52,envelope:10,x:.65,y:1.25},r);
    }
  }
  assert.equal(result.disposed,result.cases);
  results.push(result);
}
console.log(JSON.stringify(results,null,2));
