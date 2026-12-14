import {mountSculpture} from '../src/runtime/player.js';
import {studies,study} from './clips.js';

const $=id=>document.getElementById(id);
let player,frame=0,last=0;
function draw(now){
  frame=0;player.step(last?(now-last)/1000:0);last=now;
  $('time').value=player.time;
  $('stamp').value=player.time.toFixed(2)+' s';
  $('play').textContent=player.playing?'Pause':'Play';
}
function invalidate(){if(!frame)frame=requestAnimationFrame(draw);}
function select(item){
  const d=study(item.id);
  if(player)player.update(d);
  else player=mountSculpture(document.querySelector('canvas'),d,{invalidate,onError:e=>$('status').textContent=e.message});
  $('time').max=item.duration;
  $('label').textContent=item.label+' / '+item.family+' / '+item.material;
  $('status').textContent=item.studio+' · '+item.duration+' seconds · '+d.animation.tracks.length+(d.animation.tracks.length===1?' track':' tracks')+' · Loop';
  for(const b of $('list').children)b.setAttribute('aria-pressed',String(b.id===item.id));
}
for(const [i,item] of studies.entries()){
  const b=document.createElement('button');b.id=item.id;
  b.textContent=String(i+1).padStart(2,'0')+' · '+item.label;
  const desc=document.createElement('small');desc.textContent=item.family+' / '+item.material;b.append(desc);
  b.onclick=()=>{
    history.replaceState(null,'','#'+item.id);
    select(item);
  };$('list').append(b);
}
$('play').onclick=()=>{if(player.playing)player.pause();else player.play();invalidate();};
$('restart').onclick=()=>player.restart();
$('time').oninput=()=>player.seek(Number($('time').value));
window.addEventListener('pagehide',e=>{cancelAnimationFrame(frame);frame=0;if(!e.persisted)player.dispose();});
function fromLink(){select(studies.find(s=>s.id===location.hash.slice(1))??studies[0]);}
window.addEventListener('hashchange',fromLink);
fromLink();
