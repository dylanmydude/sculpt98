import {TorusKnotGeometry} from 'three';
import {normalGroups,normals} from '../mesh.js';
export function torusKnot(p,r){const g=new TorusKnotGeometry(p.radius,p.tube,r.segments,r.section,p.p,p.q);normals(g,normalGroups(g));return g;}
