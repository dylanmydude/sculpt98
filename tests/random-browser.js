import {mountEditor} from '../src/editor/editor.js';
import {parseLibrary,STORAGE_KEY} from '../src/editor/storage.js';
import {serializeConfiguration} from '../src/configuration/schema.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {domains,randomiseAll} from '../src/random/studio.js';
import {CODE_TARGETS,createExportSnapshot,inspectExport} from '../src/exports/job.js';
import {exportCode,loadCatalog} from '../src/exports/code.js';
import {exportMesh} from '../src/exports/mesh.js';
import {exportPNG} from '../src/exports/png.js';
import {exportVideo} from '../src/exports/video.js';
import {codecs,supportsVideo} from '../src/exports/video-plan.js';

const results=document.getElementById('results'),checks=[],data=new Map();
const storage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
const record=name=>{checks.push(name);results.textContent=checks.join('\n');};
const assert=(condition,message)=>{if(!condition)throw new Error(message);};
const same=(a,b)=>serializeConfiguration(a)===serializeConfiguration(b);
const base=createDefaultConfiguration();
const html=(await(await fetch('../index.html')).text()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace(/<script type="module" src="[^"]+"><\/script>/,'');
async function fixture(){
  const frame=document.createElement('iframe'),loaded=new Promise(resolve=>frame.onload=resolve);
  frame.title='Isolated preview';frame.style.cssText='border:0;width:1280px;height:740px';
  frame.srcdoc=html;document.body.append(frame);await loaded;
  const page=frame.contentDocument,win=frame.contentWindow,$=id=>page.getElementById(id);
  const reduced=new win.EventTarget();reduced.matches=true;
  const editor=mountEditor(page,{storage,reducedMotion:reduced,workers:false});
  assert(!editor.diagnostics.disposed,'WebGL required');
  const click=id=>$(id).click(),tick=()=>new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>resolve())));
  const change=(id,type='change')=>$(id).dispatchEvent(new win.Event(type,{bubbles:true}));
  function replay(value){
    $('studio-seed').value=value;change('studio-seed','input');$('studio-replay').requestSubmit();
  }
  return {frame,page,win,$,reduced,editor,click,tick,replay,change,dispose(){editor.dispose();frame.remove();}};
}

async function exportsFor(sample){
  const text=serializeConfiguration(sample);
  function verify(result,id){
    assert(result.blob.size>0&&result.files['configuration.json']===text,id+' lost snapshot');
    record(id+' '+result.blob.size+' bytes');
  }
  const catalog=await loadCatalog();
  for(const target of CODE_TARGETS)verify(await exportCode(createExportSnapshot(sample,{target}),{catalog}),target);
  for(const target of ['glb','gltf']){
    const report=inspectExport(createExportSnapshot(sample,{target}));
    assert(!report.allowed,'Strict fidelity');
    const acceptedLosses=report.losses.map(e=>e.id);
    verify(await exportMesh(createExportSnapshot(sample,{target,policy:'approximate',acceptedLosses})),target);
  }
  verify(await exportPNG(createExportSnapshot(sample,{target:'png',width:512,height:512})), 'png');
  let blocked=false;
  try{createExportSnapshot(randomiseAll(base,247),{target:'video'});}catch(error){blocked=/opaque/.test(error.message);}
  assert(blocked,'Transparent video rejected');
  for(const codec of Object.keys(codecs)){
    const options={target:'video',codec,width:320,height:180,fps:24,bitrate:850000,duration:1};
    if(await supportsVideo(options))verify(await exportVideo(createExportSnapshot(sample,options)),codec);
    else record(codec+' unavailable');
  }
}

