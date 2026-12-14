import {checkpoint,inspectExport,configurationText} from './job.js';
import {finishPackage} from './files.js';
const catalogURL=new URL('../../assets/export-runtime.json',import.meta.url);
const scriptSafe=s=>s.replaceAll('<','\\u003c').replaceAll('\u2028','\\u2028').replaceAll('\u2029','\\u2029');
const escapeScript=s=>s.replace(/<\/script/gi,'<\\/script');
const shell=(body,scripts)=>`<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ribbon Sculpture</title><style>html,body{margin:0;height:100%;background:transparent}#sculpture,canvas,ribbon-sculpture{display:block;width:100%;height:100%;min-height:200px}#message{position:absolute;top:0;left:0;font:14px sans-serif}</style></head><body>${body}<p id="message" role="status"></p>${scripts}</body></html>\n`;
export function codePreview(snapshot){
 const {target,interactive,automatic}=snapshot.options,opts=JSON.stringify({interactive,automatic}),config=configurationText(snapshot);
 if(target==='react')return `// Requires the downloaded package's Sculpture.jsx and npm dependencies.\nimport {SculptureCanvas} from './Sculpture.jsx';\nconst configuration = ${config.trim()};\nexport default function Example(){return <div style={{height:500}}><SculptureCanvas configuration={configuration} interactive={${interactive}} automatic={${automatic}} /></div>;}`;
 if(target==='component')return `// Requires the downloaded modules and import map.\nimport {defineSculptureElement} from './src/runtime/element.js';\ndefineSculptureElement();\nconst element = document.querySelector('ribbon-sculpture');\nelement.configuration = ${config.trim()};`;
 return `// Requires the downloaded modules and import map.\nimport {mountSculpture} from './src/runtime/player.js';\nconst configuration = ${config.trim()};\nconst player = mountSculpture(document.querySelector('canvas'), configuration, ${opts});\n// player.update(nextConfiguration); player.evaluate(2); player.dispose();`;
}
export async function loadCatalog(context={}){const response=await fetch(catalogURL,{signal:context.signal});if(!response.ok)throw new Error('Export runtime assets unavailable; rebuild or restart the development server.');const c=await response.json();if(c.version!==1||c.engine!=='0.187.0')throw new Error('Incompatible export runtime catalog');return c;}
export function singleHTML(snapshot,catalog){
 const component=snapshot.options.target==='component',react=snapshot.options.target==='react',config=scriptSafe(JSON.stringify(snapshot.configuration)),options=JSON.stringify({interactive:snapshot.options.interactive,automatic:snapshot.options.automatic});
 const start=react?`window.sculpture=RibbonReact.mountReactSculpture(document.getElementById('sculpture'),configuration,${options});`:component?`RibbonRuntime.defineSculptureElement();document.querySelector('ribbon-sculpture').configuration=configuration;`:`window.sculpture=RibbonRuntime.mountSculpture(document.querySelector('canvas'),configuration,{...${options},onError:error=>document.getElementById('message').textContent=error.message});`;
 return shell(react?'<div id="sculpture"></div>':component?`<ribbon-sculpture interactive="${snapshot.options.interactive}" automatic="${snapshot.options.automatic}"></ribbon-sculpture>`:'<canvas></canvas>',`<script type="application/json" id="dependency-licences">${scriptSafe(JSON.stringify({dependencies:react?catalog.dependencies:{three:'0.187.0'},licenses:catalog.licenses}))}</script><script>\n${escapeScript(react?catalog.react:catalog.runtime)}\nconst configuration=${config};\ntry{${start}}catch(error){document.getElementById('message').textContent='Sculpture unavailable: '+error.message;}\n</script>`);
}
export async function exportCode(snapshot,context={}){
 await checkpoint(context,'Loading local runtime and dependency sources');const c=context.catalog??await loadCatalog(context),report=inspectExport(snapshot),target=snapshot.options.target;
 const files={...c.files,'configuration.json':configurationText(snapshot),'integration.js':codePreview(snapshot)};
 const map='<script type="importmap">'+JSON.stringify({imports:{three:'./vendor/three/build/three.module.js','three/addons/':'./vendor/three/examples/jsm/'}})+'</script>';
 const moduleConfig='const configuration = '+scriptSafe(JSON.stringify(snapshot.configuration))+';\n';
 const opts=JSON.stringify({interactive:snapshot.options.interactive,automatic:snapshot.options.automatic});
 if(target==='component'){
  files['main.js']="import {defineSculptureElement} from './src/runtime/element.js';\n"+moduleConfig+"defineSculptureElement();for(const element of document.querySelectorAll('ribbon-sculpture'))element.configuration=configuration;\n";
  files['index.html']=shell(`<ribbon-sculpture interactive="${snapshot.options.interactive}" automatic="${snapshot.options.automatic}"></ribbon-sculpture>`,map+'<script type="module" src="main.js"></script>');
 }else{
  files['main.js']="import {mountSculpture} from './src/runtime/player.js';\n"+moduleConfig+`try{window.sculpture=mountSculpture(document.querySelector('canvas'),configuration,{...${opts},onError:error=>document.getElementById('message').textContent=error.message});}catch(error){document.getElementById('message').textContent='Sculpture unavailable: '+error.message;}\n`;
  files['index.html']=shell('<canvas></canvas>',map+'<script type="module" src="main.js"></script>');
 }
 files['standalone.html']=singleHTML(snapshot,c);
 if(target==='single-html')files['index.html']=files['standalone.html'];
 if(target==='react'){
  files['Sculpture.jsx']=c.reactSource;files['package-lock.json']=c.reactLock;files['integration.jsx']=codePreview(snapshot);delete files['integration.js'];
  files['main.jsx']=`import React from 'react';\nimport {createRoot} from 'react-dom/client';\nimport {SculptureCanvas} from './Sculpture.jsx';\n${moduleConfig}\ncreateRoot(document.getElementById('sculpture')).render(<React.StrictMode><SculptureCanvas configuration={configuration} interactive={${snapshot.options.interactive}} automatic={${snapshot.options.automatic}} /></React.StrictMode>);\n`;
  files['build.mjs']="import {build} from 'esbuild';\nawait build({entryPoints:['main.jsx'],bundle:true,outfile:'app.js',format:'iife',platform:'browser',target:'es2022',jsx:'automatic',define:{'process.env.NODE_ENV':'\"production\"'}});\n";
  files['package.json']=JSON.stringify({name:'ribbon-sculpture-consumer',private:true,type:'module',scripts:{build:'node build.mjs'},dependencies:{three:'0.187.0',react:'19.3.1','react-dom':'19.3.1','@react-three/fiber':'9.8.2'},devDependencies:{esbuild:'0.28.2'}},null,2);
  files['app.js']=c.react+'\nconst configuration='+scriptSafe(JSON.stringify(snapshot.configuration))+'; RibbonReact.mountReactSculpture(document.getElementById("sculpture"),configuration,'+opts+');';
  files['index.html']=shell('<div id="sculpture"></div>','<script src="app.js"></script>');
  delete files['main.js'];
 }
 for(const [name,text] of Object.entries(c.licenses))files['licenses/'+name.replaceAll('/','_')+'.txt']=text;
 files['dependencies.json']=JSON.stringify(target==='react'?c.dependencies:{three:'0.187.0'},null,2);
 files['README.md']=`# Ribbon Sculpture — ${target}\n\nOpen index.html through any static HTTP server (for example python3 -m http.server 8080). All browser dependencies are local: no editor, account, storage or network API. Relative paths support URL subdirectories. Use static HTTP for standalone.html too; direct file opening is not part of the tested contract. standalone.html is a complete single-file copy with inline JS, styles and configuration; it needs WebGL 2 and a CSP allowing inline scripts. A restrictive host must allow a hash/nonce or use the modular package.\n\nThe modular integration preview requires the accompanying src/ and vendor/ trees plus the import map in index.html. To copy a complete self-contained embed, use standalone.html. Its page fills its container; an iframe with an accessible title isolates styles. The single-file can be large. Never insert untrusted configuration as raw HTML.\n\nRuntime API: mountSculpture(canvas, configuration, {interactive, automatic, onError}) returns update, evaluate(time), resize, diagnostics and dispose. Dispose on unmount. Each web component instance owns its resources and accepts a validated configuration property; disconnect disposes and reconnect recreates it. Pointer drag/arrow keys remain available in reduced motion; auto-turntable, hover and wheel movement are suspended.\n\nReact: npm ci then npm run build rebuilds app.js using exact declared versions. The included app.js is already built for offline use. SculptureCanvas owns a dedicated Canvas; SculpturePipeline exclusively owns its host Canvas render pipeline using useFrame priority 1 and demand invalidation, with no competing RAF. Do not combine it with another scene/composer in the same Canvas. React/Fiber are consumer dependencies only. Host CSS must give the wrapper a height. The host needs alpha:true and premultipliedAlpha:false for transparent parity.\n\nRead fidelity.json, dependencies.json, manifest.json and licenses/. The manifest hashes every companion file except itself. Physical/glass/UV/transparent-bloom limitations are inherited from the editor. No authored animation or video is included.\n`;
 await checkpoint(context,'Hashing exported source package');
 const result=await finishPackage(files,report,target==='react'?c.dependencies:{three:'0.187.0'},context);return {...result,snippet:files['standalone.html'],preview:codePreview(snapshot)};
}
