import {MATERIALS,FINISHES,ENVIRONMENTS} from '../appearance/descriptors.js';
import {originalFamilies,advancedFamilies,MODIFIERS} from '../geometry/descriptors.js';
import {CONTROL_GROUPS} from '../settings.js';

export const SCHEMA_VERSION='1.0.0';
export const RUNTIME_VERSION='1.0.0';
export const MAX_DOCUMENT_BYTES=1024*1024;
export const MAX_DOCUMENT_DEPTH=32;
const object=(properties,optional=[])=>({type:'object',properties,required:Object.keys(properties).filter(key=>!optional.includes(key)),additionalProperties:false});
const number=(minimum,maximum)=>({type:'number',minimum,maximum});
const positive=(maximum=1e6)=>({type:'number',exclusiveMinimum:0,maximum});
const vector=(size,items=number(-1e6,1e6))=>({type:'array',minItems:size,maxItems:size,items});
const empty={type:'array',maxItems:0,items:false};
const color={type:'string',pattern:'^#[0-9a-fA-F]{6}$'};
const constant=value=>({const:value});
const params=group=>Object.fromEntries(CONTROL_GROUPS[group].map(([key,label,min,max,step,value,hint])=>[key,{...number(min,max),title:label,description:hint||label,default:value,'x-step':step}]));
const lighting=params('lighting');
const descriptor=(type,parameters)=>object({type:constant(type),version:constant(1),params:object(parameters)});

// This published schema describes the executable M1 profile, not future capability.
// Cross-field camera, quaternion and film constraints are checked by schema.js.
export const configurationSchema={
  $schema:'https://json-schema.org/draft/2020-12/schema',
  $id:'urn:ribbon-sculpture:configuration:1.0.0:m1',
  title:'Ribbon Sculpture configuration v1 — M1 legacy profile',
  description:'Only the existing ribbon, film and studio algorithms are executable. Later milestone features are rejected, never silently dropped.',
  ...object({
    format:constant('ribbon-sculpture'),schemaVersion:constant(SCHEMA_VERSION),runtimeVersion:constant(RUNTIME_VERSION),
    engine:object({name:constant('three'),version:constant('0.187.0')}),
    metadata:object({name:{type:'string',maxLength:200},description:{type:'string',maxLength:4000},presetSource:{type:'string',maxLength:200}},['presetSource']),
    random:object({algorithm:constant('mulberry32-v1'),seed:{type:'integer',minimum:0,maximum:4294967295}}),
    sculpture:object({
      generator:object({type:constant('ribbon'),version:constant(1),params:object({variation:{enum:['aperture','petal','orbit']},...params('shape')}),resolution:object({segments:constant(384),crossCount:constant(40)})}),
      modifiers:empty,
      material:descriptor('legacy-film',{...params('film'),baseTint:color}),
      finish:descriptor('polished',{roughnessAdjustment:constant(0)}),
      transform:object({position:vector(3),quaternion:vector(4,number(-1,1)),scale:vector(3,positive(1000))}),
    }),
    lighting:descriptor('legacy-studio',Object.fromEntries(['rim','environment','environmentRotation'].map(key=>[key,lighting[key]]))),
    background:object({type:constant('solid'),color}),
    camera:object({projection:constant('perspective'),framing:{enum:['fit','fixed']},position:vector(3),target:vector(3),up:vector(3),near:positive(),far:positive(),fov:{type:'number',exclusiveMinimum:0,exclusiveMaximum:180}}),
    render:object({mode:constant('lit'),toneMapping:constant('agx'),exposure:positive(100),outputColorSpace:constant('srgb'),
      bloom:object({enabled:{type:'boolean'},strength:lighting.bloom,threshold:lighting.bloomThreshold,radius:number(0,1)}),
      quality:object({antialias:{type:'boolean'},samples:{enum:[0,1,2,4,8]},maxDpr:positive(4),maxPixels:{type:'integer',minimum:1,maximum:16777216}}),
    }),
    interaction:object({motion:{type:'boolean'},speed:params('motion').speed,turntable:{type:'boolean'}}),
    animation:object({duration:positive(600),loop:{type:'boolean'},rate:positive(100),autoplay:constant(false),tracks:empty}),
    assets:empty,
  }),
};

