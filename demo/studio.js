import {mountSculpture} from '../src/runtime/player.js';
import {createRenderSession} from '../src/runtime/renderer.js';
import {GEOMETRIES} from '../src/geometry/descriptors.js';
import {exhibit,exhibits} from './exhibits.js';

const $=id=>document.getElementById(id),sheet=$('sheet'),canvas=$('scene');
let player,thumbs,index,rendered=0,frame,disposed=false;
const error=e=>{$('message').textContent=e.message;};
for(const [i,e] of exhibits.entries()){
 const a=document.createElement('a');a.className='window';a.href='#'+e.id;
 a.innerHTML='<canvas width="600" height="336" aria-hidden="true"></canvas><span class="info"><span class="num">'+String(i+1).padStart(2,'0')+'</span><b>'+e.name+'</b><small>'+e.surface+'</small></span>';
 sheet.append(a);
}
function contactSheet(){
 if(disposed||sheet.hidden||rendered===exhibits.length)return;
 const i=rendered++,e=exhibits[i],d=exhibit(e.id),target=sheet.children[i].querySelector('canvas');
 try{
  if(!thumbs){
   thumbs=createRenderSession({canvas:document.createElement('canvas'),configuration:d});
   thumbs.resize(target.width,target.height,1);
  }else thumbs.update(d);
  thumbs.draw({time:0});
  target.getContext('2d').drawImage(thumbs.canvas,0,0);
  if(rendered===exhibits.length){
   thumbs.dispose();thumbs=null;
   $('message').textContent='Liquid forms  ·  Inflated geometry  ·  Shells  ·  Gyroids  ·  Origami';
  }else requestAnimationFrame(contactSheet);
 }catch(e){thumbs?.dispose();error(e);}
}
function progress(){
 cancelAnimationFrame(frame);
 $('play').textContent=player.playing?'Pause':'Play';
 $('seek').value=player.time;$('time').value=player.time.toFixed(2)+' / 12 s';
 if(player.playing&&!document.hidden&&!$('detail').hidden)frame=requestAnimationFrame(progress);
}
function route(){
 const old=index;index=exhibits.findIndex(e=>e.id===location.hash.slice(1));
 const item=exhibits[index];
 sheet.hidden=!!item;$('detail').hidden=!item;
 $('title').textContent='Ribbon Sculpture — '+(item?item.name:'Sculpture studies');
 $('runtime').href='index.html'+(item?'#'+item.id:'');
 if(!item){
  player?.pause();cancelAnimationFrame(frame);
  $('message').textContent=rendered===exhibits.length?'Liquid forms  ·  Inflated geometry  ·  Shells  ·  Gyroids  ·  Origami':'Rendering studies…';
  $('details').textContent='Select a study to play its 12-second loop.';
  sheet.children[old]?.focus();
  requestAnimationFrame(contactSheet);
  return;
 }
 try{
  const d=exhibit(item.id);
  if(!player)player=mountSculpture(canvas,d,{onError:error});
  else{player.update(d);player.resize();}
  $('message').textContent=GEOMETRIES[item.type].label+'  ·  '+item.surface+'  ·  '+player.diagnostics.triangles.toLocaleString()+' triangles';
  $('details').textContent='Drag or use the arrow keys to rotate.';
  progress();
 }catch(e){error(e);}
}
for(const [id,step] of [['prev',-1],['next',1]])$(id).onclick=()=>{location.hash=exhibits[(index+step+exhibits.length)%exhibits.length].id;};
$('play').onclick=()=>{if(player.playing)player.pause();else player.play();progress();};
$('seek').oninput=()=>{player.pause();player.seek(Number($('seek').value));progress();};
document.addEventListener('visibilitychange',()=>{if(player)progress();});
addEventListener('hashchange',route);
addEventListener('pagehide',e=>{if(!e.persisted){disposed=true;player?.dispose();thumbs?.dispose();cancelAnimationFrame(frame);}});
route();
