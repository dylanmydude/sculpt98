import {BoxGeometry} from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
export function cube(p,r){const g=p.radius===0?new BoxGeometry(p.width,p.height,p.depth,r.subdivision*2,r.subdivision*2,r.subdivision*2):new RoundedBoxGeometry(p.width,p.height,p.depth,r.subdivision,p.radius);g.userData.hard=p.radius===0;return g;}
