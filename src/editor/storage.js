import {cloneConfiguration} from '../configuration/schema.js';

export const STORAGE_KEY='ribbon-sculpture:local:v1',RECOVERY_KEY=STORAGE_KEY+':recovery';
export const MAX_STORAGE_BYTES=2*1024*1024,MAX_PRESETS=100;
const bytes=text=>new TextEncoder().encode(text).length;
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
export function presetName(name){if(typeof name!=='string'||!name.trim()||[...name.trim()].length>80)throw new Error('Preset name must contain 1–80 characters.');return name.trim();}
export function parseLibrary(text){
  if(typeof text!=='string'||bytes(text)>MAX_STORAGE_BYTES)throw new Error('Local save exceeds the 2 MiB storage budget.');
  let value;try{value=JSON.parse(text);}catch{throw new Error('Local save contains invalid JSON.');}
  if(!exact(value,['format','storageVersion','revision','document','presets'])||value.format!=='ribbon-sculpture-local'||value.storageVersion!==1)throw new Error('Unsupported local storage format.');
  if(typeof value.revision!=='string'||value.revision.length>100||!value.revision)throw new Error('Invalid local save revision.');
  value.document=cloneConfiguration(value.document);
  if(!Array.isArray(value.presets)||value.presets.length>MAX_PRESETS)throw new Error('Local preset limit is 100.');
  const ids=new Set();
  for(const record of value.presets){
    if(!exact(record,['id','name','document'])||typeof record.id!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(record.id)||ids.has(record.id))throw new Error('Invalid or duplicate preset record.');
    ids.add(record.id);record.name=presetName(record.name);record.document=cloneConfiguration(record.document);
  }
  return value;
}
export function createLocalStore(storage,{id=()=>crypto.randomUUID()}={}){
  let expected=null,blocked=false,recoveryText=null;
  function read(key){if(!storage)throw new Error('Browser storage is unavailable.');return storage.getItem(key);}
  return {
    load(){
      try{
        expected=read(STORAGE_KEY);
        if(expected!==null){try{return {value:parseLibrary(expected),status:'Saved locally'};}catch(error){blocked=true;recoveryText=expected;const recovery=read(RECOVERY_KEY);if(recovery!==null){try{return {value:parseLibrary(recovery),status:'Recovered previous save; damaged data retained. Choose Keep local to resume saving.',blocked:true};}catch{}}return {value:null,status:`${error.message} Original data retained; export it for recovery or choose Keep local.`,blocked:true};}}
        const recovery=read(RECOVERY_KEY);
        if(recovery!==null){blocked=true;recoveryText=recovery;try{return {value:parseLibrary(recovery),status:'Recovered previous save; primary save is missing. Choose Keep local to resume saving.',blocked:true};}catch{return {value:null,status:'Recovery data is invalid. Original data retained; export it or choose Keep local.',blocked:true};}}
        return {value:null,status:'Ready to save locally'};
      }catch(error){blocked=true;return {value:null,status:`${error.message} Work stays in memory; export JSON.`,blocked:true};}
    },
    save(document,presets){
      if(blocked)return {ok:false,blocked:true,message:'Saving paused. Resolve local storage or export JSON.'};
      try{
        const actual=read(STORAGE_KEY);if(actual!==expected){blocked=true;return {ok:false,conflict:true,message:'Another tab changed this library. Choose Reload saved or Keep local.'};}
        const text=JSON.stringify({format:'ribbon-sculpture-local',storageVersion:1,revision:id(),document,presets});parseLibrary(text);
        // Preserve the previous validated save before replacing the primary record.
        if(expected!==null){let valid=false;try{parseLibrary(expected);valid=true;}catch{}if(valid)storage.setItem(RECOVERY_KEY,expected);}
        storage.setItem(STORAGE_KEY,text);expected=text;return {ok:true,message:'Saved locally'};
      }catch(error){return {ok:false,message:`Save failed: ${error.message} Work stays in memory; export JSON.`};}
    },
    notice(){try{if(read(STORAGE_KEY)===expected)return false;}catch{}blocked=true;return true;},
    keepLocal(){expected=read(STORAGE_KEY);if(expected!==null){try{parseLibrary(expected);}catch{recoveryText=expected;}}blocked=false;},
    reload(){blocked=false;return this.load();},
    factoryReset(){if(!storage)throw new Error('Browser storage is unavailable.');storage.removeItem(STORAGE_KEY);storage.removeItem(RECOVERY_KEY);expected=null;blocked=false;recoveryText=null;},
    get recovery(){return recoveryText??expected;},
    get blocked(){return blocked;},
  };
}
