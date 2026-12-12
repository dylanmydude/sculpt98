// Spatial broad phase and segment/triangle checks for non-neighbouring folds.
import assert from 'node:assert/strict';
import {buildRibbon} from '../src/geometry.js';
import {SHAPE_PRESETS} from '../src/settings.js';
import {Vector3,Ray} from 'three';
const ray=new Ray(),hit=new Vector3(),dir=new Vector3();
const failures=[];
function intersects(a,b){
 for(let k=0;k<3;k++){
  const origin=a[k],end=a[(k+1)%3],length=dir.subVectors(end,origin).length();ray.set(origin,dir.divideScalar(length));
  if(ray.intersectTriangle(...b,false,hit)&&hit.distanceTo(origin)>1e-6&&hit.distanceTo(origin)<length-1e-6)return true;
 }
 return false;
}
for(const variation of ['aperture','petal','orbit'])for(const [preset,shape] of Object.entries(SHAPE_PRESETS)){
 const widths={aperture:.78,petal:1,orbit:.68},twists={aperture:.8,petal:1.15,orbit:.55};
 const g=buildRibbon({variation,width:widths[variation],twist:twists[variation],...shape,segments:384}),p=g.attributes.position,idx=g.index.array,tris=[],bins=new Map(),checked=new Set(),collisions=[];
 for(let i=0;i<idx.length;i+=3){
  const tri=[0,1,2].map(k=>new Vector3().fromBufferAttribute(p,idx[i+k]));tris.push(tri);
  const min=[0,1,2].map(k=>Math.floor(Math.min(...tri.map(v=>v.getComponent(k)))/.2)),max=[0,1,2].map(k=>Math.floor(Math.max(...tri.map(v=>v.getComponent(k)))/.2));
  for(let x=min[0];x<=max[0];x++)for(let y=min[1];y<=max[1];y++)for(let z=min[2];z<=max[2];z++){
   const key=`${x},${y},${z}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(i/3);
  }
 }
 for(const bin of bins.values())for(let a=0;a<bin.length;a++)for(let b=a+1;b<bin.length;b++){
  const i=bin[a],j=bin[b],rowi=Math.floor(i/80),rowj=Math.floor(j/80),delta=Math.abs(rowi-rowj);
  if(Math.min(delta,384-delta)<3)continue;
  const key=i*tris.length+j;if(checked.has(key))continue;checked.add(key);
  if(intersects(tris[i],tris[j])||intersects(tris[j],tris[i]))collisions.push([rowi,rowj]);
 }
 if(collisions.length)console.log('Collision rows',variation,JSON.stringify(collisions.slice(0,20)));
 if(collisions.length)failures.push(`${variation} / ${preset}: ${collisions.length} intersections`);
 g.dispose();
 console.log(variation,preset,collisions.length,'nonlocal triangle intersections');
}
assert.deepEqual(failures,[],'presets must have no intersecting nonlocal folds');
