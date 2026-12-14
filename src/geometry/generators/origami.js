import {Vector3} from 'three';
import {mesh} from '../mesh.js';

const panels={lotus:14,fan:10,concertina:8};
export function origamiIds({template}){
  return Array.from({length:panels[template]},(_,i)=>'panel-'+String(i).padStart(3,'0'));
}

// The projected creases never cross. Adjacent facets share coordinates, not normals.
function creases({template,width:w,height:h,flare,fold}){
  const count=panels[template],slope=Math.tan(fold*Math.PI/180);
  const spread=Math.sin(flare*Math.PI/180),span=(120+flare)*Math.PI/180;
  const rows=[];
  for(let i=0;i<=count;i++){
    const sign=i%2?-1:1;
    if(template==='concertina'){
      const x=w*(i/count-.5),z=sign*w*slope/(2*count);
      rows.push([[x-spread*h/2,-h/2,z],[x+spread*h/2,h/2,z]]);
    }else if(template==='fan'){
      const a=span*(i/count-.5),z=sign*h*Math.sin(span/(2*count))*slope;
      rows.push([[0,-h/2,0],[-w/2*Math.sin(a)/Math.sin(span/2),h*(Math.cos(a)-.5),z]]);
    }else{
      const a=Math.PI/2+2*Math.PI*(i+(i%2)*.35*spread)/count;
      const r=i%2 ? .68+.36*spread : 1;
      const z=sign*Math.min(w,h)/2*Math.sin(Math.PI/count)*slope;
      rows.push([[0,0,0],[w/2*r*Math.cos(a),h/2*r*Math.sin(a),z]]);
    }
  }
  if(template==='lotus')rows[count]=rows[0];
  return rows;
}

export function origami(p,{subdivision:n}){
  const rows=creases(p),strip=p.template==='concertina';
  const width=p.width+(strip?Math.abs(Math.sin(p.flare*Math.PI/180))*p.height:0);
  return origamiIds(p).map((id,index)=>{
    const positions=[],uv=[],indices=[];
    const [a,b]=rows[index],[c,d]=rows[index+1];
    for(let i=0;i<=n;i++){
      const last=strip?n:n-i;
      for(let j=0;j<=last;j++){
        // Integer barycentric weights give bit-identical vertices along every fold.
        for(let k=0;k<3;k++){
          positions.push(strip
            ? (a[k]*(n-i)*(n-j)+b[k]*(n-i)*j+c[k]*i*(n-j)+d[k]*i*j)/(n*n)
            : (a[k]*(n-i-j)+b[k]*i+d[k]*j)/n);
        }
        const v=positions.length/3-1,next=v+last+1;
        uv.push(.5+positions[3*v]/width,.5+positions[3*v+1]/p.height);
        if(i<n&&j<last){
          indices.push(v,next,v+1);
          if(strip||j<last-1)indices.push(next,next+1,v+1);
        }
      }
    }
    const geometry=mesh(positions,indices,uv),normal=geometry.attributes.normal;
    geometry.userData.hard=true;
    const origin=new Vector3().fromArray(a);
    const side=point=>new Vector3().fromArray(point).sub(origin);
    const flat=side(strip?c:b).cross(side(strip?b:d)).normalize();
    for(let i=0;i<normal.count;i++)normal.setXYZ(i,flat.x,flat.y,flat.z);
    return {id,geometry};
  });
}
