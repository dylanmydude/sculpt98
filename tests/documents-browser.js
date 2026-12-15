import {mountEditor} from '../src/editor/editor.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {serializeConfiguration,cloneConfiguration} from '../src/configuration/schema.js';
import {STORAGE_KEY,RECOVERY_KEY,parseLibrary} from '../src/editor/storage.js';
const report={browser:navigator.userAgent,checks:[]},results=document.getElementById('results'),resources=[];
const assert=(condition,message)=>{if(!condition)throw new Error(message);};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const equal=(a,b,message)=>assert(JSON.stringify(canonical(a))===JSON.stringify(canonical(b)),message);
const tick=()=>new Promise(resolve=>setTimeout(resolve,20));
const record=(name,details)=>{report.checks.push({name,pass:true,details});results.textContent=JSON.stringify(report,null,2);};
const data=new Map();let quota=false;
const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>{if(quota)throw new Error('QuotaExceededError');data.set(key,value);},removeItem:key=>data.delete(key)};
try{
 const html=(await(await fetch('../index.html')).text()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace(/<script type="module" src="[^"]+"><\/script>/,'');
 async function fixture(store=storage){
  const iframe=document.createElement('iframe'),loaded=new Promise(resolve=>iframe.onload=resolve);iframe.title='M2 editor fixture';iframe.srcdoc=html;document.getElementById('fixtures').append(iframe);await loaded;
  const page=iframe.contentDocument,win=iframe.contentWindow,queue=new Map();let id=0,now=0;
  const reduced=new win.EventTarget();reduced.matches=false;
  const editor=mountEditor(page,{storage:store,reducedMotion:reduced,requestFrame:fn=>{queue.set(++id,fn);return id;},cancelFrame:id=>queue.delete(id)});
  const flush=(max=150)=>{for(let i=0;queue.size&&i<max;i++){const callbacks=[...queue.values()];queue.clear();now+=16.667;for(const fn of callbacks)fn(now);}};
  const $=id=>page.getElementById(id),event=(id,type,options={})=>$(id).dispatchEvent(type.startsWith('key')?new win.KeyboardEvent(type,{bubbles:true,cancelable:true,...options}):new win.Event(type,{bubbles:true,cancelable:true}));
  const set=(id,value,type='change')=>{$(id).value=value;event(id,type);};
  const click=id=>$(id).click();
  // The close event runs on a later animation frame, which may exceed a timer tick.
  const confirm=accept=>new Promise(resolve=>{
    $('confirm-dialog').addEventListener('close',resolve,{once:true});
    if(accept)click('confirm-action');else $('confirm-dialog').close('cancel');
  });
  async function importText(text){const transfer=new win.DataTransfer();transfer.items.add(new win.File([text],'study.json',{type:'application/json'}));$('configuration-file').files=transfer.files;event('configuration-file','change');await tick();flush();}
  const dispose=()=>{editor.dispose();iframe.remove();};resources.push({dispose});await tick();flush();assert(!editor.diagnostics.disposed,'Fixture renderer available');
  return {editor,page,win,$,event,set,click,accept:()=>confirm(true),cancel:()=>confirm(false),flush,importText,dispose,reduced};
 }
 let f=await fixture();let {editor,$,set,event,click,flush}=f;
 editor.documents.flush();const initial=serializeConfiguration(editor.state.document),saved=data.get(STORAGE_KEY);
 event('pinch','pointerdown');set('pinch','.3','input');set('pinch','.4','input');editor.documents.flush();assert(data.get(STORAGE_KEY)===saved,'Preview never saved');assert(editor.state.history.undo===0,'No gesture history until commit');event('pinch','change');editor.documents.flush();assert(editor.state.history.undo===1,'One slider gesture entry');assert(parseLibrary(data.get(STORAGE_KEY)).document.sculpture.generator.params.pinch===.4,'Committed gesture saved');
 click('undo');equal(serializeConfiguration(editor.state.document),initial,'Undo restores complete before document');click('redo');assert(editor.state.document.sculpture.generator.params.pinch===.4,'Redo');
 event('pinch','pointerdown');set('pinch','.7','input');event('pinch','keydown',{key:'Escape'});assert(editor.state.document.sculpture.generator.params.pinch===.4,'Escape cancels slider');assert(editor.state.history.undo===1,'Cancel does not append');
 event('pinch','pointerdown');set('pinch','.8','input');event('pinch','pointercancel');assert(editor.state.document.sculpture.generator.params.pinch===.4,'Pointer cancellation');
 event('scene','keydown',{key:'z',ctrlKey:true});assert(editor.state.document.sculpture.generator.params.pinch===.12,'Ctrl+Z');event('scene','keydown',{key:'z',ctrlKey:true,shiftKey:true});assert(editor.state.document.sculpture.generator.params.pinch===.4,'Ctrl+Shift+Z');
 event('pinch-number','keydown',{key:'z',ctrlKey:true});assert(editor.state.document.sculpture.generator.params.pinch===.4,'Text input keeps native undo');
 click('undo');set('pinch-number','.2');assert(editor.state.history.redo===0,'Branch clears redo');
 set('pinch-number','.22','input');event('pinch-number','keydown',{key:'Enter'});assert(editor.state.document.sculpture.generator.params.pinch===.22,'Numeric Enter commit');set('pinch-number','.24','input');event('pinch-number','blur');assert(editor.state.document.sculpture.generator.params.pinch===.24,'Numeric blur commit');
 record('Transactional sliders, cancellation, undo/redo shortcuts, numeric Enter/blur, text-input isolation and branch replacement');
 click('preset-manager');set('preset-name','<img src=x onerror=alert(1)>');click('preset-create');assert(editor.documents.presets.length===1,'Create preset');assert(!$('custom-presets').querySelector('img'),'Names rendered as text');
 const presetDoc=cloneConfiguration(editor.documents.presets[0].document);set('preset-name','Duplicate');click('preset-duplicate');assert(editor.documents.presets.length===2,'Duplicate');set('preset-name','Renamed');click('preset-rename');assert(editor.documents.presets[1].name==='Renamed','Rename');
 click('preset-delete');await f.cancel();assert(editor.documents.presets.length===2,'Cancel deletion');click('preset-delete');await f.accept();assert(editor.documents.presets.length===1,'Confirm deletion');
 $('presets-dialog').close();set('pinch-number','.9');click('preset-manager');set('custom-presets',editor.documents.presets[0].id);click('preset-load');equal(editor.state.document,presetDoc,'Full preset load');click('undo');assert(editor.state.document.sculpture.generator.params.pinch===.9,'Preset load is one undo step');click('redo');
 record('Custom preset create/name/load/duplicate/rename/delete, confirmation and escaped metadata');
 const beforeRandom=cloneConfiguration(editor.state.document);click('random-dialog-open');set('random-seed','0');set('random-scope','geometry');$('random-form').requestSubmit();const geometry=cloneConfiguration(editor.state.document);equal(geometry.sculpture.material,beforeRandom.sculpture.material,'Geometry preserves appearance');$('random-form').requestSubmit();equal(editor.state.document,geometry,'Repeat seed is reproducible');
 set('random-scope','appearance');$('random-form').requestSubmit();equal(editor.state.document.sculpture.generator,geometry.sculpture.generator,'Appearance preserves geometry');const composed=cloneConfiguration(editor.state.document);set('random-scope','complete');$('random-form').requestSubmit();equal(editor.state.document,composed,'Independent scopes compose');
 set('random-seed','4294967295');click('seed-apply');assert(editor.state.document.random.seed===4294967295,'Maximum seed');set('random-seed','-1');click('seed-apply');assert($('random-message').textContent.includes('Seed must'),'Invalid seed feedback');$('random-dialog').close();
 record('Editable seed bounds, deterministic geometry/appearance/complete scopes and independent composition');
 const beforeImport=serializeConfiguration(editor.state.document),historyBefore=editor.state.history.undo;
 for(const invalid of ['{bad',JSON.stringify({...editor.state.document,schemaVersion:'99.0.0'}),JSON.stringify({...editor.state.document,random:{algorithm:'other',seed:1}})]){await f.importText(invalid);equal(serializeConfiguration(editor.state.document),beforeImport,'Bad import preserves scene');assert(editor.state.history.undo===historyBefore,'Bad import preserves history');assert($('status').textContent.includes('/'),'Path-specific import feedback');}
 const imported=createDefaultConfiguration('orbit');imported.random.seed=63;imported.render.quality.antialias=false;imported.render.quality.samples=0;imported.camera.framing='fixed';imported.camera.position=[1,2,10];
 const old=editor.session;await f.importText(serializeConfiguration(imported));equal(editor.state.document,imported,'Valid complete import');assert(editor.session!==old&&old.diagnostics.disposed,'Context settings reconstruct session and release prior GPU resources');flush();equal(editor.session.camera.position.toArray(),[1,2,10],'Imported camera');click('undo');flush();equal(serializeConfiguration(editor.state.document),beforeImport,'Undo imported renderer options');click('redo');flush();equal(editor.state.document,imported,'Redo imported renderer options');
 let exported=null;const originalClick=f.win.HTMLAnchorElement.prototype.click;f.win.HTMLAnchorElement.prototype.click=function(){exported={url:this.href,name:this.download};};click('export-json');assert(exported?.name==='sculpt98.json','JSON export requested');equal(await(await fetch(exported.url)).text(),serializeConfiguration(imported),'Export exactly reconstructable');f.win.HTMLAnchorElement.prototype.click=originalClick;
 record('Invalid/incompatible imports preserve document/history, valid full import, context reconstruction, undo and canonical JSON download');
 editor.documents.flush();const restored=serializeConfiguration(editor.state.document),library=editor.documents.presets;f.dispose();f=await fixture();({editor,$,set,event,click,flush}=f);equal(serializeConfiguration(editor.state.document),restored,'Fresh browsing document restores last valid sculpture');equal(editor.documents.presets,library,'Preset library restored');assert(editor.state.history.undo===0,'History is transient');assert(!$('static').checked,'Static preview is transient');
 const motion=cloneConfiguration(editor.state.document);f.reduced.matches=true;f.reduced.dispatchEvent(new f.win.Event('change'));flush();equal(editor.state.document,motion,'Reduced-motion policy never persists');assert(!$('motion').checked&&$('motion').disabled,'Effective reduced motion shown');
 record('Fresh document restoration, preset persistence and exclusion of history/static mode/OS motion policy');
 quota=true;set('pinch-number','.25');editor.documents.flush();assert(editor.documents.status.includes('Save failed'),'Quota feedback');assert(editor.state.document.sculpture.generator.params.pinch===.25,'In-memory work survives quota');quota=false;click('storage-manager');click('storage-retry');assert(editor.documents.status==='Saved locally','Retry after quota');$('storage-dialog').close();
 const other=await fixture();set('pinch-number','.35');editor.documents.flush();other.set('pinch-number','.55');other.editor.documents.flush();assert(other.editor.documents.status.includes('Another tab'),'Concurrent writer detected before overwriting');assert(parseLibrary(data.get(STORAGE_KEY)).document.sculpture.generator.params.pinch===.35,'Remote data untouched');
 other.click('storage-manager');other.click('storage-keep');await other.accept();assert(parseLibrary(data.get(STORAGE_KEY)).document.sculpture.generator.params.pinch===.55,'Explicit keep local');
 f.win.dispatchEvent(new f.win.StorageEvent('storage',{key:STORAGE_KEY,newValue:data.get(STORAGE_KEY)}));assert(editor.documents.status.includes('Saving paused'),'Storage event pauses autosave');click('storage-manager');click('storage-reload');await f.accept();assert(editor.state.document.sculpture.generator.params.pinch===.55,'Explicit reload remote');assert(editor.state.history.undo===0,'Remote reload clears history');$('storage-dialog').close();other.dispose();
 record('Quota failure/retry, pre-write conflict checks, storage event pause and explicit keep/reload resolution');
 data.set('unrelated','keep');click('factory-reset');await f.cancel();assert(editor.documents.presets.length===1,'Reset cancellation');click('factory-reset');await f.accept();equal(editor.state.document,createDefaultConfiguration(),'Factory defaults');assert(editor.documents.presets.length===0&&editor.state.history.undo===0,'Factory clears presets/history');assert(data.get('unrelated')==='keep','Reset preserves unrelated storage');
 record('Factory reset confirmation, defaults/history/preset clearing and unrelated-key preservation');
 f.dispose();data.set(STORAGE_KEY,'{damaged');data.set(RECOVERY_KEY,JSON.stringify({format:'ribbon-sculpture-local',storageVersion:1,revision:'recovery',document:imported,presets:[]}));f=await fixture();equal(f.editor.state.document,imported,'Last-known-valid recovery');assert(f.editor.documents.status.includes('Recovered'),'Recovery feedback');f.editor.documents.flush();assert(data.get(STORAGE_KEY)==='{damaged','Damaged original not overwritten');f.dispose();
 const unavailable=await fixture(null);assert(unavailable.editor.documents.status.includes('unavailable'),'Disabled storage visible');unavailable.set('pinch-number','.5');assert(unavailable.editor.state.document.sculpture.generator.params.pinch===.5,'Disabled storage editing remains available');unavailable.dispose();
 record('Corrupted primary recovery without destroying original, unavailable-storage editing');
 const responsive=await fixture(storage);const sizes=[];
 for(const width of [390,768,1280]){
  responsive.page.defaultView.frameElement.style.width=width+'px';await tick();responsive.flush();
  assert(responsive.page.documentElement.scrollWidth<=responsive.win.innerWidth,'No horizontal overflow at '+width);
  for(const [open,dialog,close] of [['preset-manager','presets-dialog','Close custom presets'],['random-dialog-open','random-dialog','Close randomisation'],['storage-manager','storage-dialog','Close local storage']]){
   responsive.click(open);const element=responsive.$(dialog),box=element.getBoundingClientRect();assert(box.left>=0&&box.right<=responsive.win.innerWidth,'Dialog fits '+width);assert(element.contains(responsive.page.activeElement),'Modal focus enters dialog');element.close();
  }
  sizes.push({width:responsive.win.innerWidth,content:responsive.page.documentElement.scrollWidth});
 }
 record('390/768/1280 layouts, all document dialogs fit, labelled native modal focus',sizes);
 responsive.$('scene').dispatchEvent(new responsive.win.Event('webglcontextlost',{cancelable:true}));let recoveryDownload=false;responsive.win.HTMLAnchorElement.prototype.click=function(){recoveryDownload=this.download==='sculpt98.json';};responsive.click('export-json');assert(recoveryDownload,'JSON recovery remains available after graphics context loss');responsive.dispose();record('Configuration recovery download remains available after graphics context loss');

 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}finally{for(const resource of resources)resource.dispose();results.textContent=JSON.stringify(report,null,2);}
