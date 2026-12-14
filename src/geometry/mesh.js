import {BufferGeometry,Float32BufferAttribute,Vector3} from 'three';
export function mesh(positions,indices,uvs){const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(positions,3));g.setAttribute('uv',new Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();return g;}
export function grid(uCount,vCount,fn){const p=[],uv=[],idx=[];for(let u=0;u<=uCount;u++)for(let v=0;v<=vCount;v++){p.push(...fn(u/uCount,v/vCount));uv.push(u/uCount,v/vCount);}for(let u=0;u<uCount;u++)for(let v=0;v<vCount;v++){const a=u*(vCount+1)+v,b=a+vCount+1;idx.push(a,b,a+1,b,b+1,a+1);}return mesh(p,idx,uv);}
export const positionKey=(a,i)=>`${Math.round(a.getX(i)*1e5)},${Math.round(a.getY(i)*1e5)},${Math.round(a.getZ(i)*1e5)}`;
// Groups weld shading at UV seams while retaining intentional crease/side splits.
export function normalGroups(g,hard=false){
 const p=g.attributes.position,n=g.attributes.normal,ids=new Map(),groups=new Uint32Array(p.count);
 for(let i=0;i<p.count;i++){
  const key=positionKey(p,i)+(g.userData.capStart!==undefined?(i<g.userData.capStart?'/side':'/cap'+Math.floor((i-g.userData.capStart)/g.userData.capSize)):hard?`/${Math.round(n.getX(i)*100)},${Math.round(n.getY(i)*100)},${Math.round(n.getZ(i)*100)}`:'');
  if(!ids.has(key))ids.set(key,ids.size);
  groups[i]=ids.get(key);
 }
 return groups;
}
// Accumulate in the original face order and double precision without allocating
// an array per triangle or a vector per vertex on every animated sample.
export function normals(g,groups){
 const p=g.attributes.position,idx=g.index?.array,acc=new Float64Array(p.count*3);
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),n=g.attributes.normal;
 function add(id){const i=3*groups[id];acc[i]+=b.x;acc[i+1]+=b.y;acc[i+2]+=b.z;}
 for(let i=0;i<(idx?.length??p.count);i+=3){
  const x=idx?idx[i]:i,y=idx?idx[i+1]:i+1,z=idx?idx[i+2]:i+2;
  a.fromBufferAttribute(p,x);b.fromBufferAttribute(p,y);c.fromBufferAttribute(p,z);
  b.sub(a);c.sub(a);b.cross(c);add(x);add(y);add(z);
 }
 for(let i=0;i<p.count;i++){
  a.fromArray(acc,groups[i]*3).normalize();
  n.setXYZ(i,a.x,a.y,a.z);
 }
 n.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
}
// Subdivide planar triangle interiors as well as side walls; interpolate existing UVs/normals.
export function subdivide(source,levels){let g=source.index?source.toNonIndexed():source.clone();source.dispose();for(let l=0;l<levels;l++){const p=[],uv=[],ns=[],pos=g.attributes.position,n=g.attributes.normal,t=g.attributes.uv;for(let i=0;i<pos.count;i+=3){const vs=[0,1,2].map(k=>[pos.getX(i+k),pos.getY(i+k),pos.getZ(i+k),n.getX(i+k),n.getY(i+k),n.getZ(i+k),t.getX(i+k),t.getY(i+k)]),mid=(a,b)=>a.map((x,k)=>(x+b[k])/2);vs.push(mid(vs[0],vs[1]),mid(vs[1],vs[2]),mid(vs[2],vs[0]));for(const j of [0,3,5,3,1,4,5,4,2,3,4,5]){p.push(...vs[j].slice(0,3));ns.push(...vs[j].slice(3,6));uv.push(...vs[j].slice(6));}}g.dispose();g=mesh(p,null,uv);g.setAttribute('normal',new Float32BufferAttribute(ns,3));}g.normalizeNormals();return g;}