export const CURRENT_SCHEMA_VERSION='1.1.0';
export const CURRENT_RUNTIME_VERSION='1.1.0';
export const descriptorSchema=d=>d.format==='color'?{type:'string',pattern:'^#[0-9a-fA-F]{6}$',default:d.default,title:d.label}:d.enum?{enum:d.enum,default:d.default,title:d.label}:({type:d.type,minimum:d.min,maximum:d.max,default:d.default,title:d.label,'x-step':d.step});
const fields=descriptors=>Object.fromEntries(Object.entries(descriptors).map(([key,d])=>[key,descriptorSchema(d)]));
const generatorVariant=([type,d])=>object({type:constant(type),version:constant(d.version),params:object(fields(d.params)),resolution:object(fields(d.resolution))});
const materialVariant=([type,d])=>descriptor(type,fields(d.params));
export const advancedMaterial=type=>['copper','holographic'].includes(type);
export const studioSchema=JSON.parse(JSON.stringify(configurationSchema));
studioSchema.$id='urn:ribbon-sculpture:configuration:1.1.0:m3';
studioSchema.title='Ribbon Sculpture configuration v1.1 — M3 geometry profile';
studioSchema.description='Eleven geometry families and six ordered CPU modifiers; legacy appearance unchanged.';
studioSchema.properties.schemaVersion=constant(CURRENT_SCHEMA_VERSION);
studioSchema.properties.runtimeVersion=constant(CURRENT_RUNTIME_VERSION);
studioSchema.properties.sculpture.properties.generator={oneOf:[configurationSchema.properties.sculpture.properties.generator,...Object.entries(originalFamilies).map(generatorVariant)]};
studioSchema.properties.sculpture.properties.modifiers={type:'array',maxItems:8,items:{oneOf:Object.entries(MODIFIERS).map(([type,d])=>object({id:{type:'string',pattern:'^[a-zA-Z][a-zA-Z0-9_-]{0,63}$'},type:constant(type),version:constant(1),enabled:{type:'boolean'},extent:constant('base-bounds'),params:object(fields(d.params))}))}};

// Additive M4 profile. Prior machine schemas remain byte-for-byte unchanged.
export const appearanceSchema=JSON.parse(JSON.stringify(studioSchema));
appearanceSchema.$id='urn:ribbon-sculpture:configuration:1.2.0:m4';
appearanceSchema.title='Ribbon Sculpture configuration v1.2 — M4 appearance profile';
appearanceSchema.description='Independent physical materials, procedural UV finishes, environments, backgrounds and diagnostic modes.';
appearanceSchema.properties.schemaVersion=constant('1.2.0');appearanceSchema.properties.runtimeVersion=constant('1.2.0');
appearanceSchema.properties.sculpture.properties.material={oneOf:[configurationSchema.properties.sculpture.properties.material,...Object.entries(MATERIALS).filter(([type])=>!advancedMaterial(type)).map(materialVariant)]};
appearanceSchema.properties.sculpture.properties.finish={oneOf:Object.entries(FINISHES).map(([type,d])=>descriptor(type,fields(d.params)))};
appearanceSchema.properties.lighting={oneOf:[configurationSchema.properties.lighting,...Object.entries(ENVIRONMENTS).map(([type,d])=>descriptor(type,fields(d.params)))]};
appearanceSchema.properties.background={oneOf:[object({type:constant('solid'),color}),object({type:constant('gradient'),top:color,bottom:color}),object({type:constant('environment')}),object({type:constant('transparent')})]};
appearanceSchema.properties.render.properties.mode={enum:['lit','clay','wireframe','normals']};

// M6 is opt-in. Older documents retain their exact schema and runtime versions.
export const animationSchema=JSON.parse(JSON.stringify(appearanceSchema));
animationSchema.$id='urn:ribbon-sculpture:configuration:1.3.0:m6';
animationSchema.title='Ribbon Sculpture v1.3 — Authored animation';
animationSchema.description='Track bindings, ordered times, normalized rotations and compatible endpoints also require semantic validation.';
const profile=animationSchema.properties;
profile.schemaVersion=profile.runtimeVersion=constant('1.3.0');
const identifier={type:'string',pattern:'^[a-zA-Z][a-zA-Z0-9_-]{0,63}$'};
const key=object({time:number(0,600),value:{anyOf:[number(-1e6,1e6),vector(3),vector(4,number(-1,1))]}});
const track=object({id:identifier,target:{type:'string',maxLength:128},modifierId:identifier,
  interpolation:{enum:['step','linear','smooth','slerp']},keyframes:{type:'array',minItems:1,maxItems:2048,items:key}},['modifierId']);
profile.animation=object({duration:number(.1,600),loop:{type:'boolean'},rate:number(.05,10),autoplay:{type:'boolean'},tracks:{type:'array',maxItems:64,items:track}});
profile.sculpture.properties.morph=object({weight:number(0,1),generator:{oneOf:profile.sculpture.properties.generator.oneOf.filter(s=>['sphere','torus','rings'].includes(s.properties.type.const))}});

// Extend the base generator and material unions only. The verified vertex grids stay frozen.
export const advancedSchema=JSON.parse(JSON.stringify(animationSchema));
advancedSchema.$id='urn:ribbon-sculpture:configuration:1.4.0:m7';
advancedSchema.title='Ribbon Sculpture v1.4 — Advanced surfaces';
advancedSchema.description='Bounded implicit and parametric surfaces, oxidised copper and holographic optics. Validate track and modifier compatibility before evaluation.';
const advanced=advancedSchema.properties;
advanced.schemaVersion=advanced.runtimeVersion=constant('1.4.0');
advanced.sculpture.properties.generator.oneOf.push(...Object.entries(advancedFamilies).map(generatorVariant));
advanced.sculpture.properties.material.oneOf.push(...Object.entries(MATERIALS).filter(([type])=>advancedMaterial(type)).map(materialVariant));
