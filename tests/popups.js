import {mountEditor} from '../src/editor/editor.js';
import {positionPopup} from '../src/editor/popup.js';
import {STORAGE_KEY,parseLibrary} from '../src/editor/storage.js';
import {MATERIALS,FINISHES,ENVIRONMENTS} from '../src/appearance/descriptors.js';

const report={checks:[],layouts:[],colours:0};
const assert=(value,message)=>{if(!value)throw new Error(message);};
const frame=document.createElement('iframe');
let editor;
try{
  const markup=(await(await fetch('../index.html')).text()).replace('<head>','<head><base href="'+new URL('../',location.href)+'">').replace(/<script type="module" src="[^"]+"><\/script>/,'');
  const loaded=new Promise(resolve=>frame.onload=resolve);
  frame.srcdoc=markup;
  frame.style.cssText='border:0;width:1280px;height:780px';
  document.body.append(frame);
  await loaded;
  const page=frame.contentDocument, win=frame.contentWindow, $=id=>page.getElementById(id);
  const tick=()=>new Promise(resolve=>win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>resolve())));
  const store=new Map();
  const storage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value),removeItem:key=>store.delete(key)};
  const reduced=new win.EventTarget();
  reduced.matches=true;
  editor=mountEditor(page,{storage,reducedMotion:reduced,requestFrame:()=>1,cancelFrame:()=>{}});
  const picker=page.querySelector('.colour-picker'), scroll=page.querySelector('.property-scroll');
  const set=(node,value,type='change')=>{node.value=value;node.dispatchEvent(new win.Event(type,{bubbles:true}));};
  const fits=(node,label)=>{
    const r=node.getBoundingClientRect();
    assert(r.width>0&&r.height>0&&r.left>=-0.5&&r.top>=-0.5&&r.right<=win.visualViewport.width+.5&&r.bottom<=win.visualViewport.height+.5,label+' '+JSON.stringify(r));
    assert(node.scrollWidth<=node.clientWidth+1,label+' horizontal overflow');
    assert(node.contains(page.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),label+' obscured');
    return r;
  };
  const open=input=>{
    input.scrollIntoView({behavior:'instant',block:'nearest'});
    input.click();
    assert(picker.open&&picker.contains(page.activeElement),'Picker focus '+input.id);
    fits(picker,input.id);
  };
  const cancel=()=>picker.querySelector('.cancel').click();
  const accept=()=>picker.querySelector('.accept').click();
  const code=picker.querySelector('input[type=text]');
  for(const group of page.querySelectorAll('.control-group'))group.open=true;
  const original=$('background-color').value, preset=$('materialPreset').value;
  open($('background-color'));
  set(code,'#123456','input');
  win.dispatchEvent(new win.Event('pointerup'));
  set(code,'abcdef','input');
  assert(editor.state.document.background.color==='#abcdef'&&editor.state.history.undo===0,'Live preview');
  cancel();
  assert($('background-color').value===original&&$('materialPreset').value===preset&&!editor.state.history.undo,'Cancel restores without a history entry');
  for(const id of ['background-color','baseTint']){
    const input=$(id), before=input.value, undo=editor.state.history.undo;
    open(input);
    set(code,'#345678','input');
    win.dispatchEvent(new win.Event('pointerup'));
    set(picker.querySelector('[type=number]'),17,'input');
    accept();
    assert(input.value==='#115678'&&editor.state.history.undo===undo+1&&page.activeElement===input,'Single committed action '+id);
    $('undo').click();assert(input.value===before,'Undo '+id);
    $('redo').click();assert(input.value==='#115678','Redo '+id);
  }
  editor.documents.flush();
  const saved=parseLibrary(store.get(STORAGE_KEY)).document;
  assert(saved.background.color==='#115678'&&saved.sculpture.material.params.baseTint==='#115678','Saved values');
  report.checks.push('Live preview, cancel, focus, grouped undo/redo and isolated storage');
  set($('background-type'),'gradient');
  for(const id of ['background-top','background-bottom']){open($(id));set(code,'#123abc','input');accept();assert($(id).value==='#123abc',id);}
  for(const [id,items,group] of [['material-family',MATERIALS,'material-controls'],['finish-family',FINISHES,'finish-controls'],['environment-family',ENVIRONMENTS,'environment-controls']]){
    for(const key of Object.keys(items)){
      set($(id),key);
      for(const input of $(group).querySelectorAll('input[type=color]')){open(input);cancel();report.colours++;}
    }
  }
  assert(report.colours>0,'Expected generated colour controls');
  report.checks.push('Both gradient stops and generated colour fields');
  set($('background-type'),'solid');
  const trigger=$('background-color');
  const anchor=page.createElement('button'), test=page.createElement('div');
  anchor.style.cssText='position:fixed;width:20px;min-width:0;height:20px;min-height:0;padding:0';
  test.style.cssText='position:fixed;width:190px;height:200px;z-index:1000';
  test.hidden=true;page.body.append(anchor,test);
  for(const [width,height] of [[1440,900],[1024,660],[768,1024],[390,844],[320,568],[640,320],[360,190]]){
    frame.style.width=width+'px';frame.style.height=height+'px';
    await tick();
    open(trigger);
    for(const pos of [0,scroll.scrollHeight/2,scroll.scrollHeight]){
      scroll.scrollTop=pos;
      await tick();
      fits(picker,'Scrolled '+width);
    }
    cancel();
    win.scrollTo({top:0,behavior:'instant'});
    for(const menu of page.querySelectorAll('.menu')){
      menu.querySelector('summary').click();await tick();
      fits(menu.querySelector('.menu-popup'),'Menu '+width);
      menu.open=false;await tick();
    }
    for(const id of ['preset-manager','random-dialog-open','storage-manager','factory-reset','export-open']){
      $(id).click();
      const dialog=page.querySelector('dialog[open]');
      fits(dialog,id+' '+width);
      dialog.close('cancel');await tick();
    }
    test.hidden=false;
    for(const [x,y] of [[0,0],[width-22,0],[0,height-22],[width-22,height-22],[0,height/2-10],[width-22,height/2-10]]){
      anchor.style.left=x+'px';anchor.style.top=y+'px';
      const stop=positionPopup(anchor,test);
      const r=fits(test,'Edge '+x+','+y);
      if(height===320&&y===150)assert(x===0?r.left>=20:r.right<=x,'Side placement');
      if(y===0&&height>240)assert(r.top>=20,'Below');
      if(y===height-22&&height>240)assert(r.bottom<=y,'Above');
      stop();
    }
    test.hidden=true;
    report.layouts.push([width,height]);
  }
  report.checks.push('Viewport edges, panel scrolling, all four menus and five document/export dialogs');
  report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
finally{editor?.dispose();frame.remove();document.querySelector('#results').textContent=JSON.stringify(report,null,2);}
