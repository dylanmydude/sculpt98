import {SphereGeometry} from 'three';
export function sphere(p,r){return new SphereGeometry(p.radius,r.segments,r.rings).scale(p.x,p.y,p.z);}
