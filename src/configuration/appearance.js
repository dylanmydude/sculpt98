import {MATERIALS,FINISHES,ENVIRONMENTS,defaults} from '../appearance/descriptors.js';
import {advancedMaterial} from './definition.js';
import {cloneConfiguration} from './schema.js';
import {createDefaultConfiguration,applyLegacyPreset} from './legacy.js';
export function promoteAppearance(document){const d=cloneConfiguration(document);if(d.schemaVersion<'1.2.0')d.schemaVersion=d.runtimeVersion='1.2.0';return d;}
export function selectMaterial(document,type,preset=0){const d=promoteAppearance(document);if(type==='legacy-film')d.sculpture.material=createDefaultConfiguration().sculpture.material;else{const item=MATERIALS[type],p=item?.presets[preset];if(!p)throw new Error('Unknown material preset');if(advancedMaterial(type))d.schemaVersion=d.runtimeVersion='1.4.0';d.sculpture.material={type,version:1,params:{...defaults(item.params),...p.params}};}return cloneConfiguration(d);}
export function selectFinish(document,type){const item=FINISHES[type];if(!item)throw new Error('Unknown finish');const d=promoteAppearance(document);d.sculpture.finish={type,version:1,params:defaults(item.params)};return cloneConfiguration(d);}
export function selectEnvironment(document,type){const d=promoteAppearance(document);d.lighting=type==='legacy-studio'?createDefaultConfiguration().lighting:{type,version:1,params:defaults(ENVIRONMENTS[type]?.params??{})};return cloneConfiguration(d);}
export function selectBackground(document,type){const d=promoteAppearance(document);d.background=type==='solid'?{type,color:'#070810'}:type==='gradient'?{type,top:'#424b60',bottom:'#090c14'}:{type};return cloneConfiguration(d);}
export function selectMode(document,mode){const d=promoteAppearance(document);d.render.mode=mode;return cloneConfiguration(d);}
// Explicit compound recipes, separate from optical-only material selection.
export function appearanceRecipe(document,id){if(id==='brushed-aluminium')return selectFinish(selectMaterial(document,'aluminium'),'brushed');if(['oil','pearl','neutral'].includes(id)){const d=promoteAppearance(document),legacy=createDefaultConfiguration();d.sculpture.material=legacy.sculpture.material;d.sculpture.finish=legacy.sculpture.finish;d.lighting=legacy.lighting;d.background=legacy.background;d.render.mode='lit';d.render.exposure=1;return applyLegacyPreset(d,'material',id);}throw new Error('Unknown appearance recipe');}
