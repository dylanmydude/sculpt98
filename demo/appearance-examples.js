import {MATERIALS,FINISHES,ENVIRONMENTS} from '../src/appearance/descriptors.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {selectMaterial,selectFinish,selectEnvironment,selectBackground,selectMode,appearanceRecipe} from '../src/configuration/appearance.js';
export function appearanceExamples(){
 let base=selectBackground(selectEnvironment(selectGeometry(createDefaultConfiguration(),'sphere'),'softbox'),'gradient');base.interaction.motion=false;
 const result={},add=(key,d,name)=>{d.metadata.name=name;result[key]=d;};
 for(const [type,item] of Object.entries(MATERIALS))item.presets.forEach((p,i)=>add('material-'+type+'-'+i,selectMaterial(base,type,i),item.label+' / '+p.name));
 for(const [id,label] of [['oil','Oil slick'],['pearl','Soft pearl'],['neutral','Neutral silver']])add('legacy-'+id,appearanceRecipe(createDefaultConfiguration(),id),label+' / exact legacy recipe');
 for(const [type,item] of Object.entries(FINISHES))add('finish-'+type,selectFinish(selectMaterial(base,'chrome'),type),'Chrome / '+item.label);
 for(const [type,label] of [['legacy-studio','Legacy coloured studio'],...Object.entries(ENVIRONMENTS).map(([k,v])=>[k,v.label])])add('lighting-'+type,selectEnvironment(selectMaterial(base,'chrome'),type),label+' / Chrome');
 for(const mode of ['lit','clay','wireframe','normals'])add('mode-'+mode,selectMode(selectMaterial(base,'titanium'),mode),'Titanium / '+mode);
 for(const type of ['solid','gradient','environment','transparent'])add('background-'+type,selectBackground(selectMaterial(base,'glass'),type),'Clear glass / '+type);
 add('recipe-brushed',appearanceRecipe(base,'brushed-aluminium'),'Brushed aluminium / combined recipe');
 return result;
}
