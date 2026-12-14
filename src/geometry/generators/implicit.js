import { BufferAttribute, BufferGeometry } from 'three';
import { lattice } from '../noise.js';
import { implicitFamilies } from '../implicit-descriptors.js';

// Negative samples are inside. The sampling box is local to the object,
// independent of how much it will be stretched in world space.
export function liquidField(p){
  const {min,max}=implicitFamilies.liquid.params.count;
  if(!Number.isInteger(p.count)||p.count<min||p.count>max)throw new RangeError('Invalid liquid source count');
  const sources=[],lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
  for(let i=1;i<=p.count;i++){
    const radius=p['radius'+i]*(1.5-.5*p.threshold);
    const xyz=['x','y','z'].map((key,a)=>{
      const c=p[key+i]+lattice(i,a,0,p.seed)*p.jitter;
      lo[a]=Math.min(lo[a],c-radius);
      hi[a]=Math.max(hi[a],c+radius);
      return c;
    });
    sources.push([...xyz,radius]);
  }
  const center=lo.map((v,i)=>(hi[i]+v)/2);
  // Smooth union of up to six coincident sources expands their envelope
  // by less than .65 blend widths, including repeated joins.
  const scale=lo.map((v,i)=>(hi[i]-v)/2+.65*p.blend+.02);
  function sample(x,y,z){
    x=x*scale[0]+center[0];
    y=y*scale[1]+center[1];
    z=z*scale[2]+center[2];
    let d=Infinity;
    for(let i=0;i<sources.length;i++){
      const s=sources[i],dx=x-s[0],dy=y-s[1],dz=z-s[2];
      const r=Math.sqrt(dx*dx+dy*dy+dz*dz)-s[3];
      const h=Math.max(0,p.blend-Math.abs(r-d));
      d=Math.min(r,d)-h*h/(4*p.blend);
    }
    return d;
  }
  return {sample,center,scale};
}

export function gyroidField(p){
  const k=Math.PI*p.frequency*p.domain,e=p.envelope;
  const scale=[p.x,p.y,p.z].map(a=>a*p.domain/2);
  // A smooth absolute value rounds the medial fold at the cut rim.
  // Applying the same function to the threshold preserves band width.
  const blend=.7/k,halfBand=Math.sqrt(p.thickness*p.thickness+.09);
  function sample(x,y,z,gradient){
    const xx=Math.abs(x)**e,yy=Math.abs(y)**e,zz=Math.abs(z)**e;
    const r=(xx+yy+zz)**(1/e),envelope=r-.96;
    const sx=Math.sin(k*x),sy=Math.sin(k*y),sz=Math.sin(k*z);
    const cx=Math.cos(k*x),cy=Math.cos(k*y),cz=Math.cos(k*z);
    const g=sx*cy+sy*cz+sz*cx-p.isovalue;
    // Thick band, smoothly intersected with a closed superellipsoid.
    const band=Math.sqrt(g*g+.09),sheet=(band-halfBand)/k;
    const h=Math.max(0,blend-Math.abs(sheet-envelope));
    if(gradient){
      // Exact derivative of the smooth intersection, including the rim.
      const weight=Math.max(0,Math.min(1,.5+.5*(sheet-envelope)/blend));
      const a=weight*g/band,b=r?(1-weight)*r/(xx+yy+zz):0;
      gradient[0]=a*(cx*cy-sz*sx)+b*(x?xx/x:0);
      gradient[1]=a*(cy*cz-sx*sy)+b*(y?yy/y:0);
      gradient[2]=a*(cz*cx-sy*sz)+b*(z?zz/z:0);
    }
    return Math.max(sheet,envelope)+h*h/(4*blend);
  }
  return {sample,center:[0,0,0],scale,analytic:true};
}

// Cube corner bits are XYZ. Walk each face counterclockwise as seen
// from outside. In saddle cases join around solid corners on BOTH cubes.
const faces=[[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]];
const edge=(a,b)=>3*Math.min(a,b)+Math.log2(a^b);
const edgeFaces=Array(24).fill(0);
faces.forEach((face,i)=>face.forEach((a,j)=>{edgeFaces[edge(a,face[(j+1)%4])]|=1<<i;}));
function triangulate(mask){
  const inside=c=>Boolean(mask&(1<<c));
  const next=new Map(),triangles=[];
  for(const face of faces)for(let i=0;i<4;i++){
    const a=face[i],b=face[(i+1)%4];
    if(inside(a)||!inside(b))continue;
    let j=i+1;
    while(inside(face[(j+1)%4]))j++;
    next.set(edge(a,b),edge(face[j%4],face[(j+1)%4]));
  }
  while(next.size){
    const [first]=next.keys(),loop=[];
    let v=first;
    do{
      loop.push(v);
      const w=next.get(v);
      next.delete(v);
      v=w;
    }while(v!==first);
    // Choose a fan with every diagonal strictly inside the cube.
    const n=loop.length;
    const root=loop.findIndex((a,i)=>loop.every((b,j)=>
      Math.abs(i-j)<=1||Math.abs(i-j)===n-1||!(edgeFaces[a]&edgeFaces[b])));
    for(let j=1;j<n-1;j++)triangles.push(loop[root],loop[(root+j)%n],loop[(root+j+1)%n]);
  }
  return triangles;
}
const contours=Array.from({length:256},(_,i)=>triangulate(i));

