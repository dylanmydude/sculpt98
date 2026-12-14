import {createRenderSession} from '../src/runtime/renderer.js';
import {selectGeometry} from '../src/configuration/geometry.js';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {advancedFamilies,GEOMETRIES} from '../src/geometry/descriptors.js';
import {parseConfiguration} from '../src/configuration/schema.js';
const examples=await(await fetch(new URL('../demo/geometries.json',import.meta.url))).json(),select=document.getElementById('family'),gallery=document.getElementById('gallery'),status=document.getElementById('status');
for(const [type,d] of Object.entries(advancedFamilies))d.presets.forEach((_,i)=>{
 examples[type+'-'+i]=selectGeometry(createDefaultConfiguration(),type,i);
});
for(const [key,d] of [...Object.entries(GEOMETRIES),['stack',{label:'Modifier combinations'}]]){const option=document.createElement('option');option.value=key;option.textContent=d.label;select.append(option);}
const canvas=document.createElement('canvas');document.body.append(canvas);const session=createRenderSession({canvas,configuration:parseConfiguration(JSON.stringify(examples['star-0']))});session.resize(480,480,1);
function render(){gallery.replaceChildren();for(const [key,configuration] of Object.entries(examples)){if(select.value==='stack'?!key.startsWith('stack-'):key.startsWith('stack-')||configuration.sculpture.generator.type!==select.value)continue;session.update(configuration);session.draw();const section=document.createElement('section'),title=document.createElement('h2'),image=document.createElement('img');section.className='study';title.textContent=configuration.metadata.name;image.alt=configuration.metadata.name;image.src=canvas.toDataURL('image/png');section.append(title,image);gallery.append(section);}status.textContent='Ready · Versioned configurations · Shared runtime · Fixed lighting and camera · CPU geometry';}
select.addEventListener('change',render);window.addEventListener('pagehide',()=>session.dispose(),{once:true});render();
