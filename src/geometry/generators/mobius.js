import {grid} from '../mesh.js';
export function mobius(p,r){const g=grid(r.segments,r.across,(u,v)=>{const a=u*Math.PI*2,w=(v-.5)*p.width;return [(p.radius+w*Math.cos(p.turns*a/2))*Math.cos(a),(p.radius+w*Math.cos(p.turns*a/2))*Math.sin(a),w*Math.sin(p.turns*a/2)];});g.userData.hard=true;g.userData.nonorientable=true;return g;}
