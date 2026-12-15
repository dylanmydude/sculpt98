import {validateClip} from '../animation/clip.js';
import {gcd,inflationConflict,openSurface} from '../geometry/descriptors.js';
import {configurationSchema,studioSchema,appearanceSchema,animationSchema,advancedSchema,MAX_DOCUMENT_BYTES,MAX_DOCUMENT_DEPTH} from './definition.js';

export class ConfigurationError extends Error {
  constructor(issues){super(issues.map(({path,message})=>`${path||'/'}: ${message}`).join('\n'));this.name='ConfigurationError';this.issues=issues;}
}
const fail=(path,message)=>{throw new ConfigurationError([{path,message}]);};
const escapePath=key=>String(key).replaceAll('~','~0').replaceAll('/','~1');
const encoder=new TextEncoder();
const bytes=value=>encoder.encode(value).length;

function plainData(value,path='',depth=0,seen=new Set(),budget={nodes:0}){
  if(depth>MAX_DOCUMENT_DEPTH)fail(path,'Document exceeds maximum nesting depth');
  if(++budget.nodes>20000)fail(path,'Document exceeds node limit');
  if(value===null||typeof value==='boolean')return;
  if(typeof value==='number'){if(!Number.isFinite(value))fail(path,'Expected a finite number');return;}
  if(typeof value==='string'){if(value.length>MAX_DOCUMENT_BYTES/3&&bytes(value)>MAX_DOCUMENT_BYTES)fail(path,'String exceeds document size limit');return;}
  if(typeof value!=='object')fail(path,'Expected JSON data');
  if(seen.has(value))fail(path,'Cyclic/shared object references are not document data');
  if(!Array.isArray(value)&&![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail(path,'Expected a plain object');
  const keys=Reflect.ownKeys(value);
  if(keys.some(key=>typeof key==='symbol'))fail(path,'Symbol keys are not document data');
  seen.add(value);
  if(Array.isArray(value)&&value.length>2048)fail(path,'Array exceeds collection limit');
  if(Array.isArray(value))keys.splice(keys.indexOf('length'),1);
  if(Array.isArray(value)&&(keys.length!==value.length||keys.some((key,i)=>key!==String(i))))fail(path,'Sparse or extended arrays are not document data');
  for(const key of keys){
    const child=path+'/'+escapePath(key);
    if(['__proto__','prototype','constructor'].includes(key))fail(child,'Forbidden property name');
    const property=Object.getOwnPropertyDescriptor(value,key);
    if(!property.enumerable)fail(child,'Non-enumerable properties are not document data');
    if(!Object.hasOwn(property,'value'))fail(child,'Accessors are not document data');
    plainData(property.value,child,depth+1,seen,budget);
  }
  seen.delete(value);
}

// Deliberately limited to the JSON Schema vocabulary used in definition.js.
// The serialized public schema is generated from the same definition, avoiding drift.
function inspect(value,schema,path,issues){
  const issue=message=>issues.push({path,message});
  if(schema.anyOf){
    const variant=schema.anyOf.find(item=>Array.isArray(value)?item.minItems===value.length:item.type===typeof value);
    if(!variant){issue('Expected a number, XYZ or XYZW vector');return;}
    inspect(value,variant,path,issues);return;
  }
  if(schema.oneOf){
    const selected=schema.oneOf.find(option=>option.properties?.type?.const===value?.type);
    if(!selected){issue('Unknown capability type');return;}
    inspect(value,selected,path,issues);return;
  }
  if(Object.hasOwn(schema,'const')&&value!==schema.const){issue(`Expected ${JSON.stringify(schema.const)} (unsupported version/capability otherwise)`);return;}
  if(schema.enum&&!schema.enum.includes(value)){issue(`Expected one of ${schema.enum.join(', ')}`);return;}
  if(!schema.type)return;
  const type=Array.isArray(value)?'array':value===null?'null':typeof value;
  if(schema.type==='integer'?!Number.isInteger(value):type!==schema.type){issue(`Expected ${schema.type}`);return;}
  if(type==='number'){
    if(schema.minimum!==undefined&&value<schema.minimum)issue(`Must be >= ${schema.minimum}`);
    if(schema.maximum!==undefined&&value>schema.maximum)issue(`Must be <= ${schema.maximum}`);
    if(schema.exclusiveMinimum!==undefined&&value<=schema.exclusiveMinimum)issue(`Must be > ${schema.exclusiveMinimum}`);
    if(schema.exclusiveMaximum!==undefined&&value>=schema.exclusiveMaximum)issue(`Must be < ${schema.exclusiveMaximum}`);
  }else if(type==='string'){
    if(schema.maxLength!==undefined&&[...value].length>schema.maxLength)issue('String is too long');
    if(schema.pattern&&!new RegExp(schema.pattern).test(value))issue('Invalid string format');
  }else if(type==='array'){
    if(value.length<(schema.minItems??0)||value.length>(schema.maxItems??Infinity)){issue(`Expected ${schema.minItems??0}–${schema.maxItems??'unbounded'} items; unsupported capability or resource limit`);return;}
    if(schema.items!==false)value.forEach((item,i)=>inspect(item,schema.items,path+'/'+i,issues));
  }else if(type==='object'){
    for(const key of schema.required??[])if(!Object.hasOwn(value,key))issues.push({path:path+'/'+key,message:'Required field'});
    for(const key of Object.keys(value)){
      if(!Object.hasOwn(schema.properties,key))issues.push({path:path+'/'+escapePath(key),message:'Unknown field'});
      else inspect(value[key],schema.properties[key],path+'/'+escapePath(key),issues);
    }
  }
}
function validatedJSON(value){
  plainData(value);
  const json=JSON.stringify(value);
  if(bytes(json)>MAX_DOCUMENT_BYTES)fail('','Document exceeds 1 MiB');
  const issues=[];inspect(value,value?.schemaVersion==='1.4.0'?advancedSchema:value?.schemaVersion==='1.3.0'?animationSchema:value?.schemaVersion==='1.2.0'?appearanceSchema:value?.schemaVersion==='1.1.0'?studioSchema:configurationSchema,'',issues);
  if(!issues.length){
    if(value.schemaVersion>='1.3.0')validateClip(value,issues);
    const generator=value.sculpture.generator,mods=value.sculpture.modifiers,ids=new Set();
    if(generator.type==='torus-knot'&&gcd(generator.params.p,generator.params.q)!==1)issues.push({path:'/sculpture/generator/params/q',message:'P and Q must be coprime for one knot'});
    mods.forEach((m,i)=>{if(ids.has(m.id))issues.push({path:`/sculpture/modifiers/${i}/id`,message:'Modifier IDs must be unique'});ids.add(m.id);if(m.enabled&&m.type==='inflate'&&inflationConflict(generator.type))issues.push({path:`/sculpture/modifiers/${i}`,message:'Inflate is incompatible. '+inflationConflict(generator.type)+'. Disable or remove Inflate first.'});});
    if(openSurface(generator.type)&&value.sculpture.material.type==='glass'&&value.sculpture.material.params.transmission>0)issues.push({path:'/sculpture/material',message:'Transmissive glass requires an orientable closed surface. '+(generator.type==='mobius'?'Möbius is non-orientable.':'Origami panels are open.')+' Use a non-transmissive material.'});
    const film=value.sculpture.material.params;
    if(film.filmMin>film.filmMax)issues.push({path:'/sculpture/material/params/filmMin',message:'Must not exceed filmMax'});
    const q=value.sculpture.transform.quaternion;
    if(Math.abs(q.reduce((sum,x)=>sum+x*x,0)-1)>1e-6)issues.push({path:'/sculpture/transform/quaternion',message:'Quaternion must be normalized'});
    const c=value.camera,d=c.target.map((v,i)=>v-c.position[i]);
    const cross=[d[1]*c.up[2]-d[2]*c.up[1],d[2]*c.up[0]-d[0]*c.up[2],d[0]*c.up[1]-d[1]*c.up[0]];
    if(c.near>=c.far)issues.push({path:'/camera/near',message:'Must be less than far'});
    if(Math.hypot(...d)<1e-9||Math.hypot(...c.up)<1e-9||Math.hypot(...cross)<1e-9)issues.push({path:'/camera',message:'Position, target and up must define a valid view'});
  }
  if(issues.length)throw new ConfigurationError(issues);
  return json;
}
export function validateConfiguration(value){validatedJSON(value);return value;}
export function cloneConfiguration(value){return JSON.parse(validatedJSON(value));}
export function parseConfiguration(text){
  if(typeof text!=='string')fail('','Expected JSON text');
  if(bytes(text)>MAX_DOCUMENT_BYTES)fail('','Document exceeds 1 MiB');
  let value;try{value=JSON.parse(text);}catch{fail('','Invalid JSON');}
  return cloneConfiguration(value);
}
export function serializeConfiguration(value){
  validateConfiguration(value);
  const sorted=value=>Array.isArray(value)?value.map(sorted):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,sorted(value[key])])):value;
  return JSON.stringify(sorted(value),null,2)+'\n';
}
// Preserve published profiles on import. Only explicit commands promote a document.
export function migrateConfiguration(value){return cloneConfiguration(value);}