function extract({sample,center,scale,analytic},grid){
  const n=grid+1,m=n*n,step=2/grid,strides=[1,n,m];
  const samples=new Float32Array(n*m);
  let t=0;
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++)
    samples[t++]=sample(x*step-1,y*step-1,z*step-1);

  // Each lattice edge is addressed by its lower corner and axis.
  const corner=[0,1,n,n+1,m,m+1,m+n,m+n+1];
  const offset=Array.from({length:24},(_,i)=>corner[Math.floor(i/3)]*3+i%3);
  const edges=new Uint32Array(samples.length*3),indices=[],points=[];
  for(let z=0;z<grid;z++)for(let y=0;y<grid;y++)for(let x=0;x<grid;x++){
    const q=x+n*y+m*z;
    const mask=(samples[q]<0)|(samples[q+1]<0)<<1|(samples[q+n]<0)<<2|(samples[q+n+1]<0)<<3
      |(samples[q+m]<0)<<4|(samples[q+m+1]<0)<<5|(samples[q+m+n]<0)<<6|(samples[q+m+n+1]<0)<<7;
    const tris=contours[mask];
    for(let i=0;i<tris.length;i++){
      const e=tris[i],key=3*q+offset[e];
      if(!edges[key]){
        const axis=e%3,c=Math.floor(e/3),a=q+corner[c],b=a+strides[axis];
        const X=step*(x+(c&1))-1,Y=step*(y+((c>>1)&1))-1,Z=step*(z+(c>>2))-1;
        // Keep exact hits off grid corners to prevent coincident vertices.
        const r=Math.max(.002,Math.min(.998,samples[a]/(samples[a]-samples[b])));
        edges[key]=points.length/3+1;
        points.push(X+(axis===0?r*step:0),Y+(axis===1?r*step:0),Z+(axis===2?r*step:0));
      }
      indices.push(edges[key]-1);
    }
  }
  if(!indices.length||indices.length>360000)throw new RangeError('Implicit mesh outside triangle budget');
  const normals=new Float32Array(points.length),gradient=[0,0,0],d=.001;
  for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2];
    if(analytic)sample(x,y,z,gradient);
    else{
      gradient[0]=sample(x+d,y,z)-sample(x-d,y,z);
      gradient[1]=sample(x,y+d,z)-sample(x,y-d,z);
      gradient[2]=sample(x,y,z+d)-sample(x,y,z-d);
    }
    const u=gradient[0]/scale[0],v=gradient[1]/scale[1],w=gradient[2]/scale[2];
    const len=Math.sqrt(u*u+v*v+w*w);
    normals[i]=len?u/len:0;
    normals[i+1]=len?v/len:1;
    normals[i+2]=len?w/len:0;
  }
  return chartMesh(points,normals,indices,center,scale);
}

// Project each triangle along its dominant face normal. Split only
// chart boundaries. Shared positions and field normals stay identical.
function chartMesh(points,normals,indices,center,scale){
  const split=new Uint32Array(points.length*2);
  let count=0;
  for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2];
    const x=points[b]-points[a],y=points[b+1]-points[a+1],z=points[b+2]-points[a+2];
    const X=points[c]-points[a],Y=points[c+1]-points[a+1],Z=points[c+2]-points[a+2];
    const u=y*Z-z*Y,v=z*X-x*Z,w=x*Y-y*X;
    const axis=Math.abs(u)>=Math.abs(v)&&Math.abs(u)>=Math.abs(w)?0:Math.abs(v)>=Math.abs(w)?1:2;
    const chart=2*axis+Number((axis===0?u:axis===1?v:w)<0);
    for(let j=i;j<i+3;j++){
      const key=6*indices[j]+chart;
      if(!split[key])split[key]=++count;
      indices[j]=split[key]-1;
    }
  }
  if(count>120000)throw new RangeError('Implicit mesh outside vertex budget');
  const position=new Float32Array(3*count),normal=new Float32Array(3*count),uv=new Float32Array(2*count);
  for(let k=0;k<split.length;k++){
    if(!split[k])continue;
    const start=3*Math.floor(k/6),id=split[k]-1,axis=Math.floor((k%6)/2);
    for(let j=0;j<3;j++){
      position[3*id+j]=points[start+j]*scale[j]+center[j];
      normal[3*id+j]=normals[start+j];
    }
    uv[2*id]=.5+((k&1)?-.5:.5)*points[start+(axis+1)%3];
    uv[2*id+1]=.5+.5*points[start+(axis+2)%3];
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(position,3));
  geometry.setAttribute('normal',new BufferAttribute(normal,3));
  geometry.setAttribute('uv',new BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

function mesh(id,field,{grid}){
  const {min,max}=implicitFamilies[id].resolution.grid;
  if(!Number.isInteger(grid)||grid<min||grid>max)throw new RangeError('Invalid '+id+' grid resolution');
  return extract(field,grid);
}
export function liquid(params,resolution){
  return mesh('liquid',liquidField(params),resolution);
}
export function gyroid(params,resolution){
  return mesh('gyroid',gyroidField(params),resolution);
}
