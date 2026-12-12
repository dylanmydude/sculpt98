import * as THREE from 'three';

// Original control polygons. These are closed sculptural splines, not a
// TorusKnotGeometry/TubeGeometry or a reconstruction of the reference image.
export const VARIATIONS = {
  aperture: {
    name: '01 / Aperture', note: 'A folded double orbit with a generous opening.',
    width: 0.78, twist: 0.8, phase: 0.35, turns: 1,
    pose: [0.1, -0.32, -0.12],
    points: [[2.0,.05,.85],[1.2,1.3,.6],[-.1,1.85,.32],[-1.4,1.15,-.15],[-1.85,-.1,-.4],[-1.1,-1.5,-.15],[.4,-1.65,.35],[1.7,-.85,-.6],[1.2,.65,-.8],[.15,1.35,-.8],[-1.05,.65,-.65],[-1.25,-.65,.25],[-.25,-1.25,.85],[1.5,-.85,.85]],
  },
  petal: {
    name: '02 / Petal', note: 'One open, three-fold loop with a quieter silhouette.',
    width: 1.0, twist: 1.15, phase: 1.4, turns: 1,
    pose: [0.25, -0.16, 0.12],
    points: [[1.7,0,.2],[1.2,1.2,.5],[.1,1.9,.15],[-1.1,1.3,-.5],[-1.8,.3,-.25],[-1.4,-.8,.4],[-.5,-1.6,.55],[.65,-1.5,-.35],[1.6,-.8,-.45]],
  },
  orbit: {
    name: '03 / Orbit', note: 'Two elongated loops passing over and under one another.',
    width: 0.68, twist: 0.55, phase: 2.1, turns: 1,
    pose: [0.18, 0.16, -0.25],
    points: [[2.05,.1,.3],[1.5,1.05,.6],[.2,1.45,.65],[-1.4,1.0,.35],[-2.05,-.15,-.15],[-1.3,-1.15,-.65],[.2,-1.45,-.55],[1.5,-.9,-.25],[1.65,.2,-.75],[.65,1.05,-.7],[-.65,.9,-.45],[-1.45,-.15,.7],[-.65,-1.05,.65],[1.25,-.85,.65]],
  },
};

const TAU = Math.PI * 2;

function section(width, thickness, {pinch,bulge,roundness,bias}) {
  const r = thickness / 2;
  const edge = Math.min(r,width*.22) * (0.08+0.92*roundness);
  const half = width/2-edge;
  const points = [];
  const face=(q,side)=>{
    const envelope=(1-q*q)**2;
    // Move both faces together to cup the section, preserving wall thickness.
    // Inflate their separation independently; a signed bias weights a shoulder.
    const cup=-width*.36*pinch*envelope;
    const lean=bias*width*.16*q*envelope;
    const crown=thickness*(.22+1.7*bulge)*envelope*(1+.65*bias*q);
    return [half*q,cup+lean+side*(r+crown)];
  };
  // Elliptical edge caps retain nonzero radii even at the sharpest setting.
  for (let i=0;i<8;i++) { const a=-Math.PI/2+i/8*Math.PI; points.push([half+edge*Math.cos(a),r*Math.sin(a)]); }
  for (let i=0;i<12;i++) points.push(face(1-2*i/12,1));
  for (let i=0;i<8;i++) { const a=Math.PI/2+i/8*Math.PI; points.push([-half+edge*Math.cos(a),r*Math.sin(a)]); }
  for (let i=0;i<12;i++) points.push(face(-1+2*i/12,-1));
  return points;
}

export function buildRibbon({ variation='aperture', width=0.78, thickness=0.14, twist=0.8,
  pinch=.12,bulge=.12,roundness=.85,fold=1,bias=0,spread=1.06,segments=384 } = {}) {
  const spec=VARIATIONS[variation];
  if (!spec) throw new Error('Unknown ribbon variation');
  const curve=new THREE.CatmullRomCurve3(spec.points.map(([x,y,z])=>new THREE.Vector3(x*spread,y*spread,z*fold)),true,'centripetal');
  curve.arcLengthDivisions=2048;
  const centers=curve.getSpacedPoints(segments);
  const tangents=Array.from({length:segments+1},(_,i)=>curve.getTangentAt(i/segments).normalize());
  // Rotation-minimising transport, with a distributed closed-loop correction.
  const first=centers[0].clone().projectOnPlane(tangents[0]).normalize();
  const frames=[first],q=new THREE.Quaternion();
  for(let i=1;i<=segments;i++) {
    q.setFromUnitVectors(tangents[i-1],tangents[i]);
    frames.push(frames[i-1].clone().applyQuaternion(q).projectOnPlane(tangents[i]).normalize());
  }
  const correction=Math.atan2(tangents[0].dot(new THREE.Vector3().crossVectors(frames[segments],first)),frames[segments].dot(first));
  const crossCount=40, stride=crossCount+1;
  const position=[],uv=[],indices=[];
  const normal=new THREE.Vector3(),point=new THREE.Vector3();
  for(let i=0;i<=segments;i++) {
    const u=i/segments,t=u*TAU;
    // Whole-turn winding closes exactly. The continuous twist control adjusts
    // periodic roll, not fractional endpoint turns that would open the seam.
    const roll=spec.turns*t + twist*(0.85*(Math.sin(t+spec.phase)-Math.sin(spec.phase))+0.38*Math.sin(2*t));
    const axis=frames[i].clone().applyAxisAngle(tangents[i],correction*u+roll);
    normal.crossVectors(tangents[i],axis).normalize();
    const w=width*(1+0.10*Math.sin(2*t+spec.phase)+0.07*Math.cos(3*t-spec.phase));
    const profile=section(w,thickness,{pinch,bulge,roundness,bias});
    for(let j=0;j<=crossCount;j++) {
      const [a,b]=profile[j%crossCount];
      point.copy(centers[i]).addScaledVector(axis,a).addScaledVector(normal,b);
      if(i===segments) position.push(...position.slice(j*3,j*3+3));
      else position.push(point.x,point.y,point.z);
      uv.push(u,j/crossCount);
      if(i<segments&&j<crossCount) {
        const a=i*stride+j,b=a+stride,d=a+1,c=b+1;
        indices.push(a,d,b,b,d,c);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const normals=geometry.getAttribute('normal');
  const weld=(a,b)=>{
    point.fromBufferAttribute(normals,a).add(normal.fromBufferAttribute(normals,b)).normalize();
    normals.setXYZ(a,point.x,point.y,point.z);normals.setXYZ(b,point.x,point.y,point.z);
  };
  for(let pass=0;pass<2;pass++) {
    for(let i=0;i<=segments;i++)weld(i*stride,i*stride+crossCount);
    for(let j=0;j<=crossCount;j++)weld(j,segments*stride+j);
  }
  normals.needsUpdate=true;
  geometry.computeBoundingBox();geometry.computeBoundingSphere();
  geometry.userData={variation,segments,crossCount,closed:true};
  return geometry;
}
