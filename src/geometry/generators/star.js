import {Shape,ExtrudeGeometry} from 'three';
import {subdivide} from '../mesh.js';
export function star(p,r){const s=new Shape();for(let i=0;i<p.points*2;i++){const a=i*Math.PI/p.points,rad=i%2?p.inner:p.outer,x=Math.cos(a)*rad,y=Math.sin(a)*rad;i?s.lineTo(x,y):s.moveTo(x,y);}s.closePath();const g=new ExtrudeGeometry(s,{depth:p.depth,steps:4,bevelEnabled:p.bevel>0,bevelThickness:p.bevel,bevelSize:p.bevel,bevelSegments:3,curveSegments:1});g.translate(0,0,-p.depth/2);const result=subdivide(g,r.subdivision);result.userData.hard=true;return result;}
