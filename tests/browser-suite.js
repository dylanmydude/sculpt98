import {createDefaultConfiguration,applyLegacyPreset,legacySettings} from '../src/configuration/legacy.js';
import {cloneConfiguration,serializeConfiguration} from '../src/configuration/schema.js';
import {createRenderSession} from '../src/runtime/renderer.js';
import {mountEditor} from '../src/editor/editor.js';
import {CONTROLS,SHAPE_PRESETS,MATERIAL_PRESETS} from '../src/settings.js';
import {legacyReference} from './legacy-reference.js';
const results=document.getElementById('results'),report={browser:navigator.userAgent,checks:[],metrics:{}},resources=[];
function record(name,details){report.checks.push({name,pass:true,details});results.textContent=JSON.stringify(report,null,2);}
function assert(value,message){if(!value)throw new Error(message);}
const equal=(a,b,message)=>assert(JSON.stringify(a)===JSON.stringify(b),message+`: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
function pixels(canvas){const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;const ctx=copy.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0);return ctx.getImageData(0,0,copy.width,copy.height).data;}
try{
  const a=document.createElement('canvas'),b=document.createElement('canvas');document.getElementById('renders').append(a,b);
  const runtime=createRenderSession({canvas:a,configuration:createDefaultConfiguration()}),reference=legacyReference(b);resources.push(runtime,reference);runtime.resize(256,256,1);
  const gl=runtime.renderer.getContext(),debug=gl.getExtension('WEBGL_debug_renderer_info');report.metrics.gpu=debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
  let comparisons=0,maxDelta=0,differentChannels=0;
  for(const variation of ['aperture','petal','orbit'])for(const shape of Object.keys(SHAPE_PRESETS))for(const material of Object.keys(MATERIAL_PRESETS)){
    const config=applyLegacyPreset(applyLegacyPreset(createDefaultConfiguration(variation),'shape',shape),'material',material);
    runtime.update(config);reference.update(legacySettings(config));runtime.draw();const x=pixels(a);reference.draw();const y=pixels(b);
    for(let i=0;i<x.length;i++){const delta=Math.abs(x[i]-y[i]);maxDelta=Math.max(maxDelta,delta);if(delta)differentChannels++;}
    comparisons++;await tick();
  }
  assert(maxDelta<=1,`Visual mismatch: max channel delta ${maxDelta}`);record('36 fixed-view legacy/runtime comparisons',{comparisons,maxDelta,differentChannels,resolution:'256 × 256 RGBA, DPR 1'});
  const config=createDefaultConfiguration();runtime.update(config);reference.update(legacySettings(config));
  // Alternate order to reduce warm-up and temperature bias. Explicit GPU completion is measured separately.
  const renderOld=[],renderNew=[],geometryOld=[],geometryNew=[];
  for(let i=0;i<44;i++){
    for(const [name,session] of i%2?[['new',runtime],['old',reference]]:[['old',reference],['new',runtime]]){
      const start=performance.now();session.draw();session.renderer.getContext().finish();if(i>=8)(name==='old'?renderOld:renderNew).push(performance.now()-start);
    }
    await tick();
  }
  for(let i=0;i<32;i++){
    config.sculpture.generator.params.pinch=i%2?.12:.13;
    for(const name of i%2?['new','old']:['old','new']){const start=performance.now();if(name==='new')runtime.update(config);else reference.update(legacySettings(config));if(i>=8)(name==='old'?geometryOld:geometryNew).push(performance.now()-start);}
    await tick();
  }
  report.metrics.performance={renderWithGpuFinishMs:{baseline:median(renderOld),runtime:median(renderNew)},geometryAndMaterialUpdateMs:{baseline:median(geometryOld),runtime:median(geometryNew)},renderSamples:36,updateSamples:24};
  report.metrics.performance.updateOverheadPercent=(median(geometryNew)/median(geometryOld)-1)*100;
  report.metrics.performance.warning=report.metrics.performance.updateOverheadPercent>10?'Above suggested 10% warning: inspect validation overhead and repeat same-device measurements.':null;
  record('Same-device paired timing baseline (measurement, not a performance gate)',report.metrics.performance);
  runtime.draw();const memory={...runtime.diagnostics.memory},programs=runtime.diagnostics.programs;
  for(let i=0;i<24;i++){config.sculpture.generator.params.pinch=i%2?.12:.13;config.sculpture.material.params.saturation=i%2?2.05:1.5;runtime.update(config);runtime.draw();await tick();}
  equal(runtime.diagnostics.memory,memory,'GPU resource counts must plateau');equal(runtime.diagnostics.programs,programs,'Uniform changes must not compile new programs');
  record('24 repeated geometry/material replacements',{memory,programs,pendingQueries:runtime.diagnostics.pendingQueries});
  config.render.quality.maxPixels=16384;runtime.update(config);equal(runtime.diagnostics.dpr,.5,'Quality cap updates without host resize');
  config.camera.framing='fixed';config.camera.position=[1,2,10];runtime.update(config);equal(runtime.camera.position.toArray(),[1,2,10],'Fixed camera reconstruction');
  const bad=cloneConfiguration(config);bad.render.quality.samples=0;const before=runtime.document;let rejected=false;try{runtime.update(bad);}catch{rejected=true;}assert(rejected,'Context options require recreation');equal(runtime.document,before,'Rejected session update atomic');
  if(gl.getExtension('EXT_disjoint_timer_query_webgl2')){while(runtime.diagnostics.frames%12!==0)runtime.draw();runtime.draw();assert(runtime.diagnostics.pendingQueries===1,'Disposal fixture has an in-flight GPU query');}
  runtime.dispose();runtime.dispose();reference.dispose();assert(gl.isContextLost(),'Renderer context released');assert(runtime.diagnostics.pendingQueries===0,'Queries released');record('Session resize, camera, atomic rejection and idempotent disposal');

  const html=(await (await fetch('../index.html')).text()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace(/<script type="module" src="[^"]+"><\/script>/,'').replace('name="capture-mode" content="server"','name="capture-mode" content="download"');
  async function editorFixture(initialReduced=false){
    const iframe=document.createElement('iframe');iframe.title='Editor verification fixture';const loaded=new Promise(resolve=>iframe.onload=resolve);iframe.srcdoc=html;document.getElementById('editor').append(iframe);await loaded;
    const page=iframe.contentDocument,win=iframe.contentWindow,queue=new Map();let id=0,now=0,hidden=false;
    const media=new win.EventTarget();media.matches=initialReduced;media.media='(prefers-reduced-motion: reduce)';
    const editor=mountEditor(page,{persistence:false,reducedMotion:media,isHidden:()=>hidden,requestFrame:fn=>{queue.set(++id,fn);return id;},cancelFrame:id=>queue.delete(id)});
    resources.push(editor);
    const flush=(limit=300)=>{let count=0;while(queue.size&&count++<limit){const callbacks=[...queue.values()];queue.clear();now+=1000/60;for(const fn of callbacks)fn(now);}return count;};
    const $=id=>page.getElementById(id),event=(id,type)=>$(id).dispatchEvent(new win.Event(type,{bubbles:true}));
    const set=(id,value,type='change')=>{$(id).value=value;event(id,type);};
    const reduce=value=>{media.matches=value;media.dispatchEvent(new win.Event('change'));};
    const visibility=value=>{hidden=value;page.dispatchEvent(new win.Event('visibilitychange'));};
    await tick();flush();assert(editor.session&&!editor.diagnostics.disposed,'Editor initialized');
    return {editor,iframe,page,win,queue,flush,$,set,event,reduce,visibility};
  }
  const f=await editorFixture(),{editor,$,set,flush,page,win}=f;
  assert(!f.queue.size,'Initial scene must settle idle');
  for(const [key,,min,max,step] of CONTROLS){
    for(const value of [min,max]){set(key,String(value),'input');equal(legacySettings(editor.state.document)[key],value,key+' range input');equal(Number($(key+'-number').value),value,key+' number sync');flush();}
    set(key+'-number',String(min-10));equal(legacySettings(editor.state.document)[key],min,key+' clamps min');flush();
    set(key+'-number',String(max+10));equal(legacySettings(editor.state.document)[key],max,key+' clamps max');flush();
    set(key+'-number','');equal(Number($(key+'-number').value),max,key+' restores blank');
    equal(Number($(key).step),step,key+' step retained');assert(page.querySelector(`label[for="${key}"]`),key+' labelled');
  }
  record('All 25 slider/number pairs: min/max, clamps, blank restoration, synchronization, steps and labels');
  $('reset').click();flush();set('filmMin','1000','input');assert(Number($('filmMax').value)>=1000,'Film lower bound pushes upper');set('filmMax','100','input');equal(Number($('filmMin').value),100,'Film upper bound pulls lower');
  set('baseTint','#123456','input');equal(editor.state.document.sculpture.material.params.baseTint,'#123456','Tint input');
  let presets=0;
  for(const [index,variation]of ['aperture','petal','orbit'].entries()){
    set('variation',variation);flush();assert($('library-position').textContent.startsWith('0'+(index+1)),'Library ordinal');equal($('object-label').textContent,'RIBBON 0'+(index+1),'Property ordinal');assert($('poster').alt.toLowerCase().includes(variation),'Dynamic image alt');
    for(const shape of Object.keys(SHAPE_PRESETS))for(const material of Object.keys(MATERIAL_PRESETS)){
      set('shapePreset',shape);set('materialPreset',material);flush();const expected=applyLegacyPreset(applyLegacyPreset(createDefaultConfiguration(variation),'shape',shape),'material',material);
      equal(legacySettings(editor.state.document),legacySettings(expected),'Preset '+variation+'/'+shape+'/'+material);presets++;
    }
    page.querySelector(`[data-shape="${variation}"]`).click();equal($('variation').value,variation,'Library selection');
  }
  record('36 browser preset combinations, three library buttons, film constraints, tint and selection labels',{presets});
  $('reset').click();flush();const builds=editor.diagnostics.geometryBuilds;
  set('pinch','.2','input');set('pinch','.3','input');set('pinch','.4','input');flush();equal(editor.diagnostics.geometryBuilds,builds+1,'Slider previews coalesced');
  const materialBuilds=editor.diagnostics.geometryBuilds;set('saturation','1.5','input');flush();equal(editor.diagnostics.geometryBuilds,materialBuilds,'Material change does not rebuild geometry');
  const pose=serializeConfiguration(editor.state.document);$('scene').dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));flush();assert(serializeConfiguration(editor.state.document)!==pose,'Keyboard rotation saved');
  $('viewport').dispatchEvent(new win.WheelEvent('wheel',{deltaY:100,bubbles:true,cancelable:true}));flush();assert($('progress').textContent!=='0%','Viewport wheel rotates');
  $('static').click();flush();const staticFrames=editor.diagnostics.frames;set('variation','petal');flush();equal(editor.diagnostics.frames,staticFrames,'Static selection no GPU frames');assert($('pinch').disabled&&$('scene').tabIndex===-1,'Static disables inputs/focus');
  equal(page.querySelector('[data-menu-action="turntable"]').disabled,true,'Menu disabled state');$('static').click();flush();
  const menu=page.querySelector('.menu');menu.open=true;menu.querySelector('summary').focus();page.activeElement.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert(!menu.open,'Escape closes menu');assert(page.activeElement===menu.querySelector('summary'),'Escape focus return');
  $('turntable').click();flush(4);assert(f.queue.size>0,'Turntable schedules');f.visibility(true);assert(!f.queue.size,'Hidden page cancels RAF');f.visibility(false);assert(f.queue.size>0,'Visible page resumes');
  f.reduce(true);flush();assert($('motion').disabled&&$('turntable').disabled&&!$('motion').checked,'Reduced motion media change');assert(!f.queue.size,'Reduced motion idle');
  const still=editor.state.document.sculpture.transform.quaternion;$('scene').dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));flush();assert(JSON.stringify(still)!==JSON.stringify(editor.state.document.sculpture.transform.quaternion),'Manual input allowed with reduced motion');assert(!f.queue.size,'Manual reduced-motion input settles immediately');
  f.reduce(false);assert(!$('motion').disabled,'Preference release re-enables motion control');$('motion').click();flush();$('motion').click();flush();assert(!f.queue.size,'Motion-off idle');
  record('Coalescing, no material rebuild, keyboard/wheel, static idle, menus, hidden/resume, live reduced-motion media changes');
  f.iframe.style.width='640px';f.iframe.style.height='450px';f.iframe.style.transform='scale(2)';f.iframe.style.transformOrigin='top left';await tick();flush();assert(page.documentElement.scrollWidth<=page.documentElement.clientWidth,'200% equivalent reflow has no horizontal overflow');record('200% equivalent viewport reflow (640 CSS pixels, 2× visual scale)',{nativeBrowserZoom:false,width:page.documentElement.clientWidth});
  const revision=editor.state.revision;editor.dispose();editor.dispose();set('pinch','.5','input');equal(editor.state.revision,revision,'Disposed handlers removed');assert(!f.queue.size&&editor.diagnostics.disposed,'Editor fully disposed');f.iframe.remove();
  const capture=await editorFixture();const downloads=[];
  capture.win.HTMLAnchorElement.prototype.click=function(){downloads.push({name:this.download,url:this.href});};
  capture.set('variation','orbit');capture.set('pinch','.23','input');capture.flush();
  const captureBefore=serializeConfiguration(capture.editor.state.document);capture.$('capture').click();
  const deadline=performance.now()+20000;while(capture.editor.diagnostics.capturing&&performance.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));
  assert(!capture.editor.diagnostics.capturing,'Capture finishes');equal(downloads.length,4,'Four downloads requested');
  const dimensions=[];for(const download of downloads){const bitmap=await createImageBitmap(await (await fetch(download.url)).blob());dimensions.push([bitmap.width,bitmap.height]);bitmap.close();}
  equal(dimensions,[[1024,1024],[1024,1024],[1024,1024],[1800,740]],'Capture dimensions');equal(serializeConfiguration(capture.editor.state.document),captureBefore,'Capture restores full document');capture.flush();
  capture.$('scene').toBlob=callback=>callback(null);capture.$('capture').click();while(capture.editor.diagnostics.capturing)await tick();
  assert(!capture.$('capture').disabled&&capture.$('status').textContent.includes('Could not encode'),'Capture error recovery');equal(serializeConfiguration(capture.editor.state.document),captureBefore,'Failed capture preserves document');
  capture.editor.dispose();capture.iframe.remove();let revoked=false;try{await fetch(downloads[0].url);}catch{revoked=true;}assert(revoked,'Capture object URLs revoked');
  record('Capture/download path: four dimensions, exact state restoration, encode failure recovery and URL disposal',{dimensions});
  const reduced=await editorFixture(true);assert(reduced.$('motion').disabled&&!reduced.$('motion').checked&&!reduced.queue.size,'Reduced motion at startup');
  reduced.editor.session.renderer.forceContextLoss();await new Promise(resolve=>setTimeout(resolve,100));reduced.flush();assert(reduced.$('viewport').classList.contains('static')&&reduced.$('static').disabled&&reduced.$('capture').disabled,'Context loss fallback cannot re-enter dead context');reduced.editor.dispose();reduced.iframe.remove();
  record('Fresh mount, startup reduced motion, context-loss fallback, no handlers/RAF after disposal');
  report.status='PASS';results.textContent=JSON.stringify(report,null,2);document.title='PASS — M1 browser verification';
}catch(error){report.status='FAIL';report.error=error.stack;results.textContent=JSON.stringify(report,null,2);document.title='FAIL — M1 browser verification';console.error(error);}
finally{for(const resource of resources.reverse())resource.dispose();}
