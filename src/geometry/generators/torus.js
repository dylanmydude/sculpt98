import {grid,normalGroups,normals} from '../mesh.js';
export function torus(p,r){const signed=x=>Math.sign(x)*Math.abs(x)**p.profile;const g=grid(r.segments,r.section,(u,v)=>{const a=u*2*Math.PI,b=v*2*Math.PI,rad=p.radius+p.tube*signed(Math.cos(b));return [rad*Math.cos(a),rad*Math.sin(a),p.tube*signed(Math.sin(b))];});normals(g,normalGroups(g));return g;}
