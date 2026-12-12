import {Box3,Vector3} from 'three';
import {noise} from './noise.js';
import {normalGroups,normals,positionKey} from './mesh.js';
export function applyModifiers(parts,stack){
 const bounds=new Box3();for(const {geometry:g} of parts){g.computeBoundingBox();bounds.union(g.boundingBox);}const size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3());
 const identities=m=>m.type==='twist'||m.type==='bend'?m.params.angle===0:m.type==='taper'?m.params.start===1&&m.params.end===1:m.type==='inflate'?m.params.distance===0:m.type==='stretch'?['x','y','z'].every(k=>m.params[k]===1):m.params.amplitude===0;
 for(const {geometry:g} of parts){
  const pos=g.attributes.position,groups=normalGroups(g,g.userData.hard),v=new Vector3();
  for(const m of stack){if(!m.enabled||identities(m))continue;const p=m.params,axis=p.axis??'y',a=['x','y','z'].indexOf(axis),b=(a+1)%3,c=(a+2)%3,extent=size.getComponent(a),origin=center.getComponent(a);if(extent<1e-7)throw new Error(`Modifier ${m.id}: base extent is too small`);
   let offsets;
   if(m.type==='inflate'){if(g.userData.nonorientable)throw new Error('Inflate requires an orientable surface; Möbius is non-orientable.');offsets=new Map();const normal=g.attributes.normal;for(let i=0;i<pos.count;i++){const key=positionKey(pos,i);if(!offsets.has(key))offsets.set(key,new Vector3());offsets.get(key).add(v.fromBufferAttribute(normal,i));}for(const v of offsets.values())v.normalize();}
   for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i);const h=v.getComponent(a)-origin,t=Math.max(0,Math.min(1,(h/extent)+.5)),u=v.getComponent(b)-center.getComponent(b),w=v.getComponent(c)-center.getComponent(c);
    if(m.type==='twist'){const angle=p.angle*h/extent,co=Math.cos(angle),si=Math.sin(angle);v.setComponent(b,center.getComponent(b)+u*co-w*si);v.setComponent(c,center.getComponent(c)+u*si+w*co);}
    if(m.type==='bend'){const k=p.angle/extent,theta=k*h;v.setComponent(a,origin+Math.sin(theta)/k+u*Math.sin(theta));v.setComponent(b,center.getComponent(b)+(Math.cos(theta)-1)/k+u*Math.cos(theta));}
    if(m.type==='taper'){const f=p.start+(p.end-p.start)*t;v.setComponent(b,center.getComponent(b)+u*f);v.setComponent(c,center.getComponent(c)+w*f);}
    if(m.type==='stretch'){for(const key of ['x','y','z'])v[key]=center[key]+(v[key]-center[key])*p[key];}
    if(m.type==='inflate')v.addScaledVector(offsets.get(positionKey(pos,i)),p.distance);
    if(m.type==='distortion'){const x=v.x*p.frequency,y=v.y*p.frequency,z=v.z*p.frequency;v.x+=p.amplitude*p.x*noise(x,y,z,p.seed);v.y+=p.amplitude*p.y*noise(x,y,z,p.seed^0x9e3779b9);v.z+=p.amplitude*p.z*noise(x,y,z,p.seed^0x85ebca6b);}
    pos.setXYZ(i,v.x,v.y,v.z);
   }
   normals(g,groups);
  }
  pos.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
 }
 return parts;
}
