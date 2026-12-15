import {cloneConfiguration,parseConfiguration,serializeConfiguration} from '../configuration/schema.js';
import {createDefaultConfiguration} from '../configuration/legacy.js';
import {MAX_DOCUMENT_BYTES} from '../configuration/definition.js';
import {randomizeConfiguration,validateSeed} from '../random/seed.js';
import {mountRandomiser} from './randomiser.js';
import {createLocalStore,presetName,MAX_PRESETS,STORAGE_KEY,RECOVERY_KEY} from './storage.js';

/** Local editor services. Nothing in this module is required by the sculpture runtime. */
export function mountDocuments(page,state,{listen,beforeAction=()=>{},restored=()=>{},storage,persistence=true}={}){
  const win=page.defaultView,$=id=>page.getElementById(id);
  if(storage===undefined&&persistence)try{storage=win.localStorage;}catch{storage=null;}
  const store=createLocalStore(storage,{id:()=>win.crypto.randomUUID()});
  let presets=[],timer=0,disposed=false,pending=false,confirmAction=null,importGeneration=0,saveMessage='Local saving disabled for this test';
  const urls=new Set();
  function message(text){saveMessage=text;$('save-status').textContent=text;$('storage-message').textContent=text;}
  function error(error,target='status'){$(target).textContent=error.message;}
  function guard(fn,target){return (...args)=>{try{return fn(...args);}catch(e){error(e,target);}};}
  function closeMenus(){for(const menu of page.querySelectorAll('.menu'))menu.open=false;}
  function open(id){beforeAction();state.commit();closeMenus();$(id).showModal();}
  function confirm(text,action){confirmAction=action;$('confirm-message').textContent=text;$('confirm-dialog').returnValue='cancel';open('confirm-dialog');}
  function flush(){win.clearTimeout(timer);timer=0;if(disposed||!persistence||!pending||state.inTransaction)return;const result=store.save(state.document,presets);message(result.message);if(result.ok)pending=false;}
  function schedule(){pending=true;if(!persistence)return;if(store.blocked){message('Saving paused. Open File → Local storage to resolve or export JSON.');return;}message('Unsaved changes…');win.clearTimeout(timer);timer=win.setTimeout(flush,300);}
  function history(){const h=state.history;$('undo').disabled=!h.undo&&!state.inTransaction;$('redo').disabled=!h.redo;$('undo').textContent=`Undo${h.undoLabel?' '+h.undoLabel:''} · Ctrl+Z`;$('redo').textContent=`Redo${h.redoLabel?' '+h.redoLabel:''} · Ctrl+Shift+Z`;}
  function refreshPresets(selected=$('custom-presets').value){
    $('custom-presets').replaceChildren();for(const preset of presets){const option=page.createElement('option');option.value=preset.id;option.textContent=preset.name;$('custom-presets').append(option);}
    $('custom-presets').value=selected;
    for(const id of ['preset-load','preset-rename','preset-duplicate','preset-delete'])$(id).disabled=!presets.some(p=>p.id===$('custom-presets').value);
    $('preset-create').disabled=presets.length>=MAX_PRESETS;$('preset-duplicate').disabled||=presets.length>=MAX_PRESETS;
  }
  function selected(){const p=presets.find(p=>p.id===$('custom-presets').value);if(!p)throw new Error('Select a saved preset.');return p;}
  function apply(document,label){
    beforeAction();state.commit();
    const previous=state.document;
    state.replace(document,label);
    // Identical replays have no revision or history event to reset the clock.
    restored({restart:label==='Randomise All'&&state.document===previous});
  }
  function download(text,name,type='application/json'){
    const url=win.URL.createObjectURL(new win.Blob([text],{type}));urls.add(url);const anchor=page.createElement('a');anchor.href=url;anchor.download=name;page.body.append(anchor);anchor.click();anchor.remove();win.setTimeout(()=>{win.URL.revokeObjectURL(url);urls.delete(url);},1000);
  }
  function loadSaved(initial=false){
    const loaded=initial?store.load():store.reload();
    if(loaded.value){beforeAction();state.reset(loaded.value.document);presets=loaded.value.presets;restored();pending=false;}
    else if(!initial&&!loaded.blocked){beforeAction();state.reset(createDefaultConfiguration());presets=[];restored();pending=false;}
    message(loaded.status);refreshPresets();history();if(initial&&!loaded.value&&!loaded.blocked)schedule();
  }
  // Restoration precedes the renderer's first construction. A bad save never enters state.
  if(persistence)loadSaved(true);else message(saveMessage);
  const unsubscribe=state.subscribeEvents((next,previous,event)=>{history();if(event.committed||event.kind==='settled'&&pending)schedule();});
  listen($('undo'),'click',guard(()=>{beforeAction();state.undo();restored();}));
  listen($('redo'),'click',guard(()=>{beforeAction();state.redo();restored();}));
  listen(page,'keydown',event=>{
    if(event.defaultPrevented||page.querySelector('dialog[open]'))return;
    if(event.key==='Escape'&&state.inTransaction){event.preventDefault();state.cancel();restored();return;}
    if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
    // Text inputs keep their native edit history; viewport and sliders use document history.
    const target=event.target;if(target.isContentEditable||target.matches('textarea,input:not([type=range]):not([type=checkbox]):not([type=button])'))return;
    const key=event.key.toLowerCase();if(key!=='z'&&key!=='y')return;event.preventDefault();beforeAction();if(key==='y'||event.shiftKey)state.redo();else state.undo();restored();
  });
  listen($('export-json'),'click',guard(()=>{beforeAction();state.commit();download(serializeConfiguration(state.document),'sculpt98.json');$('status').textContent='Configuration JSON download requested.';}));
  listen($('import-json'),'click',guard(()=>{beforeAction();state.commit();closeMenus();$('configuration-file').click();}));
  listen($('configuration-file'),'change',async()=>{
    const file=$('configuration-file').files[0],generation=++importGeneration,revision=state.revision;if(!file)return;
    try{if(file.size>MAX_DOCUMENT_BYTES)throw new Error('Configuration exceeds the 1 MiB limit.');const text=await file.text();if(disposed||generation!==importGeneration)return;const next=parseConfiguration(text);if(revision!==state.revision)throw new Error('The sculpture changed while the file was opening. Open the file again to replace it.');apply(next,'Import');$('status').textContent='Configuration opened successfully.';}
    catch(e){if(!disposed)error(e);}finally{if(!disposed)$('configuration-file').value='';}
  });
  listen($('preset-manager'),'click',guard(()=>{refreshPresets();$('preset-message').textContent='';$('preset-name').value=state.document.metadata.name;open('presets-dialog');}));
  listen($('custom-presets'),'change',()=>{refreshPresets();$('preset-name').value=selected().name;});
  function createPreset(document,name){if(presets.length>=MAX_PRESETS)throw new Error('The local library is limited to 100 presets.');name=presetName(name);const saved=cloneConfiguration(document);saved.metadata.name=name;const record={id:win.crypto.randomUUID(),name,document:saved};presets=[...presets,record];refreshPresets(record.id);schedule();$('preset-message').textContent='Preset added to this tab’s library. See the save status below.';}
  listen($('preset-create'),'click',guard(()=>createPreset(state.document,$('preset-name').value),'preset-message'));
  listen($('preset-load'),'click',guard(()=>{apply(selected().document,'Load preset');$('presets-dialog').close();$('status').textContent='Custom preset loaded.';},'preset-message'));
  listen($('preset-duplicate'),'click',guard(()=>createPreset(selected().document,$('preset-name').value),'preset-message'));
  listen($('preset-rename'),'click',guard(()=>{const p=selected(),name=presetName($('preset-name').value);presets=presets.map(item=>item===p?{...p,name,document:{...cloneConfiguration(p.document),metadata:{...p.document.metadata,name}}}:item);refreshPresets(p.id);schedule();$('preset-message').textContent='Preset renamed.';},'preset-message'));
  listen($('preset-delete'),'click',guard(()=>{const id=selected().id;confirm(`Delete “${selected().name}” from this browser’s preset library? This cannot be undone.`,()=>{presets=presets.filter(p=>p.id!==id);refreshPresets();schedule();$('preset-message').textContent='Preset deleted.';});},'preset-message'));
  const unmountRandomiser=mountRandomiser(page,state,{listen,apply});
  listen($('random-dialog-open'),'click',guard(()=>{$('random-seed').value=state.document.random.seed;$('random-message').textContent='';open('random-dialog');}));
  function seed(){if($('random-seed').value.trim()==='')throw new Error('Enter a seed.');return validateSeed(Number($('random-seed').value));}
  listen($('seed-apply'),'click',guard(()=>{const value=seed();state.edit(d=>{d.random.seed=value;},'Set seed');$('random-message').textContent='Seed updated. Geometry and appearance are unchanged.';},'random-message'));
  listen($('random-form'),'submit',event=>{event.preventDefault();guard(()=>{apply(randomizeConfiguration(state.document,$('random-scope').value,seed()),'Randomise');$('random-message').textContent='Randomised. Repeating this seed and scope reproduces the same values.';},'random-message')();});
  listen($('storage-manager'),'click',()=>open('storage-dialog'));
  listen($('storage-reload'),'click',()=>confirm('Replace this tab’s work with the saved library and clear undo history?',()=>loadSaved()));
  listen($('storage-keep'),'click',()=>confirm('Replace the saved library with this tab’s document and presets?',()=>{store.keepLocal();schedule();flush();}));
  listen($('storage-retry'),'click',()=>{pending=true;flush();});
  listen($('storage-recovery'),'click',guard(()=>{if(store.recovery===null)throw new Error('No original saved data is available.');download(store.recovery,'sculpt98-recovery.txt','text/plain');},'storage-message'));
  listen($('factory-reset'),'click',()=>confirm('Remove this browser’s Sculpt98 saves, recovery copy and custom presets, reset the sculpture, and clear undo history? Export JSON first if you need a copy. This cannot be undone.',()=>{beforeAction();if(persistence)store.factoryReset();presets=[];state.reset(createDefaultConfiguration());restored();refreshPresets();schedule();flush();$('status').textContent='Factory reset complete.';}));
  listen($('confirm-dialog'),'close',()=>{const action=confirmAction;confirmAction=null;if($('confirm-dialog').returnValue==='confirm')guard(action,'status')();});
  for(const button of page.querySelectorAll('[data-close-dialog]'))listen(button,'click',()=>button.closest('dialog').close('cancel'));
  for(const command of page.querySelectorAll('.menu-popup button:not([data-menu-action])'))listen(command,'click',closeMenus);
  listen(win,'storage',event=>{if(!persistence||![STORAGE_KEY,RECOVERY_KEY,null].includes(event.key)||!store.notice())return;win.clearTimeout(timer);message('Another tab changed local storage. Saving paused: File → Local storage → Reload saved or Keep local.');});
  history();
  return {flush,get presets(){return JSON.parse(JSON.stringify(presets));},get status(){return saveMessage;},
    dispose(){if(disposed)return;if(state.inTransaction)state.cancel();flush();disposed=true;importGeneration++;win.clearTimeout(timer);unsubscribe();unmountRandomiser();for(const url of urls)win.URL.revokeObjectURL(url);urls.clear();for(const dialog of page.querySelectorAll('dialog[open]'))dialog.close('cancel');confirmAction=null;},
  };
}
