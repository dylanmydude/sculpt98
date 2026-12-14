import {BufferAttribute,Vector3} from 'three';

// Equal face weights stop the long faces beside deep pinches overpowering their
// neighbours on coarse meshes. Average both sides of the texture cut together.
export function wrappedNormals(g,size,end){
  const p=g.attributes.position,idx=g.index.array,out=new Float32Array(3*p.count);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  for(let i=0;i<idx.length;i+=3){
    a.fromBufferAttribute(p,idx[i]);
    b.fromBufferAttribute(p,idx[i+1]).sub(a);
    c.fromBufferAttribute(p,idx[i+2]).sub(a);
    b.cross(c).normalize();
    for(let k=i;k<i+3;k++){
      const j=3*idx[k];
      out[j]+=b.x;
      out[j+1]+=b.y;
      out[j+2]+=b.z;
    }
  }
  for(let i=0;i<end;i+=size+1){
    for(let k=3*i;k<3*i+3;k++){
      out[k]+=out[k+3*size];
      out[k+3*size]=out[k];
    }
  }
  g.setAttribute('normal',new BufferAttribute(out,3));
  g.normalizeNormals();
}
