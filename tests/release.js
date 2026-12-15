import {mountEditor} from '../src/editor/editor.js';
import {exhibit} from '../demo/exhibits.js';
import {selectBackground} from '../src/configuration/appearance.js';

const report={browser:navigator.userAgent,checks:[],layouts:[]},results=document.getElementById('results');
const assert=(v,m)=>{if(!v)throw new Error(m);};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){
 for(let i=0;i<500;i++){if(fn())return;await wait(25);}
 throw new Error('Timeout '+fn);
}
const frame=document.createElement('iframe');
let editor;
try{
 const markup=(await(await fetch('../index.html')).text()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace(/<script type="module" src="[^"]+"><\/script>/,'');
 const loaded=new Promise(r=>frame.onload=r);
 frame.srcdoc=markup;frame.style.cssText='width:1280px;height:780px';document.body.append(frame);await loaded;
 const page=frame.contentDocument,win=frame.contentWindow,$=id=>page.getElementById('export-'+id);
 const set=(id,value)=>{const input=$(id);input.value=value;input.dispatchEvent(new win.Event(input.type==='number'?'input':'change',{bubbles:true}));};
 const reduced=new EventTarget();reduced.matches=true;
 editor=mountEditor(page,{persistence:false,reducedMotion:reduced});
 const source=exhibit('inflated-2');
 editor.state.replace(source);
 await wait(200);
 const saved=JSON.stringify(editor.state.document);
 const session=editor.session;
 $('open').click();set('target','video');
 assert(!editor.timeline.clock.playing,'Reduced motion should suppress autoplay');
 const geometry=session.sculpture.object.geometry;
 assert($('dialog').open&&!$('video-options').hidden,'Video panel');
 const labelled=Array.from($('dialog').querySelectorAll('select,input,progress')).every(el=>el.labels?.length||el.getAttribute('aria-label'));
 assert(labelled,'Unlabelled export control');
 for(const [width,height] of [[320,620],[390,720],[640,360],[768,650],[1280,780]]){
   frame.style.width=width+'px';frame.style.height=height+'px';await wait(70);
   const body=page.querySelector('.export-body'),actions=page.querySelector('.export-actions');
   body.scrollTop=body.scrollHeight;
   const bounds=actions.getBoundingClientRect();
   report.layouts.push({width,height,bodyWidth:body.clientWidth,content:body.scrollWidth,bottom:bounds.bottom});
   assert(body.scrollWidth<=body.clientWidth+1&&bounds.bottom<=height+1&&bounds.top>=0,'Actions clipped '+width);
   body.scrollTop=0;
 }
 report.checks.push('Labels, reduced motion and action reachability at five CSS viewport sizes');
 set('aspect','portrait');set('resolution','1080');assert($('vw').value==='1080'&&$('vh').value==='1920','Portrait');
 set('aspect','square');assert($('vw').value===$('vh').value,'Square');
 set('vw','217');assert($('generate').disabled&&$('progress').textContent.includes('even'),'Odd dimension validation');
 set('vw','320');set('vh','180');set('fps','60');set('quality','3000');
 assert($('kbps').value==='3000'&&$('aspect').value==='custom','Preset quality and custom size');
 set('in','6');set('out','5');assert($('generate').disabled,'Start after end');
 set('out','9');assert($('seconds').value==='3','Range duration');
 set('seconds','1');assert($('estimate').textContent.startsWith('60 frames'),'Frame count');
 await until(()=>!$('progress').textContent.includes('Checking'));
 if(!$('generate').disabled){
   $('generate').click();await until(()=>!$('meter').hidden);
   $('cancel').click();await until(()=>$('cancel').disabled);
   assert($('progress').textContent.includes('cancelled')&&$('download').disabled&&$('save-video').disabled,'Cancel removes output');
   $('generate').click();await until(()=>$('cancel').disabled);
   assert(!$('save-video').disabled&&!$('download').disabled&&!$('video').hidden,$('progress').textContent);
   await until(()=>$('video').readyState>=2);
   assert($('video').videoWidth===320&&!$('video').loop,'Preview or loop warning');
   set('kbps','3500');
   assert(!$('video').hasAttribute('src')&&$('save-video').disabled,'Stale result');
   await until(()=>!$('generate').disabled);
   $('generate').click();$('dialog').close();await until(()=>$('cancel').disabled);
   assert(!$('video').hasAttribute('src')&&$('save-video').disabled,'Close releases movie');
   report.checks.push('Encoder progress, cancel, retry, preview dimensions, URL invalidation and close during export');
 }else{
   assert(/compatible video encoder/.test($('progress').textContent),'Codec fallback');
   report.checks.push('No supported codec, disabled with fallback instructions');$('dialog').close();
 }
 assert(editor.session===session&&geometry===session.sculpture.object.geometry&&JSON.stringify(editor.state.document)===saved,'Interactive viewport changed');
 report.checks.push('Source document, geometry and render session retained');
 editor.state.replace(selectBackground(source,'transparent'));await wait(70);
 $('open').click();set('target','video');assert($('generate').disabled&&$('progress').textContent.includes('opaque'),'Transparent video refused');
 set('target','png');assert(!$('generate').disabled,'PNG still available');
 $('dialog').close();
 report.checks.push('Alpha guard with PNG recovery');
 await until(()=>page.activeElement===page.getElementById('export-open').closest('details').querySelector('summary'));
 editor.state.replace(source);await wait(100);
 Object.defineProperty(win,'VideoEncoder',{value:undefined,configurable:true});
 $('open').click();set('target','video');
 await until(()=>$('progress').textContent.includes('No compatible video encoder'));
 assert($('generate').disabled&&Array.from($('codec').options).every(o=>o.disabled),'Unsupported codec disabled');
 set('target','three');assert(!$('generate').disabled,'Unsupported encoder should not disable code exports');
 $('dialog').close();await wait(50);
 report.checks.push('Focus restores to File, simulated missing WebCodecs leaves code export available');
 const lost=session.renderer.getContext().getExtension('WEBGL_lose_context');
 if(lost){
   lost.loseContext();
   await until(()=>page.getElementById('status').textContent.includes('Graphics context unavailable'));
   assert(page.getElementById('viewport').classList.contains('static'),'Lost WebGL handle');
   assert(page.getElementById('poster').hasAttribute('src')||page.getElementById('status').textContent.includes('No saved preview'),'Accurate fallback message');
   report.checks.push('Forced live WebGL context loss enters fallback');
 }
 editor.dispose();editor=null;
 // Deliberately simulate a missing context on startup only in the test frame.
 const scene=page.getElementById('scene');scene.getContext=()=>null;
 editor=mountEditor(page,{persistence:false,reducedMotion:reduced});
 assert(page.getElementById('status').textContent.includes('Live 3D is unavailable'),'Missing startup WebGL fallback');
 assert(page.getElementById('export-open').disabled,'Export disabled with no graphics');
 report.checks.push('Simulated WebGL startup failure uses saved preview');
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
finally{editor?.dispose();frame.remove();results.textContent=JSON.stringify(report,null,2);}
