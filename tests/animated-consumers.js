// Copied to the separate static origin by prepare-independent.mjs.
const output=document.getElementById('results'),report={checks:[]};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const assert=(v,m)=>{if(!v)throw new Error(m);};
const size=192;
try{
  const expected=[];
  for(const time of [0,4]){
    const bitmap=await createImageBitmap(await (await fetch('../m6-png-'+time+'/sculpture.png')).blob());
    const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
    expected.push(ctx.getImageData(0,0,size,size).data);
  }
  const targets=['three','html','component','single-html','react'];
  if(new URLSearchParams(location.search).has('rebuilt'))targets.push('rebuilt');
  for(const target of targets){
    const frame=document.createElement('iframe');frame.title=target;
    const ready=new Promise(resolve=>frame.onload=resolve);
    frame.src='../m6-'+target+'/';document.body.append(frame);await ready;
    const win=frame.contentWindow;
    let player;
    for(let i=0;i<100&&!player;i++){
      await wait(40);
      player=['react','rebuilt'].includes(target)?win.sculpture?.player:target==='component'?win.document.querySelector('ribbon-sculpture')?.player:win.sculpture;
    }
    assert(player,'No player '+target);
    const muted=win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    assert(player.playing===!muted,'Autoplay preference '+target);
    player.pause();
    player.resize(size,size,1);
    const gl=player.session.renderer.getContext(),data=new Uint8Array(size*size*4);
    let max=0;
    for(const time of [4,0,4]){
      player.evaluate(time);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
      const ref=expected[time?1:0];
      for(let i=0;i<data.length;i++)max=Math.max(max,Math.abs(data[i]-ref[(size-1-Math.floor(i/(size*4)))*size*4+i%(size*4)]));
    }
    assert(max===0,'PNG parity '+target+' difference '+max);
    player.restart();await wait(300);assert(player.playing&&player.time>0,'Restart '+target);
    player.session.canvas.dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowRight'}));
    assert(!player.playing,'Manual pause '+target);
    player.seek(3);await wait(150);const count=player.diagnostics.frames;
    await wait(100);assert(player.time===3&&count===player.diagnostics.frames,'Demand idle '+target);
    assert(win.performance.getEntriesByType('resource').every(e=>e.name.startsWith(location.origin+'/')),'External dependency');
    report.checks.push({target,max,manualPause:true,idle:true});
    player.dispose();frame.remove();
  }
  report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}
output.textContent=JSON.stringify(report,null,2);
