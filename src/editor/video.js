import {codecs,supportsVideo} from '../exports/video-plan.js';

export const videoFields=`
<fieldset id="export-video-options" hidden><legend>Video settings</legend>
 <div class="video-grid">
  <label for="export-codec">Container / codec</label><select id="export-codec">${Object.entries(codecs).map(([key,item])=>'<option value="'+key+'">'+item.label+'</option>').join('')}</select>
  <label for="export-fps">Frame rate</label><select id="export-fps"><option value="24">24 fps</option><option value="30" selected>30 fps</option><option value="60">60 fps</option></select>
  <label for="export-aspect">Aspect ratio</label><select id="export-aspect"><option value="landscape">Landscape · 16:9</option><option value="portrait">Portrait · 9:16</option><option value="square">Square · 1:1</option><option value="custom">Custom</option></select>
  <label for="export-resolution">Resolution</label><select id="export-resolution"><option value="720">720p</option><option value="1080">1080p</option><option value="custom">Custom</option></select>
  <label for="export-vw">Width (px)</label><input type="number" id="export-vw" min="64" max="1920" step="2" value="1280">
  <label for="export-vh">Height (px)</label><input type="number" id="export-vh" min="64" max="1920" step="2" value="720">
  <label for="export-quality">Quality</label><select id="export-quality"><option value="3000">Compact · 3 Mbps</option><option value="6000" selected>Standard · 6 Mbps</option><option value="12000">High · 12 Mbps</option><option value="custom">Custom</option></select>
  <label for="export-kbps">Target (kbps)</label><input id="export-kbps" type="number" min="250" max="32000" value="6000">
 </div>
</fieldset>
<fieldset id="export-video-time" hidden><legend>Motion and timing</legend>
 <div class="video-grid" id="export-interval">
  <label for="export-in">Clip start (s)</label><input id="export-in" type="number" min="0" step="any">
  <label for="export-out">Clip end (s)</label><input id="export-out" type="number" min="0" step="any">
 </div>
 <div class="video-grid">
  <label for="export-seconds">Video length (s)</label><input id="export-seconds" type="number" min="0.016" max="60" step="any">
  <span id="export-spin-row"><input id="export-spin" type="checkbox"><label for="export-spin">Rotate for video</label></span>
  <span id="export-speed"></span>
 </div>
 <p id="export-estimate" class="sunken-panel"></p>
</fieldset>`;

export function videoControls($,win){
 const num=id=>$(id).valueAsNumber;
 let clip,revision=0;
 function naturalDuration(){
   $('seconds').value=clip.tracks.length?Number(((num('out')-num('in'))/clip.rate).toFixed(6)):10;
 }
 function dimensions(){
   const aspect=$('aspect').value,h=Number($('resolution').value),w=h*16/9;
   $('vw').value=aspect==='landscape'?w:h;
   $('vh').value=aspect==='portrait'?w:h;
 }
 return {
  reset(document){
    clip=document.animation;
    $('interval').hidden=!clip.tracks.length;
    $('spin-row').hidden=!!clip.tracks.length;
    $('spin').checked=document.interaction.motion&&document.interaction.turntable;
    $('in').value=0;$('out').value=$('in').max=$('out').max=clip.duration;
    naturalDuration();
  },
  edit(input){
    const id=input.id.slice(7);
    if(id==='in'||id==='out')naturalDuration();
    if(id==='vw'||id==='vh')$('aspect').value=$('resolution').value='custom';
    if(id==='resolution'||id==='aspect'){
      if(input.value==='custom')$('aspect').value=$('resolution').value='custom';
      else{
        if($('resolution').value==='custom')$('resolution').value='720';
        if($('aspect').value==='custom')$('aspect').value='landscape';
        dimensions();
      }
    }
    if(id==='kbps')$('quality').value='custom';
    if(id==='quality'&&input.value!=='custom')$('kbps').value=input.value;
  },
  options(){
    return {target:'video',width:num('vw'),height:num('vh'),codec:$('codec').value,
      fps:Number($('fps').value),bitrate:num('kbps')*1000,time:clip.tracks.length?num('in'):0,
      end:num('out'),duration:num('seconds'),includeRotation:$('spin').checked,
      framing:'fit'};
  },
  show(visible){
    revision++;
    $('video-options').hidden=$('video-time').hidden=$('save-video').hidden=!visible;
    $('background').hidden=$('background').previousElementSibling.hidden=visible;
    for(const id of ['single','copy','png'])$(id).hidden=visible;
    $('estimate').textContent='';$('speed').textContent='';
  },
  async check(snapshot,report,status){
    const id=++revision,o=snapshot.options,{workingBytes,outputBytes}=report.estimate.video;
    $('generate').disabled=true;
    $('speed').textContent=clip.tracks.length?((o.end-o.time)/o.duration).toFixed(2)+'× playback · '+clip.duration+' s clip':'';
    $('estimate').textContent=o.frames+' frames · '+Number(o.duration.toFixed(3))+' s · ~'+Math.ceil(workingBytes/1024**2)+' MiB working memory · ~'+(outputBytes/1024**2).toFixed(1)+' MiB file';
    status('Checking installed encoders…');
    const list=Array.from($('codec').options);
    const supported=await Promise.all(list.map(item=>supportsVideo({...o,codec:item.value},win)));
    if(revision!==id)return;
    list.forEach((item,i)=>{
      item.disabled=!supported[i];
      item.textContent=codecs[item.value].label+(supported[i]?'':' (unavailable)');
    });
    const first=supported.indexOf(true);
    if(first<0){status('No compatible video encoder here. Try lower settings, a secure browser with WebCodecs or a code package.');return;}
    const changed=!supported[$('codec').selectedIndex];
    if(changed)$('codec').selectedIndex=first;
    $('generate').disabled=false;
    status(changed?'Selected '+list[first].textContent+'. The previous codec is unavailable at this size.':'Ready to encode locally. Keep this tab open.');
  }
 };
}
