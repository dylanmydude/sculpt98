import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDefaultConfiguration} from '../src/configuration/legacy.js';
import {selectBackground} from '../src/configuration/appearance.js';
import {cloneConfiguration} from '../src/configuration/schema.js';
import {finishPixels} from '../src/appearance/finishes.js';
import {exhibit} from '../demo/exhibits.js';
import {videoFrameAt,encoderConfig,supportsVideo} from '../src/exports/video-plan.js';
import {createExportSnapshot,inspectExport} from '../src/exports/job.js';
import {exportVideo} from '../src/exports/video.js';

const d=exhibit('liquid-1');d.animation.rate=2;
const before=JSON.stringify(d),make=(options={},doc=d)=>createExportSnapshot(doc,{target:'video',...options});
for(const fps of [24,30,60]){
 const snapshot=make({fps,width:1920,height:1080,duration:10});
 const o=snapshot.options,report=inspectExport(snapshot);
 assert.equal(o.frames,10*fps);
 assert(report.estimate.video.matchingEndpoints);
 assert.equal(report.estimate.video.outputBytes,7500000);
 let pts=0;
 for(let i=0;i<o.frames;i++){
  const frame=videoFrameAt(o,i);
  assert.equal(frame.timestamp,pts);
  assert.equal(pts,Math.round(i*1e6/fps));
  assert(frame.time<o.end);
  pts+=frame.duration;
 }
 assert.equal(pts,10e6);assert.throws(()=>videoFrameAt(o,o.frames));
 assert.throws(()=>videoFrameAt(o,-1));assert.throws(()=>videoFrameAt(o,.1));
 const ranged=make({time:2,end:8,fps});
 assert.equal(ranged.options.duration,3);
 assert.equal(videoFrameAt(ranged.options,0).time,2);
 assert.equal(videoFrameAt(ranged.options,3*fps/2).time,5);
 assert(!inspectExport(ranged).estimate.video.matchingEndpoints);
 assert.equal(videoFrameAt(ranged.options,0).time,2);
 assert(encoderConfig({...o,codec:'avc'}).codec.startsWith('avc1.'));
}
for(const opts of [{width:853},{width:1920,height:1082},{height:32},{height:NaN},{fps:25},{codec:'opus'},{codec:['vp9']},
 {bitrate:0},{bitrate:1.5},{bitrate:Infinity},{bitrate:32000000,duration:30},{duration:0},{duration:61},
 {fps:60,duration:31},{end:13},{time:1,end:1},{time:-1},{end:NaN},{background:'transparent'}])assert.throws(()=>make(opts));
assert.throws(()=>make({},selectBackground(d,'transparent')),/opaque/);
const legacy=createDefaultConfiguration();
assert(!legacy.interaction.turntable);
assert(make({includeRotation:true},legacy).configuration.interaction.turntable);
assert(!legacy.interaction.turntable);
assert.equal(JSON.stringify(d),before);
assert.equal(await supportsVideo(make().options,{}),false);
assert.equal(await supportsVideo(make().options,{VideoFrame:class{},VideoEncoder:{isConfigSupported:()=>{throw Error('denied');}}}),false);
await assert.rejects(exportVideo(make(),{memoryBudget:1}),/memory/);
await assert.rejects(exportVideo(make(),{signal:AbortSignal.abort()}),{name:'AbortError'});
if(!globalThis.VideoEncoder)await assert.rejects(exportVideo(make()),/unavailable/);
const pixels=finishPixels('scratched',16);
assert.equal(createHash('sha256').update(pixels.normal).update(pixels.roughness).digest('hex'),'e786a624e92d6594f094c26f91dd8148f528986726e1becc4c9e1d3a0a8788ca');
for(const property of ['x',Symbol('x')]){
 const invalid=cloneConfiguration(d);
 Object.defineProperty(invalid.sculpture,property,{value:'hidden'});
 assert.throws(()=>cloneConfiguration(invalid),/Non-enumerable|Symbol/);
}
console.log('PASS: exact timestamps, clip rates/ranges, loop endpoints, bounds, budgets, codec failure, cancellation, scratch texture bytes and validation safeguards.');