let f;
try{
  f=await fixture();
  const {frame,page,win,$,reduced,editor,click,tick,replay,change}=f;
  const doc=()=>editor.state.document;
  for(const width of [320,390,768,1024,1280]){
    frame.style.width=width+'px';await tick();
    const toggle=$('toggle-locks');
    if(toggle.offsetWidth)click('toggle-locks');
    const tools=page.querySelector('.random-tools');
    assert(tools.scrollWidth<=tools.clientWidth+1,'Toolbar width '+width);
    assert($('randomise-all').offsetWidth&&$('studio-seed').offsetWidth,'Visible controls '+width);
    for(const key of domains){
      const label=$('lock-'+key).labels[0],box=label.getBoundingClientRect();
      assert(box.width&&box.left>=0&&box.right<=width,'Visible '+key+' '+width);
    }
    if(toggle.offsetWidth)click('toggle-locks');
  }
  record('Toolbar and 7 lock labels at 320, 390, 768, 1024, 1280');
  const initial=doc();
  click('randomise-all');const one=doc();
  assert(one.random.seed!==initial.random.seed&&same(one,randomiseAll(base,one.random.seed)),'Fresh replayable seed');
  click('randomise-all');const two=doc();
  assert(two.random.seed!==one.random.seed&&editor.state.history.undo===2,'New seed and single undo');
  click('undo');assert(same(doc(),one)&&+$('studio-seed').value===one.random.seed,'Undo');
  click('redo');assert(same(doc(),two)&&+$('studio-seed').value===two.random.seed,'Redo');
  replay('4294967296');
  assert($('studio-seed').getAttribute('aria-invalid')==='true'&&same(doc(),two)&&editor.state.history.undo===2,'Invalid seed');
  replay(one.random.seed);assert(same(doc(),one),'Replay first seed');
  record('Fresh seeds, undo/redo, invalid seed, replay');
  for(let seed=247;seed<=282;seed++){
    replay(seed);await tick();
    const expected=randomiseAll(base,seed);
    assert(same(doc(),expected)&&same(editor.session.sculpture.document,expected),'Editor and runtime seed '+seed+' '+$('status').textContent);
    assert(!editor.timeline.clock.playing&&editor.timeline.clock.time===0,'Reduced motion');
  }
  record('36 editor and runtime reconstructions, reduced motion');
  reduced.matches=false;reduced.dispatchEvent(new win.Event('change'));
  replay(265);assert(editor.timeline.clock.playing,'Autoplay');
  const sample=doc(),undo=editor.state.history.undo;
  editor.timeline.seek(2);replay(265);
  assert(editor.timeline.clock.time===0&&editor.timeline.clock.playing&&editor.state.history.undo===undo,'Repeat replay');
  click('lock-animation');
  assert($('lock-material').disabled&&$('lock-material').checked,'Animation binding');
  for(const domain of domains.slice(0,-1))if(!$('lock-'+domain).disabled)click('lock-'+domain);
  click('randomise-all');
  assert(same(doc(),randomiseAll(sample,doc().random.seed,domains)),'All locked');
  click('lock-animation');assert(!$('lock-material').disabled&&!$('lock-material').checked,'Released auto-lock');
  for(const domain of domains)if($('lock-'+domain).checked)click('lock-'+domain);
  replay(265);assert(same(doc(),sample),'Restored sample');
  record('Autoplay, locks, animation dependency and unlock');
  click('preset-manager');$('preset-name').value='Seeded sculpture';click('preset-create');$('presets-dialog').close();
  const saved=structuredClone(sample);saved.metadata.name='Seeded sculpture';
  replay(252);click('preset-manager');$('custom-presets').selectedIndex=0;change('custom-presets');click('preset-load');
  assert(same(doc(),saved),'Load generated preset');
  click('lock-background');editor.documents.flush();assert(same(parseLibrary(data.get(STORAGE_KEY)).document,saved),'Local save');
  f.dispose();f=await fixture();
  assert(same(f.editor.state.document,saved)&&f.$('studio-seed').value==='265'&&!f.$('lock-background').checked,'Restored document, transient locks');
  assert(same(f.editor.documents.presets[0].document,saved),'Restored preset');
  assert(!f.$('timeline').open,'Collapsed generated clip after reload');
  record('Custom preset, autosave, remount, transient locks');
  f.dispose();f=null;
  await exportsFor(sample);
  record('PASS');
}catch(error){record('FAIL '+error.message+'\n'+error.stack);throw error;}
finally{f?.dispose();}
