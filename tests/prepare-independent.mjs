import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';
import {root} from '../scripts/project.mjs';
const dest=path.join(root,'.artifacts/m5');
await fs.mkdir(path.join(dest,'verification'),{recursive:true});
await fs.copyFile(path.join(root,'tests/independent-exports.js'),path.join(dest,'verification/verify.js'));
await fs.writeFile(path.join(dest,'verification/index.html'),`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'self' blob:"><title>Independent M5 export verification</title><style>iframe{width:256px;height:256px;border:0}pre{white-space:pre-wrap}</style><script type="importmap">{"imports":{"three":"../three/vendor/three/build/three.module.js","three/addons/":"../three/vendor/three/examples/jsm/"}}</script></head><body><h1>M5 independent export verification</h1><p>Separate origin; only local requests allowed by CSP. Editor service may be stopped.</p><pre id="results">Running…</pre><div id="fixtures"></div><script type="module" src="verify.js"></script></body></html>`);
// Consumer verification uses the exported JSX and its consumer's independently installed dependencies.
await fs.writeFile(path.join(dest,'react/verify.jsx'),`import React from 'react';import {createRoot} from 'react-dom/client';import {SculptureCanvas} from './Sculpture.jsx';const config=await(await fetch('./configuration.json')).json();let root;window.readyCount=0;window.remount=()=>{root=createRoot(document.getElementById('sculpture'));function Example(){const [value,setValue]=React.useState(config);window.setConfiguration=setValue;return <SculptureCanvas configuration={value} automatic={false} onReady={p=>{window.player=p;window.readyCount++;}}/>;}root.render(<React.StrictMode><Example/></React.StrictMode>);};window.unmount=()=>root.unmount();window.remount();`);
await build({absWorkingDir:path.join(dest,'react'),entryPoints:['verify.jsx'],bundle:true,outfile:'verify.js',format:'esm',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"development"'}});
await fs.writeFile(path.join(dest,'react/verify.html'),'<html><head><style>html,body,#sculpture{margin:0;width:100%;height:100%}</style></head><body><div id="sculpture"></div><script type="module" src="verify.js"></script></body></html>');
// Reuse the previously verified, locally pinned independent engine (no app dependency).
for(const file of ['babylonjs/babylon.js','babylonjs-loaders/babylonjs.loaders.min.js'])await fs.copyFile(path.join(root,'.artifacts/m4-viewer/node_modules',file),path.join(dest,'verification',path.basename(file)));
await fs.writeFile(path.join(dest,'verification/viewer.html'),`<!doctype html><html><head><title>Independent GLB/glTF viewer</title><style>body{background:#222;color:#eee;font:14px Arial}#gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}img{width:100%}pre{white-space:pre-wrap}canvas{display:none}</style><script src="babylon.js"></script><script src="babylonjs.loaders.min.js"></script></head><body><h1>GLB/glTF · Babylon.js 9.39.0</h1><pre id="results">Running…</pre><div id="gallery"></div><canvas id="canvas" width="400" height="330"></canvas><script src="viewer.js"></script></body></html>`);
await fs.copyFile(path.join(root,'tests/export-viewer.js'),path.join(dest,'verification/viewer.js'));
await fs.writeFile(path.join(dest,'index.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>M5 independent examples</title><style>body{font:16px/1.5 system-ui;max-width:1000px;margin:32px auto;background:#eceae3;color:#222}nav{display:flex;gap:20px;flex-wrap:wrap}.gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.gallery img{width:100%;background:repeating-conic-gradient(#aaa 0% 25%,#fff 0% 50%) 0/24px 24px}iframe{width:100%;height:480px;border:0}</style></head><body><h1>M5 — Independent export examples</h1><p>These files run on a separate static origin and contain their own runtime and dependencies.</p><nav>${['three','react','html','single-html','component'].map(t=>'<a href="'+t+'/">'+t+'</a>').join('')}</nav><p><a href="verification/">Verification</a> · <a href="verification/viewer.html">Independent asset viewer</a></p><iframe title="Exported Three.js sculpture" src="three/"></iframe><h2>PNG previews</h2><div class="gallery">${['opaque','transparent','glass','4096'].map(n=>'<figure><a href="png-'+n+'/sculpture.png"><img alt="'+n+' PNG" src="png-'+n+'/sculpture.png"></a><figcaption>'+n+'</figcaption></figure>').join('')}</div><h2>Packages</h2><ul>${['three','react','html','single-html','component','physical-glb','physical-gltf','legacy-glb','glass-glb','rings-glb','turntable-glb'].map(t=>'<li><a href="'+t+'/package.zip">'+t+'.zip</a></li>').join('')}</ul></body></html>`);
console.log('Prepared independent verification and example gallery at :3024');
await fs.writeFile(path.join(dest,'comparison.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>M5 code export comparison</title><style>body{background:#c0c0c0;color:#111;font:14px Arial;margin:20px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}iframe{width:100%;height:450px;border:2px inset #eee}h2{font-size:16px}p{line-height:1.5}</style></head><body><h1>Shared sculpture · three independent consumers</h1><p>Same complete configuration: torus knot, ordered twist/bend/taper, brushed gold and neutral softbox. Each example owns its renderer and runs from this static origin.</p><div class="grid">${[['three','Three.js source'],['react','React Three Fiber'],['component','Web component']].map(([p,n])=>'<section><h2>'+n+'</h2><iframe title="'+n+'" src="'+p+'/"></iframe></section>').join('')}</div><p>Fixed 256² verification: maximum pixel difference 0 for each target on this desktop. Browser/GPU and host settings remain part of the fidelity contract.</p><a href="index.html">Examples and downloads</a></body></html>`);

await fs.copyFile(path.join(root,'tests/animated-consumers.js'),path.join(dest,'verification/animated.js'));
await fs.writeFile(path.join(dest,'verification/animated.html'),`<!doctype html><title>Independent animation tests</title>
<h1>M6 independent code verification</h1><pre id="results">Running…</pre><script type="module" src="animated.js"></script>`);
const formats=['three','html','single-html','react','component'];
await fs.writeFile(path.join(dest,'motion.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><title>M6 animated exports</title>
<style>body{background:#008080;font:14px Arial;padding:12px}main{background:silver;border:3px outset white;max-width:1024px;margin:auto;padding:5px}h1{background:navy;color:white;font-size:16px;padding:6px;margin:0}iframe{display:block;width:100%;height:55vh;border:0}nav,p{padding:6px}a{color:navy}nav{line-height:2}</style>
<main><h1>Sculpt98 — Animated exports</h1>
<nav>${formats.map(f=>'<a href="m6-'+f+'/" target="example">'+f+'</a> &nbsp; <a download href="m6-'+f+'/package.zip">[ZIP]</a>').join(' &nbsp; | &nbsp; ')}</nav>
<iframe title="Animated sculpture" name="example" src="m6-three/"></iframe>
<p>Drag to pause and rotate. Select a format above to restart. Autoplay respects reduced motion.</p>
<p>Mesh packages · ${['mixed','vertex','rings','hover'].flatMap(k=>['glb','gltf'].map(ext=>'<a href="m6-'+k+'-'+ext+'/package.zip">'+k+' '+ext+'</a>')).join(' · ')}</p>
<p><a href="verification/animated.html">Run code checks</a> · <a href="verification/viewer.html?animated">Independent viewer</a> · <a href="m6-png-0/sculpture.png">0 s PNG</a> · <a href="m6-png-4/sculpture.png">4 s PNG</a></p></main></html>`);

await fs.copyFile(path.join(root,'tests/studio-consumers.js'),path.join(dest,'verification/studio.js'));
await fs.writeFile(path.join(dest,'verification/studio.html'),`<!doctype html><meta charset="utf-8"><title>M7 independent code verification</title>
<h1>Advanced surfaces</h1><pre id="results">Running…</pre><script type="module" src="studio.js"></script>`);
await fs.writeFile(path.join(dest,'studio.html'),`<!doctype html><html lang="en"><meta charset="utf-8"><title>M7 sculpture studies</title>
<style>body{background:#008080;font:14px Arial;padding:12px}main{background:silver;border:3px outset white;max-width:1024px;margin:auto;padding:5px}h1{background:navy;color:white;font-size:16px;padding:6px;margin:0}iframe{display:block;width:100%;height:55vh;border:0}nav,p{padding:6px}a{color:navy}nav{line-height:2}</style>
<main><h1>Sculpt98 — Advanced surfaces</h1>
<nav>${formats.map(f=>'<a href="m7-'+f+'/" target="example">'+f+'</a> &nbsp; <a download href="m7-'+f+'/package.zip">[ZIP]</a>').join(' &nbsp; | &nbsp; ')}</nav>
<iframe title="Animated sculpture" name="example" src="m7-three/"></iframe>
<p>Drag to pause and rotate. Select a format above to restart. Autoplay respects reduced motion.</p>
<p>Approximate assets · No shader diffraction, studio lighting or animated shape keys. See fidelity.json in each ZIP.<br> ${['liquid','inflated','shell','gyroid','origami'].flatMap(k=>['glb','gltf'].map(ext=>'<a href="m7-'+k+'-'+ext+'/package.zip">'+k+' '+ext+'</a>')).join(' · ')}</p>
<p><a href="verification/studio.html">Run code checks</a> · <a href="verification/viewer.html?advanced">Independent viewer</a> · <a href="m7-liquid-png-0/sculpture.png">0 s PNG</a> · <a href="m7-liquid-png-3/sculpture.png">3 s PNG</a></p></main></html>`);

// Keep generated clips, posters, and this review-only page off the production host.
const movies=[];
for(const [key,name,description] of [
 ['mercury','Mercury orbit','Liquid forms · Holographic · Twist'],
 ['nautilus','Nautilus','Shell · Oxidised copper · Hammered'],
 ['pleats','Pleated fan','Origami · Holographic · Animated fold']
]){
 const dir='m8-'+key;
 let video;
 try{video=JSON.parse(await fs.readFile(path.join(dest,dir,'fidelity.json'),'utf8')).video;}
 catch(error){if(error.code==='ENOENT')continue;throw error;}
 const {width,height}=video.settings;
 const codec=video.container==='mp4'?'H.264':video.codec==='vp8'?'VP8':'VP9';
 const type=video.container==='mp4'?'MP4':'WebM',url=dir+'/sculpture.'+video.container;
 movies.push(`<article class="window">
  <div class="title-bar"><div class="title-bar-text">${name}</div><span>${codec}</span></div>
  <video controls playsinline muted loop preload="metadata" poster="${dir}/ref-0.png" src="${url}" aria-label="${name} video"></video>
  <div class="details"><strong>${description}</strong>
  <p>${width} × ${height} · ${video.fps} fps · ${video.duration} s · ${video.frames} frames</p>
  <div class="actions"><a download="${key}.${video.container}" href="${url}">Save ${type} (${(video.bytes/1024**2).toFixed(1)} MiB)</a><a download="${key}.zip" href="${dir}/package.zip">Package</a><a href="${dir}/fidelity.json">Report</a></div></div>
 </article>`);
}
if(movies.length){
 await fs.cp(path.join(root,'src/vendor'),path.join(dest,'video-style'),{recursive:true});
 await fs.writeFile(path.join(dest,'movies.html'),`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Video gallery — Sculpt98</title><link rel="stylesheet" href="video-style/98.css">
 <style>body{background:#008080;color:#101010;margin:0;padding:14px}main{max-width:1330px;margin:auto}
 .title-bar{padding:6px;align-items:center;color:white}.title-bar-text{font-size:13px}
 header{margin-bottom:12px}h1.title-bar-text{margin:0}.details{padding:10px;font-size:12px}
 section{display:grid;grid-template-columns:1.6fr 1fr 1.08fr;gap:12px}article{min-width:0}
 video{width:100%;height:clamp(300px,52vh,570px);display:block;background:#070810;object-fit:contain}
 .actions{display:flex;flex-wrap:wrap;gap:6px}.actions a{display:inline-block;padding:6px 9px;color:black;text-decoration:none;border:2px outset white;background:silver}
 a:focus-visible{outline:2px dotted navy}p{line-height:1.45}footer{margin-top:12px;padding:8px}
 @media(max-width:970px){section{grid-template-columns:1fr}video{height:auto;max-height:60vh}}</style></head>
 <body><main><header class="window"><div class="title-bar"><h1 class="title-bar-text">Sculpt98 — Video gallery</h1><span>1.0.0 RC1</span></div>
 <div class="details">Select Play to inspect each loop. Save a movie or choose Package for the video, editable configuration, checksums and export report.</div></header>
 <section>${movies.join('')}</section><footer class="window"><div class="details">WebCodecs · Silent, opaque video · Frame-by-frame rendering · Preview playback depends on browser support.</div></footer></main></body></html>`);
}
