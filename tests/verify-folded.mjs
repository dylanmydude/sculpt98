import assert from 'node:assert/strict';
import {Box3,Ray,Vector3} from 'three';
import {foldedFamilies} from '../src/geometry/folded-descriptors.js';
import {inflated} from '../src/geometry/generators/inflated.js';
import {shell} from '../src/geometry/generators/shell.js';
import {origami,origamiIds} from '../src/geometry/generators/origami.js';
import {applyModifiers} from '../src/geometry/modifiers.js';

const build=(type,p,r)=>type==='origami'?origami(p,r):[{id:type,geometry:{inflated,shell}[type](p,r)}];
const values=(fields,key='default')=>Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v[key]??v.default]));
const dispose=parts=>parts.forEach(({geometry})=>geometry.dispose());
const xyz=(a,i)=>new Vector3().fromBufferAttribute(a,i);

// Sweep sorted AABBs rather than using a fixed spatial hash near the tight spiral core.
// Report non-neighbour edge piercings only. Coplanar contact and printability are outside this test.
function inspectIntersections(parts,name){
  const faces=[],ray=new Ray(),hit=new Vector3();
  for(const {geometry:g} of parts){
    const ids=g.index.array;
    for(let i=0;i<ids.length;i+=3){
      const tri=[0,1,2].map(k=>xyz(g.attributes.position,ids[i+k]));
      faces.push({tri,box:new Box3().setFromPoints(tri)});
    }
  }
  function pierce(a,b){
    for(let k=0;k<3;k++){
      ray.origin.copy(a[k]);
      const length=ray.direction.subVectors(a[(k+1)%3],a[k]).length();
      ray.direction.divideScalar(length);
      if(ray.intersectTriangle(...b,false,hit)){
        const d=hit.distanceTo(ray.origin);
        if(d>1e-7&&d<length-1e-7)return true;
      }
    }
    return false;
  }
  faces.sort((a,b)=>a.box.min.x-b.box.min.x);
  for(let i=0;i<faces.length;i++){
    const {box,tri:a}=faces[i];
    for(let j=i+1;j<faces.length&&faces[j].box.min.x<=box.max.x;j++){
      const {box:other,tri:b}=faces[j];
      if(!box.intersectsBox(other)||a.some(v=>b.some(w=>v.equals(w))))continue;
      assert(!pierce(a,b)&&!pierce(b,a),name+' intersection');
    }
  }
}

// Weld only exactly coincident positions. Open origami creases must join across part boundaries.
function inspect(type,p,r,parts,modified=false){
  const weld=new Map(),edges=new Map(),paper=type==='origami';
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  let volume=0,vertices=0,triangles=0;
  for(const {geometry:g} of parts){
    const {position:pos,normal:n,uv}=g.attributes,idx=g.index.array;
    vertices+=pos.count;
    triangles+=idx.length/3;
    assert.equal(pos.count,n.count);
    assert.equal(pos.count,uv.count);
    assert(pos.array.every(Number.isFinite));
    assert(uv.array.every(x=>x>=-1e-6&&x<=1+1e-6));
    const ids=[];
    for(let i=0;i<pos.count;i++){
      const key=pos.getX(i)+','+pos.getY(i)+','+pos.getZ(i);
      if(!weld.has(key))weld.set(key,weld.size);
      ids.push(weld.get(key));
      assert(Math.abs(a.fromBufferAttribute(n,i).length()-1)<1e-5,type+' unit normal');
      if(paper&&!modified)assert(a.equals(b.fromBufferAttribute(n,0))&&a.z>0,'planar front normal');
    }
    for(let i=0;i<idx.length;i+=3){
      const x=idx[i],y=idx[i+1],z=idx[i+2];
      assert(x<pos.count&&y<pos.count&&z<pos.count);
      a.fromBufferAttribute(pos,x);
      b.fromBufferAttribute(pos,y).sub(a);
      c.fromBufferAttribute(pos,z).sub(a);
      b.cross(c);
      volume+=a.dot(b)/6;
      if(!modified){
        for(const vertex of [x,y,z])assert(b.dot(c.fromBufferAttribute(n,vertex))>0,type+' outward shading normal');
      }
      assert(b.lengthSq()>1e-22,type+' nondegenerate triangle');
      const area=(uv.getX(y)-uv.getX(x))*(uv.getY(z)-uv.getY(x))-(uv.getX(z)-uv.getX(x))*(uv.getY(y)-uv.getY(x));
      assert(area>1e-10,type+' positive UV orientation');
      for(let k=0;k<3;k++){
        const u=ids[idx[i+k]],v=ids[idx[i+(k+1)%3]],key=Math.min(u,v)*120001+Math.max(u,v);
        const dir=u<v?1:-1;
        if(edges.has(key)){
          assert.equal(edges.get(key),-dir,type+' paired opposite edge');
          edges.set(key,0);
        }else edges.set(key,dir);
      }
    }
    if(!paper){
      const size=type==='shell'?r.section:r.segments;
      const stop=type==='shell'?g.userData.capStart:pos.count-2*size;
      for(let i=0;i<stop;i+=size+1){
        assert.equal(ids[i],ids[i+size]);
        assert(xyz(n,i).equals(xyz(n,i+size)),type+' smooth wrap');
      }
      if(type==='shell'){
        const stride=r.section+1;
        assert(uv.getX(stride*r.segments)-uv.getX(stride*(r.segments-1))>uv.getX(stride),'Denser UV sampling at the mouth');
        assert.equal(g.userData.capSize,2*(size+1));
        for(let j=0;j<=size;j++){
          assert.equal(ids[j],ids[stop+j]);
          assert(xyz(n,j).dot(xyz(n,stop+j))<.9999,'hard rim');
        }
      }else for(let j=stop+2;j<pos.count;j++)assert(xyz(n,j).equals(xyz(n,j-2)),'smooth pole');
    }
  }
  assert(vertices<=120000&&triangles<=120000);
  const boundary=[...edges.values()].filter(Boolean).length;
  const chi=weld.size-edges.size+triangles;
  if(paper){
    const strip=p.template==='concertina',loop=p.template==='lotus';
    assert.equal(boundary,((strip?2:1)*parts.length+(loop?0:2))*r.subdivision);
    assert.equal(chi,1);
    assert.deepEqual(parts.map(part=>part.id),origamiIds(p));
    assert.equal(new Set(origamiIds(p)).size,parts.length);
    if(!modified)for(let i=loop?0:1;i<parts.length;i++){
      const n=k=>xyz(parts[k].geometry.attributes.normal,0);
      assert(n(i).dot(n((i+parts.length-1)%parts.length))<.99999,'distinct crease normals');
    }
  }else{
    assert.equal(boundary,0);
    assert.equal(chi,type==='shell'?0:2);
    assert(volume>0,'outward orientation');
  }
}

