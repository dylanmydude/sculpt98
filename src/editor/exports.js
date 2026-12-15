import {videoFields,videoControls} from './video.js';
import {exportVideo} from '../exports/video.js';
import {cloneConfiguration} from '../configuration/schema.js';
import {createExportSnapshot,inspectExport,CODE_TARGETS} from '../exports/job.js';
import {codePreview,exportCode} from '../exports/code.js';
import {exportPNG} from '../exports/png.js';

// Three's GLTFExporter is needed only for mesh output.
const exportMesh=async(snapshot,context)=>(await import('../exports/mesh.js')).exportMesh(snapshot,context);

export function mountExports(page,{listen,getConfiguration,getTime=()=>0}){
 const win=page.defaultView,dialog=page.createElement('dialog');dialog.className='window export-dialog';dialog.id='export-dialog';dialog.setAttribute('aria-labelledby','export-title');
 dialog.innerHTML=`<div class="title-bar"><div class="title-bar-text" id="export-title">Sculpt98 — Export sculpture</div><button type="button" aria-label="Close export dialog" id="export-close">×</button></div><div class="export-body">
 <div class="export-fields"><label for="export-target">Format</label><select id="export-target"><option value="three">Three.js source package</option><option value="react">React Three Fiber component</option><option value="html">Interactive HTML package</option><option value="single-html">Single-file HTML</option><option value="component">Embeddable web component</option><option value="glb">GLB asset</option><option value="gltf">glTF asset</option><option value="png">Current-view PNG</option><option value="video">Animated video</option></select>
 <label for="export-background">Background</label><select id="export-background"><option value="configured">Configured background</option><option value="transparent">Transparent (bloom-free)</option></select></div>
 <fieldset id="export-animation" hidden><legend>Authored animation</legend><span id="export-clip"></span>
 <span id="export-playback"><input id="export-autoplay" type="checkbox"><label for="export-autoplay">Autoplay</label><input id="export-loop" type="checkbox"><label for="export-loop">Loop</label> · Reduced motion blocks autoplay. Use player.play(), pause() and seek(seconds).</span>
 <span id="export-sampling"><label for="export-time">Sample time (s)</label> <input id="export-time" type="number" min="0" step="any" value="0"></span>
 <span id="export-channels"><input type="checkbox" id="export-include" checked><label for="export-include">Include supported tracks</label></span></fieldset>
 <fieldset id="export-code-options"><legend>Website behaviour</legend><input id="export-interactive" type="checkbox" checked><label for="export-interactive">Drag and keyboard rotation</label><span id="export-legacy"><input id="export-automatic" type="checkbox" checked><label for="export-automatic">Include configured automatic movement</label></span></fieldset>
 <fieldset id="export-mesh-options" hidden><legend>Mesh fidelity</legend><label for="export-policy">Policy</label><select id="export-policy"><option value="strict">Strict — block unsupported effects</option><option value="approximate">Accept listed approximations</option><option value="geometry-only">Geometry only — neutral grey material</option></select><span id="export-legacy-clip"><input id="export-rotation" type="checkbox"><label for="export-rotation">Bake configured turntable clip</label><label for="export-duration">Clip seconds</label><input id="export-duration" type="number" min="0.1" max="60" step="0.1" value="5"></span></fieldset>
 <fieldset id="export-image-options" hidden><legend>Output size and camera</legend><div class="export-fields"><label for="export-size">Resolution preset</label><select id="export-size"><option value="1024,1024">Square · 1024 × 1024</option><option value="2048,2048">Square · 2048 × 2048</option><option value="4096,4096">Square · 4096 × 4096</option><option value="1080,1440">Portrait · 1080 × 1440</option><option value="1920,1080">Landscape · 1920 × 1080</option><option value="custom">Custom</option></select><span></span><span><label for="export-width">Width</label> <input id="export-width" type="number" min="16" max="4096" value="1024"> <label for="export-height">Height</label> <input id="export-height" type="number" min="16" max="4096" value="1024"></span><label for="export-framing">Framing</label><select id="export-framing"><option value="current">Current camera position</option><option value="fit">Fit sculpture to output aspect</option></select></div></fieldset>
 ${videoFields}
 <p id="export-instructions"></p><div id="export-fidelity" class="sunken-panel"></div>
 <details id="export-source"><summary>Source preview — requires the downloaded package</summary><pre><code id="export-preview"></code></pre></details>
 <img id="export-image" alt="Current-view PNG export preview" hidden>
 <video id="export-video" controls muted playsinline hidden aria-label="Exported video preview"></video>
 <span id="export-count" aria-hidden="true"></span>
 <progress id="export-meter" hidden aria-label="Encoding frames"></progress>
 <p id="export-progress" role="status" aria-live="polite">Ready</p>
 <div class="export-actions"><button id="export-generate" type="button">Prepare export</button><button id="export-cancel" type="button" disabled>Cancel job</button><button id="export-download" type="button" disabled>Download package</button><button id="export-single" type="button" disabled>Save HTML</button><button id="export-copy" type="button" disabled>Copy self-contained HTML</button><button id="export-png" type="button" disabled>Save PNG</button><button id="export-save-video" type="button" disabled hidden>Save video</button></div></div>`;
 page.body.append(dialog);const $=id=>dialog.querySelector('#export-'+id);let source,result,controller,imageURL,disposed=false;const downloads=new Map(),video=videoControls($,win);
 const status=text=>{$('progress').textContent=text;};
 function clear(){result=null;$('meter').hidden=true;$('count').textContent='';
   if($('video').hasAttribute('src')){$('video').pause();$('video').removeAttribute('src');$('video').load();}
   $('video').hidden=true;$('save-video').disabled=true;if(imageURL){win.URL.revokeObjectURL(imageURL);imageURL=null;}$('image').hidden=true;$('image').removeAttribute('src');for(const id of ['download','copy','single','png'])$(id).disabled=true;}
 function options(){
   const target=$('target').value,code=CODE_TARGETS.includes(target),animated=!!source.animation.tracks.length;
   if(target==='video')return video.options();
   return {target,interactive:$('interactive').checked,automatic:!code||animated||$('automatic').checked,
     autoplay:$('autoplay').checked,loop:$('loop').checked,time:animated&&!code?Number($('time').value):0,includeAnimation:$('include').checked,
     background:$('background').value,policy:$('policy').value,acceptedLosses:[...dialog.querySelectorAll('[data-loss]:checked')].map(e=>e.dataset.loss),
     width:target==='png'?Number($('width').value):1024,height:target==='png'?Number($('height').value):1024,
     framing:target==='png'?$('framing').value:'current',includeRotation:$('rotation').checked,duration:!animated&&!code&&target!=='png'?Number($('duration').value):5};
 }
  function highlight(text){const element=$('preview');element.replaceChildren();for(const token of text.split(/(\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:const|let|import|from|export|return|default|function|new)\b)/g)){const span=page.createElement('span');span.textContent=token;if(/^\/\//.test(token))span.className='code-comment';else if(/^["']/.test(token))span.className='code-string';else if(/^(const|let|import|from|export|return|default|function|new)$/.test(token))span.className='code-keyword';element.append(span);}}
 function refresh(){if(!source||controller)return;clear();try{
  const opts=options(),code=CODE_TARGETS.includes(opts.target),mesh=['glb','gltf'].includes(opts.target),accepted=opts.acceptedLosses;
  const clip=source.animation,animated=!!clip.tracks.length;
  const movie=opts.target==='video';video.show(movie);
  $('animation').hidden=!animated||movie;$('legacy').hidden=$('legacy-clip').hidden=animated;
  $('playback').hidden=!code;$('sampling').hidden=code;$('channels').hidden=!mesh;
  $('clip').textContent=clip.duration+' s × '+clip.rate+' speed · '+clip.tracks.length+(animated&&clip.tracks.length===1?' track · ':' tracks · ');
  $('image-options').hidden=opts.target!=='png';
  $('code-options').hidden=!code;$('mesh-options').hidden=!mesh;$('source').hidden=!code;
  $('instructions').textContent='';$('fidelity').replaceChildren();
  const snapshot=createExportSnapshot(source,opts),report=inspectExport(snapshot);
  $('instructions').textContent=movie?'Frames are rendered separately with the sculpture fitted to the frame. Changing video length retimes the selected range. Save the movie alone or download the package with its configuration and report.':code?'Static HTTP package: readable shared runtime, pinned local dependencies, licences and an example. Source preview needs its package. Copy self-contained HTML produces a complete standalone document (inline-script CSP required). React also includes an offline compiled example.':'Snapshot only: the editor and saved document remain unchanged. Mesh packages include configuration and fidelity reports. PNG is rendered separately; review the image before downloading. Transparent output keeps reflections and suspends bloom.';
  $('fidelity').replaceChildren();for(const entry of movie?[]:report.entries){const row=page.createElement('p');row.textContent=entry.status.toUpperCase()+' · '+entry.path+': '+entry.message;if(mesh&&['unsupported','approximate'].includes(entry.status)&&snapshot.options.policy==='approximate'){const check=page.createElement('input');check.type='checkbox';check.dataset.loss=entry.id;check.id='accept-loss-'+entry.id;check.checked=accepted.includes(entry.id);const label=page.createElement('label');label.htmlFor=check.id;label.textContent='Accept this loss';row.append(check,label);check.onchange=refresh;} $('fidelity').append(row);}
  for(const warning of report.warnings){const p=page.createElement('p');p.textContent=warning;$('fidelity').append(p);}
  if(snapshot.options.target==='png'){const p=page.createElement('p');p.textContent='Estimated render allocation: '+Math.ceil(report.estimate.renderBytes/1024**2)+' MiB; GPU limits are checked before output allocation.';$('fidelity').append(p);}
  if(movie){video.check(snapshot,report,status);return;}
  $('generate').disabled=!report.allowed;status(report.allowed?'Ready — frozen snapshot captured when this dialog opened.':'Blocked by fidelity policy. Select an explicit alternative and acknowledge every loss.');if(code)highlight(codePreview(snapshot));
 }catch(error){status(error.message);$('generate').disabled=true;}}
 function busy(value){for(const element of dialog.querySelectorAll('select,input'))element.disabled=value;$('generate').disabled=value;$('cancel').disabled=!value;}
 async function generate(){
   if(controller)return;
   clear();controller=new win.AbortController();busy(true);
   $('progress').scrollIntoView({block:'nearest'});
   const current=controller;
   try{
    const snapshot=createExportSnapshot(source,options()),target=snapshot.options.target;
    // The native close event can arrive after a background task finishes.
    // Check open synchronously too, before any work or result is exposed.
    function ensureOpen(){
      if(!dialog.open||disposed)current.abort();
      current.signal.throwIfAborted();
    }
    const context={signal:current.signal,progress:message=>{
      ensureOpen();
      // Announce stages. The labelled progress bar already exposes individual frames.
      if(!message.startsWith('Encoding frame')||$('meter').value===1)status(message.startsWith('Encoding frame')?'Encoding video…':message);
    },onFrame:(i,n)=>{
      ensureOpen();
      const bar=$('meter');bar.hidden=false;bar.max=n;bar.value=i;
      bar.setAttribute('aria-valuetext','Frame '+i+' of '+n);
      if(i===1||i===n||i%15===0)$('count').textContent='Frame '+i+' / '+n;
    }};
    const exportJob=target==='video'?exportVideo:target==='png'?exportPNG:CODE_TARGETS.includes(target)?exportCode:exportMesh;
    result=await exportJob(snapshot,context);
    ensureOpen();
    if(result.video){
      imageURL=win.URL.createObjectURL(result.video);
      $('video').src=imageURL;$('video').hidden=false;
      $('video').loop=result.report.estimate.video.matchingEndpoints;
      $('save-video').disabled=false;$('save-video').textContent='Save '+(result.extension==='mp4'?'MP4':'WebM');
      $('video').scrollIntoView({block:'nearest'});
    }
    $('download').disabled=false;$('copy').disabled=!result.snippet;$('single').disabled=!result.snippet;$('png').disabled=!result.image;if(result.image){imageURL=win.URL.createObjectURL(result.image);$('image').src=imageURL;$('image').hidden=false;}status('Ready for review · '+(result.blob.size/1024**2).toFixed(2)+' MiB package.');}catch(error){clear();status(error.name==='AbortError'?'Export cancelled. Editor unchanged.':error.message);}finally{
     controller=null;
     if(!disposed){
       busy(false);$('meter').hidden=true;$('count').textContent='';
       if(dialog.open)$('generate').disabled=!inspectExport(createExportSnapshot(source,options())).allowed;
     }
   }
 }
 function download(blob,name){const url=win.URL.createObjectURL(blob),a=page.createElement('a');a.href=url;a.download=name;a.click();downloads.set(url,win.setTimeout(()=>{win.URL.revokeObjectURL(url);downloads.delete(url);},30000));}
 listen(page.getElementById('export-open'),'click',()=>{try{
 if(controller){page.getElementById('status').textContent='Closing the previous export. Try again in a moment.';return;}
 source=cloneConfiguration(getConfiguration());
 $('autoplay').checked=source.animation.autoplay;$('loop').checked=source.animation.loop;
 $('time').max=source.animation.duration;$('time').value=getTime();$('include').checked=true;
 video.reset(source);$('policy').value='strict';clear();for(const menu of page.querySelectorAll('.menu'))menu.open=false;dialog.showModal();refresh();$('target').focus();dialog.querySelector('.export-body').scrollTop=0;}catch(error){page.getElementById('status').textContent=error.message;}});
 for(const input of dialog.querySelectorAll('input,select'))listen(input,input.id.startsWith('export-')&&input.type==='number'&&input.closest('#export-video-options,#export-video-time')?'input':'change',()=>{
   if(input.closest('#export-video-options,#export-video-time'))video.edit(input);
   if(input===$('include')||input===$('time'))$('fidelity').replaceChildren();if(input===$('size')&&input.value!=='custom'){const [w,h]=input.value.split(',');$('width').value=w;$('height').value=h;}if(input===$('width')||input===$('height'))$('size').value='custom';refresh();});
 listen($('generate'),'click',generate);listen($('cancel'),'click',()=>controller?.abort());listen($('close'),'click',()=>{controller?.abort();dialog.close();});listen(dialog,'close',()=>{
   if(dialog.open)return;
   controller?.abort();clear();
   // The opener belongs to a collapsed menu. Restore a visible keyboard target.
   if(!disposed)page.getElementById('export-open').closest('details')?.querySelector('summary')?.focus();
 });listen(dialog,'cancel',()=>controller?.abort());
 listen($('download'),'click',()=>{if(result)download(result.blob,'sculpt98-'+$('target').value+'.zip');});listen($('single'),'click',()=>{if(result?.snippet)download(new Blob([result.snippet],{type:'text/html'}),'sculpt98.html');});listen($('png'),'click',()=>{if(result?.image)download(result.image,'sculpt98.png');});
 listen($('save-video'),'click',()=>{if(result?.video)download(result.video,'sculpt98.'+result.extension);});
 listen($('video'),'error',()=>{if(result?.video)status('Preview unavailable in this browser. Save the video to play it elsewhere.');});
 listen($('copy'),'click',async()=>{try{await win.navigator.clipboard.writeText(result.snippet);status('Complete self-contained HTML copied. It includes all runtime code and configuration.');}catch{status('Clipboard unavailable. Use Save HTML instead.');}});
 return {dispose(){disposed=true;controller?.abort();clear();for(const [url,timer] of downloads){win.clearTimeout(timer);win.URL.revokeObjectURL(url);}dialog.remove();}};
}
