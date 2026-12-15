import {randomiseAll} from '../src/random/studio.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {createRenderSession} from '../src/runtime/renderer.js';
import {MATERIALS,FINISHES} from '../src/appearance/descriptors.js';
import {GEOMETRIES} from '../src/geometry/descriptors.js';

const sheet=document.getElementById('sheet'),ctx=sheet.getContext('2d');
const status=document.getElementById('results'),start=247;
const columns=6,rows=6,size=288,gap=8,caption=51,top=55;
sheet.width=(size+gap)*columns+gap;
sheet.height=top+(size+caption+gap)*rows;
function rect(color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
function text(label,x,y,font='14px Arial',color='#141414'){
  ctx.font=font;ctx.fillStyle=color;ctx.fillText(label,x,y);
}
rect('#c0c0c0',0,0,sheet.width,sheet.height);
const bar=ctx.createLinearGradient(0,0,sheet.width,0);
bar.addColorStop(0,'#000080');bar.addColorStop(1,'#3879ae');
rect(bar,4,4,sheet.width-8,43);
text('Sculpt98    /    Randomise All',16,33,'bold 22px Arial','white');
ctx.textAlign='right';
text('36 consecutive seeds  ·  247–282  ·  No locks  ·  Frame 0',sheet.width-20,32,'15px monospace','white');
ctx.textAlign='left';
const base=createDefaultConfiguration(),canvas=document.createElement('canvas');
const session=createRenderSession({canvas,configuration:base});
const types=new Set(),materials=new Set(),finishes=new Set(),lights=new Set(),mods=new Set(),backgrounds=new Set();
try{
  session.resize(size,size,1);
  for(let i=0;i<columns*rows;i++){
    const seed=start+i,d=randomiseAll(base,seed),s=d.sculpture;
    const x=gap+(i%columns)*(size+gap),y=top+Math.floor(i/columns)*(size+caption+gap);
    const family=GEOMETRIES[s.generator.type]?.label??'Ribbon',material=MATERIALS[s.material.type].label;
    const finish=FINISHES[s.finish.type].label;
    types.add(family);materials.add(material);finishes.add(finish);lights.add(d.lighting.type);backgrounds.add(d.background.type);
    s.modifiers.forEach(m=>mods.add(m.type));
    session.update(d);session.draw({time:0});
    rect('white',x-1,y-1,size+3,size+caption+3);
    rect('#444',x-2,y-2,size+3,size+caption+3);
    rect('#e4e4e4',x,y,size,size+caption);
    if(d.background.type==='transparent'){
      for(let u=0;u<size;u+=16)for(let v=0;v<size;v+=16)rect((u+v)%32?'#adb2b9':'#c8cbd1',x+u,y+v,16,16);
    }
    ctx.drawImage(canvas,x,y);
    rect('#112a67',x,y+size,size,25);
    text(family,x+9,y+size+18,'bold 16px Arial','white');
    text('Seed '+seed,x+size-83,y+size+17,'15px monospace','white');
    text(material+'  /  '+finish,x+9,y+size+44);
    const item=document.createElement('li');
    item.value=seed;item.textContent=[family,material,finish,d.lighting.type,d.background.type].join(' · ');
    document.getElementById('index').append(item);
    status.textContent='Rendering '+(i+1)+' / '+columns*rows;
    if(i%3===2)await new Promise(resolve=>setTimeout(resolve,0));
  }
  const counts=[types,materials,mods,finishes,lights,backgrounds].map(set=>set.size);
  if(counts.join()!=='16,11,6,6,5,4')throw new Error('Incomplete contact sheet coverage '+counts);
  const link=document.getElementById('save');
  link.href=sheet.toDataURL('image/png');
  if(location.search==='?save'){
    const response=await fetch('http://127.0.0.1:3024/fixtures',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'randomise-all',files:{'contact.png':link.href.split(',')[1]}})});
    if(!response.ok)throw new Error('Start the local fixture server on 3024.');
  }
  status.textContent='Ready · 16 families · 11 materials · 6 modifiers · 6 finishes · 5 studios · 4 backgrounds. Enter a seed in the editor and press Replay.';
}catch(error){status.textContent='FAIL '+error.message;throw error;}
finally{session.dispose();}