for(const [type,d] of Object.entries(foldedFamilies)){
  const base=values(d.params);
  assert.deepEqual(d.quality.standard,values(d.resolution));
  for(const {name,params} of d.presets){
    const p={...base,...params};
    for(const [level,r] of Object.entries(d.quality)){
      const parts=build(type,p,r),repeat=build(type,p,r);
      inspect(type,p,r,parts);
      for(const [i,{geometry:g}] of parts.entries()){
        const copy=repeat[i].geometry;
        assert.deepEqual(g.index.array,copy.index.array);
        for(const field of ['position','normal','uv'])assert.deepEqual(g.attributes[field].array,copy.attributes[field].array);
      }
      dispose(repeat);
      if(level==='standard'){
        inspectIntersections(parts,name);
        applyModifiers(parts,[{type:'twist',enabled:true,params:{axis:'y',angle:.42}}]);
        inspect(type,p,r,parts,true);
      }
      dispose(parts);
    }
  }
  const exercise=(p,r)=>{
    const parts=build(type,p,r);
    inspect(type,p,r,parts);
    dispose(parts);
  };
  for(const [key,field] of Object.entries(d.params)){
    for(const value of field.enum??[field.min,field.max])exercise({...base,[key]:value},d.quality.preview);
  }
  // Thin waist and sharp ridges expose biased normals on coarse grids.
  if(type==='inflated')exercise({...values(d.params,'max'),width:1.4,inflation:.3,rounding:0,seamWidth:.08,tension:0},d.quality.preview);
  if(type==='shell')exercise({...values(d.params,'max'),turns:.85},d.quality.preview);
  for(const limit of ['min','max'])exercise(values(d.params,limit),d.quality.export);
  exercise(base,Object.fromEntries(Object.entries(d.quality.preview).map(([k,v])=>[k,v+1])));
  console.log(type,d.presets.length,'presets passed bounds, quality, winding, UVs, seams, crease checks, twist and repeatability. No standard preset piercings.');
}

// Optional CPU measurements include bounds calculation and isolate a single modifier.
if(process.argv.includes('--measure')){
  const timing=samples=>{
    samples.sort((a,b)=>a-b);
    return [samples[0],samples[7],samples[14]].map(n=>n.toFixed(2)).join('/');
  };
  for(const [type,d] of Object.entries(foldedFamilies)){
    for(const [level,r] of Object.entries(d.quality)){
      const gen=[],twist=[];
      let vertices=0,triangles=0,bytes=0;
      for(let i=0;i<21;i++){
        const p={...values(d.params),...d.presets[i%3].params};
        const start=performance.now(),parts=build(type,p,r);
        for(const {geometry:g} of parts)g.computeBoundingSphere();
        const split=performance.now();
        applyModifiers(parts,[{type:'twist',enabled:true,params:{axis:'y',angle:.42}}]);
        const end=performance.now();
        if(i>=6){
          gen.push(split-start);
          twist.push(end-split);
        }
        if(!i)for(const {geometry:g} of parts){
          vertices+=g.attributes.position.count;
          triangles+=g.index.count/3;
          bytes+=g.index.array.byteLength;
          for(const attr of Object.values(g.attributes))bytes+=attr.array.byteLength;
        }
        dispose(parts);
      }
      console.log(type,level,vertices,triangles,bytes,'build ms',timing(gen),'twist ms',timing(twist));
    }
  }
}
