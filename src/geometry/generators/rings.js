import {torus} from './torus.js';
export function rings(p,r){return Array.from({length:p.count},(_,i)=>{const geometry=torus({radius:p.radius,tube:p.tube,profile:1},r);geometry.rotateY(i%2?p.angle:0);geometry.translate(0,(i-(p.count-1)/2)*p.radius*p.spacing,0);return {id:`ring-${String(i).padStart(3,'0')}`,geometry};});}
