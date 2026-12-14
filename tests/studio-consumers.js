// All imports, configuration fixtures and runtime files come from this static origin.
const report={checks:[]},size=192,expected=new Map();
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const assert=(v,m)=>{if(!v)throw new Error(m);};
try{
 for(const family of ['liquid','shell','inflated','gyroid','origami']){
  const refs=[];
  for(const time of [0,3]){
   const path='../m7-'+family+'-png-'+time+'/';
   const bitmap=await createImageBitmap(await (await fetch(path+'sculpture.png')).blob());
   const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
   const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
   refs.push({time,pixels:ctx.getImageData(0,0,size,size).data});
  }
  expected.set(family,{refs,json:await (await fetch('../m7-'+family+'-png-0/configuration.json')).text()});
 }
 const targets=['three','html','component','single-html','react'];
 if(new URLSearchParams(location.search).has('rebuilt'))targets.push('rebuilt');
 for(const target of targets){
  const frame=document.createElement('iframe');frame.title=target;
  const ready=new Promise(resolve=>frame.onload=resolve);
  frame.src='../m7-'+target+'/';document.body.append(frame);await ready;
  const win=frame.contentWindow;let player;
  for(let i=0;i<150&&!player;i++){
   await wait(40);
   player=['react','rebuilt'].includes(target)?win.sculpture?.player:target==='component'?win.document.querySelector('ribbon-sculpture')?.player:win.sculpture;
  }
  assert(player,'Missing '+target);
  const gl=player.session.renderer.getContext(),data=new Uint8Array(size*size*4);
  for(const [family,{refs,json}] of expected){
   if(family!=='liquid')player.update(win.JSON.parse(json));
   player.pause();player.resize(size,size,1);
   let max=0;
   for(const {time,pixels} of refs){
    player.evaluate(time);
    gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
    for(let i=0;i<data.length;i++)max=Math.max(max,Math.abs(data[i]-pixels[(191-Math.floor(i/768))*768+i%768]));
   }
   report.checks.push({target,family,max});assert(max===0,target+' '+family+' Δ '+max);
  }
  assert(win.performance.getEntriesByType('resource').every(e=>e.name.startsWith(location.origin+'/')),'External dependency');
  player.dispose();frame.remove();
 }
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
document.querySelector('#results').textContent=JSON.stringify(report,null,2);
