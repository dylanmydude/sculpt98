// Preset-only triangle intersection evidence, excluding vertex neighbours; not a printability proof.
import assert from 'node:assert/strict';
import {Vector3,Ray} from 'three';
import {originalFamilies as GEOMETRIES} from '../src/geometry/descriptors.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {generateGeometry} from '../src/geometry/generate.js';
const ray=new Ray(),direction=new Vector3(),hit=new Vector3(),cell=.3;
function intersects(a,b){for(let k=0;k<3;k++){const length=direction.subVectors(a[(k+1)%3],a[k]).length();ray.set(a[k],direction.divideScalar(length));if(ray.intersectTriangle(...b,false,hit)&&hit.distanceTo(a[k])>1e-5&&hit.distanceTo(a[k])<length-1e-5)return true;}return false;}
for(const [type,descriptor] of Object.entries(GEOMETRIES))for(let preset=0;preset<descriptor.presets.length;preset++){
 const d=selectGeometry(createDefaultConfiguration(),type,preset),parts=generateGeometry(d.sculpture.generator),triangles=[],bins=new Map(),seen=new Set();let collisions=0;
 for(const {geometry:g} of parts){const p=g.attributes.position,idx=g.index;for(let i=0;i<(idx?.count??p.count);i+=3){const tri=[0,1,2].map(k=>new Vector3().fromBufferAttribute(p,idx?idx.getX(i+k):i+k)),id=triangles.length;triangles.push(tri);const lo=[0,1,2].map(k=>Math.floor(Math.min(...tri.map(v=>v.getComponent(k)))/cell)),hi=[0,1,2].map(k=>Math.floor(Math.max(...tri.map(v=>v.getComponent(k)))/cell));for(let x=lo[0];x<=hi[0];x++)for(let y=lo[1];y<=hi[1];y++)for(let z=lo[2];z<=hi[2];z++){const key=`${x},${y},${z}`;if(!bins.has(key))bins.set(key,[]);bins.get(key).push(id);}}}
 for(const bin of bins.values())for(let i=0;i<bin.length;i++)for(let j=i+1;j<bin.length;j++){const id=bin[i]*triangles.length+bin[j];if(seen.has(id))continue;seen.add(id);const a=triangles[bin[i]],b=triangles[bin[j]];if(a.some(v=>b.some(w=>v.distanceToSquared(w)<1e-9)))continue;if(intersects(a,b)||intersects(b,a))collisions++;}
 for(const p of parts)p.geometry.dispose();console.log(type,descriptor.presets[preset].name,collisions,'non-neighbour intersections');assert.equal(collisions,0,type+'/'+preset);
}
