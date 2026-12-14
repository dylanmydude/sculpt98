import {Vector3} from 'three';
import {generateGeometry,geometryCapabilities} from '../geometry/generate.js';
import {morphConflict} from './clip.js';

function requireMatch(ok,detail){
  if(!ok)throw new Error('Incompatible vertex morph — '+detail);
}
const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);

// In these generator versions each (part, row, column) has a fixed meaning.
// Check every seam including the split sphere poles, independently of array size.
function verifySeams(g,descriptor){
  const {segments,rings,section}=descriptor.resolution,rows=descriptor.type==='sphere'?rings:segments;
  const columns=descriptor.type==='sphere'?segments:section,stride=columns+1;
  const {position:p,normal:n}=g.attributes;
  requireMatch(p.count===(rows+1)*stride,'grid layout');
  const x=new Vector3(),y=new Vector3();
  function pair(i,j){
    for(const attr of [p,n])requireMatch(x.fromBufferAttribute(attr,i).distanceToSquared(y.fromBufferAttribute(attr,j))<1e-9,'UV seam correspondence');
  }
  for(let i=0;i<=rows;i++)pair(i*stride,i*stride+columns);
  for(let j=0;j<=columns;j++){
    if(descriptor.type==='sphere'){pair(0,j);pair(rows*stride,rows*stride+j);}
    else pair(j,rows*stride+j);
  }
}

// The projected signed area of a linearly blended triangle is quadratic.
// Test both ends and its interior minimum, so a collapse between samples is caught.
export function verifyPair(a,b,descriptor){
  requireMatch(a.id===b.id,'part identity');
  const g=a.geometry,h=b.geometry;
  requireMatch(g.index&&h.index&&equal(g.index.array,h.index.array),'triangle indices');
  requireMatch(equal(g.attributes.uv.array,h.attributes.uv.array),'UV order');
  const x=new Vector3(),y=new Vector3(),u=new Vector3(),v=new Vector3(),ref=new Vector3(),refPoint=new Vector3();
  for(const geom of [g,h]){
    verifySeams(geom,descriptor);
    const {position,normal}=geom.attributes;
    requireMatch(position.count===normal.count&&position.array.every(Number.isFinite),'position data');
  }
  const A=g.attributes,B=h.attributes;
  for(let i=0;i<A.normal.count;i++){
    x.fromBufferAttribute(A.normal,i);y.fromBufferAttribute(B.normal,i);
    requireMatch(Math.abs(x.lengthSq()-1)<1e-4&&Math.abs(y.lengthSq()-1)<1e-4&&x.dot(y)>-0.99999,'invalid or opposing normals');
  }
  for(let i=0;i<g.index.count;i+=3){
    const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2);
    x.fromBufferAttribute(A.position,a);y.fromBufferAttribute(B.position,a);
    u.fromBufferAttribute(A.position,b).sub(x);v.fromBufferAttribute(A.position,c).sub(x);
    ref.crossVectors(u,v);
    const start=ref.lengthSq();
    requireMatch(start>1e-22,'degenerate base triangle');
    x.fromBufferAttribute(B.position,b).sub(y);y.negate().add(refPoint.fromBufferAttribute(B.position,c));
    const end=ref.dot(refPoint.crossVectors(x,y))/start;
    const mid=ref.dot(u.lerp(x,.5).cross(v.lerp(y,.5)))/start;
    const q=2*(end+1-2*mid),l=end-1-q,t=-l/(2*q);
    requireMatch(end>1e-8&&(!(q>0&&t>0&&t<1)||1+t*(l+t*q)>1e-8),'degenerate or inverted intermediate triangle');
  }
}

export function buildParts({generator,modifiers,morph}){
  if(!morph)return generateGeometry(generator,modifiers);
  const reason=morphConflict(generator,morph.generator,modifiers);
  if(reason)throw new Error(reason);
  const capability=geometryCapabilities(generator);
  requireMatch(capability.topologySignature===geometryCapabilities(morph.generator).topologySignature,'topology signature');
  const base=generateGeometry(generator);
  let end;
  try{
    end=generateGeometry(morph.generator);
    requireMatch(base.length===end.length&&base.length===capability.parts.length,'part count');
    for(const [i,part] of base.entries()){
      requireMatch(part.id===capability.parts[i],'ordered part IDs');
      verifyPair(part,end[i],generator);
      const g=part.geometry;
      for(const key of ['position','normal'])g.morphAttributes[key]=[end[i].geometry.attributes[key]];
      g.computeBoundingBox();g.computeBoundingSphere();
    }
    return base;
  }catch(error){base.forEach(p=>p.geometry.dispose());throw error;}
  finally{end?.forEach(p=>p.geometry.dispose());}
}
