import {implicitFamilies} from './implicit-descriptors.js';
import {foldedFamilies} from './folded-descriptors.js';
// Data-only, versioned contracts shared by validation, controls and randomisation.
const n=(label,min,max,step,value,extra={})=>({type:'number',label,min,max,step,default:value,units:'units',animatable:true,topology:false,export:'cpu-mesh',...extra});
const i=(label,min,max,value)=>n(label,min,max,1,value,{type:'integer',units:'count',animatable:false,topology:true});
const e=(label,values,value)=>({type:'string',label,enum:values,default:value,units:'',animatable:false,topology:true,export:'cpu-mesh'});
const size=()=>n('Size',.5,3,.05,1.6),ratio=label=>n(label,.5,2,.05,1),round=()=>n('Rounding (toward sphere)',0,1,.05,0,{topology:true,animatable:false});
const seg=(value=96)=>i('Path segments',32,192,value),section=()=>i('Section segments',8,40,20);
const preset=(name,params)=>({name,params});
const family=(label,category,params,resolution,presets,capabilities={})=>({label,category,version:1,params,resolution,presets,capabilities:{topology:'closed-orientable',uv:true,hardEdges:false,export:'cpu-mesh',...capabilities}});
export const originalFamilies={
 star:family('Star','Basic Shapes',{points:i('Points',3,12,5),inner:n('Inner radius',.2,1.2,.05,.7),outer:n('Outer radius',1.3,2.5,.05,1.8),depth:n('Extrusion depth',.15,1.5,.05,.5),bevel:n('Bevel',0,.08,.01,.04,{topology:true,animatable:false})},{subdivision:i('Subdivision',1,3,2)},[preset('Starlight',{points:5}),preset('Sunburst',{points:9,inner:.45,depth:.25}),preset('Threefold',{points:3,inner:1,depth:.9})],{hardEdges:true}),
 tetrahedron:family('Tetrahedron','Basic Shapes',{size:size(),rounding:round()},{subdivision:i('Subdivision',2,32,24)},[preset('Crystal',{rounding:0}),preset('Pebble',{rounding:.55}),preset('Orbital',{rounding:.9})],{hardEdges:true}),
 cube:family('Cube','Basic Shapes',{width:n('Width',.6,3,.05,2),height:n('Height',.6,3,.05,2),depth:n('Depth',.6,3,.05,2),radius:n('Corner radius',0,.25,.01,.15,{topology:true,animatable:false})},{subdivision:i('Subdivision',2,12,6)},[preset('Soft block',{radius:.2}),preset('Monolith',{width:1,height:3,depth:1,radius:.1}),preset('Slab',{width:2.8,height:.6,depth:2,radius:.15})],{hardEdges:true}),
 sphere:family('Sphere','Basic Shapes',{radius:n('Radius',.4,2.5,.05,1.6),x:ratio('X proportion'),y:ratio('Y proportion'),z:ratio('Z proportion')},{segments:i('Longitude segments',16,96,48),rings:i('Latitude rings',8,64,32)},[preset('Pearl',{}),preset('Drop',{x:.7,y:1.5,z:.7}),preset('Lens',{x:1.4,y:1.4,z:.5})]),
 octahedron:family('Octahedron','Basic Shapes',{size:size(),x:ratio('X proportion'),y:ratio('Y proportion'),z:ratio('Z proportion'),rounding:round()},{subdivision:i('Subdivision',2,32,24)},[preset('Diamond',{y:1.5}),preset('Soft gem',{rounding:.45}),preset('Satellite',{x:1.5,y:.6,rounding:.2})],{hardEdges:true}),
 torus:family('Torus','Basic Shapes',{radius:n('Major radius',.8,2,.05,1.3),tube:n('Tube radius',.1,.6,.02,.35),profile:n('Section profile',.6,2,.05,1)},{segments:seg(),section:section()},[preset('Halo',{}),preset('Cushion',{tube:.5,profile:.65}),preset('Diamond ring',{tube:.3,profile:1.8})]),
 'torus-knot':family('Torus knot','Procedural Sculptures',{radius:n('Radius',.6,1.6,.05,1.2),tube:n('Tube radius',.08,.3,.01,.18),p:i('P winding',2,5,2),q:i('Q winding',3,9,3)},{segments:i('Path segments',96,320,192),section:section()},[preset('Trefoil',{}),preset('Cinquefoil',{p:2,q:5,tube:.12}),preset('Woven orbit',{p:3,q:4,tube:.1})]),
 mobius:family('Möbius strip','Procedural Sculptures',{radius:n('Radius',.9,2,.05,1.4),width:n('Width',.2,1,.05,.65),turns:e('Half turns',[1,3,5],1)},{segments:seg(128),across:i('Width segments',4,24,12)},[preset('Infinity',{}),preset('Triple fold',{turns:3,width:.5}),preset('Petal loop',{turns:5,width:.35})],{topology:'open-nonorientable',inflation:false}),
 helix:family('Helix','Procedural Sculptures',{radius:n('Coil radius',.4,1.5,.05,.95),pitch:n('Pitch per turn',.5,1.5,.05,.85),turns:n('Turns',1,4,.25,2.5),tube:n('Tube radius',.08,.2,.01,.14)},{segments:seg(128),section:section()},[preset('Spring',{}),preset('Double ascent',{turns:1.5,pitch:1.3,radius:.7}),preset('Spiral column',{turns:3.5,pitch:.6,tube:.12})],{hardEdges:true}),
 rings:family('Interlocking rings','Procedural Sculptures',{count:i('Ring count',2,5,3),radius:n('Ring radius',.6,1.3,.05,.85),tube:n('Tube radius',.07,.18,.01,.12),spacing:n('Spacing / radius',.85,1.3,.05,1.3),angle:n('Alternating angle',.9,1.57,.01,1.57,{units:'radians'})},{segments:seg(64),section:section()},[preset('Chain',{}),preset('Duet',{count:2,radius:1.2,tube:.16}),preset('Linked column',{count:5,radius:.65,tube:.09})],{parts:'ring-NNN'}),
};
export const advancedFamilies={...implicitFamilies,...foldedFamilies};
export const GEOMETRIES={...originalFamilies,...advancedFamilies};
export const openSurface=type=>type==='mobius'||type==='origami';
export function inflationConflict(type){
 if(type==='mobius')return 'Möbius is non-orientable and has no consistent outward normal';
 if(GEOMETRIES[type]?.capabilities.inflation===false)return type==='origami'?'Origami panels have open edges':'Thin walls on '+GEOMETRIES[type].label+' can invert';
}
export const MODIFIERS={
 twist:{label:'Twist',params:{axis:e('Axis',['x','y','z'],'y'),angle:n('Angle (radians)',-6.3,6.3,.05,0,{units:'radians'})}},
 bend:{label:'Bend',params:{axis:e('Length axis',['x','y','z'],'y'),angle:n('Angle (radians)',-2.5,2.5,.05,0,{units:'radians'})}},
 taper:{label:'Taper',params:{axis:e('Axis',['x','y','z'],'y'),start:n('Start factor',.2,2,.05,1),end:n('End factor',.2,2,.05,1)}},
 inflate:{label:'Inflate',params:{distance:n('Normal offset',-.15,.3,.01,0)}},
 stretch:{label:'Stretch',params:{x:n('X factor',.25,2.5,.05,1),y:n('Y factor',.25,2.5,.05,1),z:n('Z factor',.25,2.5,.05,1)}},
 distortion:{label:'Seeded distortion',params:{amplitude:n('Amplitude',0,.3,.01,0),frequency:n('Frequency',.2,4,.05,1),seed:i('Noise seed',0,4294967295,1),x:n('X weight',0,1,.05,1),y:n('Y weight',0,1,.05,1),z:n('Z weight',0,1,.05,1)}},
};
export const defaults=descriptors=>Object.fromEntries(Object.entries(descriptors).map(([key,d])=>[key,d.default]));
export const gcd=(a,b)=>b?gcd(b,a%b):a;
