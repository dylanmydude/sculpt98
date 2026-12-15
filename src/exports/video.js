import {createRenderSession} from '../runtime/renderer.js';
import {cloneConfiguration} from '../configuration/schema.js';
import {abort,checkpoint,configurationText,inspectExport} from './job.js';
import {finishPackage} from './files.js';
import {codecs,encoderConfig,maxQueue,maxVideoBytes,supportsVideo,videoFrameAt} from './video-plan.js';

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const unsupported='This video encoder is unavailable at these settings. Try another codec, a smaller size or a code export.';

// WebCodecs callbacks arrive in decode order. Preserve that order at the muxer,
// but identify frames by presentation timestamp (including reordered AVC).
export async function exportVideo(snapshot,context={}){
 const {options:o,configuration}=snapshot,{signal}=context;
 if(o.target!=='video')throw new Error('Expected a video snapshot.');
 const report=inspectExport(snapshot),ext=codecs[o.codec].ext;
 if(report.estimate.video.workingBytes>(context.memoryBudget??768*1024**2))
   throw new Error('Estimated video memory exceeds the budget. Reduce resolution, bitrate or duration.');
 await checkpoint(context,'Checking video encoder');
 if(!await supportsVideo(o))throw new Error(unsupported);
 const {Output,BufferTarget,WebMOutputFormat,Mp4OutputFormat,EncodedVideoPacketSource,EncodedPacket}=await import('../../assets/video-muxer.js');
 const config=cloneConfiguration(configuration),canvas=document.createElement('canvas');
 config.render.quality.maxPixels=o.width*o.height;config.render.quality.maxDpr=1;
 const settings=encoderConfig(o),target=new BufferTarget();
 const output=new Output({target,format:ext==='webm'?new WebMOutputFormat():new Mp4OutputFormat({fastStart:false})});
 const packets=new EncodedVideoPacketSource(o.codec);
 output.addVideoTrack(packets,{frameRate:o.fps});
 let session,encoder,error,chain=Promise.resolve(),pending=0,bytes=0,peakQueue=0,peakPackets=0,closed=0,finished=false;
 const received=new Set();
 function guard(){abort(signal);if(error)throw error;}
 function failed(reason){error??=new Error('Video export failed. '+reason.message+' Try a lower resolution or another codec.');}
 function chunkReady(chunk,metadata){
   if(signal?.aborted||error)return;
   try{
     const index=Math.round(chunk.timestamp*o.fps/1e6);
     if(received.has(index)||videoFrameAt(o,index).timestamp!==chunk.timestamp)throw new Error('Unexpected frame timestamp.');
     received.add(index);
     bytes+=chunk.byteLength;
     if(bytes>maxVideoBytes)throw new Error('Encoded data exceeds 48 MiB. Reduce bitrate or duration.');
     const packet=EncodedPacket.fromEncodedChunk(chunk).clone({timestamp:index/o.fps,duration:1/o.fps});
     peakPackets=Math.max(peakPackets,++pending);
     chain=chain.then(()=>{guard();return packets.add(packet,metadata);}).catch(failed).finally(()=>pending--);
   }catch(e){failed(e);}
 }
 function closeEncoder(){if(encoder&&encoder.state!=='closed')encoder.close();}
 // Avoid retaining a stalled job indefinitely. Check cancellation while the codec drains.
 async function drain(){
   const start=performance.now();
   while(encoder.encodeQueueSize>=maxQueue||pending>=maxQueue){
     guard();
     if(performance.now()-start>30000)throw new Error('Encoder stalled. Reduce resolution or try another codec.');
     await wait(4);
   }
   guard();
 }
 async function flush(){
   let done=false;
   encoder.flush().then(()=>{done=true;},failed);
   const start=performance.now();
   while(!done){
     guard();
     if(performance.now()-start>60000)throw new Error('Encoder did not finish. Try another codec.');
     await wait(8);
   }
   await chain;guard();
 }
 const started=performance.now();
 signal?.addEventListener('abort',closeEncoder,{once:true});
 try{
   await checkpoint(context,'Allocating a separate video renderer');
   session=createRenderSession({canvas,configuration:config});
   const gl=session.renderer.getContext(),limit=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE));
   const dims=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
   if(o.width>Math.min(dims[0],limit)||o.height>Math.min(dims[1],limit)||session.sculpture.diagnostics.vertices>500000)
     throw new Error('Video exceeds GPU or geometry limits. Reduce resolution or mesh quality.');
   session.resize(o.width,o.height,1);
   await output.start();guard();
   encoder=new VideoEncoder({output:chunkReady,error:failed});
   encoder.configure(settings);
   for(let i=0;i<o.frames;i++){
     await drain();
     const {time,timestamp,duration}=videoFrameAt(o,i);
     session.draw({time});
     if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR||gl.drawingBufferWidth!==o.width||gl.drawingBufferHeight!==o.height)
       throw new Error('GPU could not render this frame. Try a smaller video.');
     // The canvas buffer is transient. Capture in the same task as draw.
     const frame=new VideoFrame(canvas,{timestamp,duration,alpha:'discard'});
     try{encoder.encode(frame,{keyFrame:i%(2*o.fps)===0});}
     finally{frame.close();closed++;}
     peakQueue=Math.max(peakQueue,encoder.encodeQueueSize);
     context.onFrame?.(i+1,o.frames);
     if(i%3===0||i+1===o.frames)await checkpoint(context,'Encoding frame '+(i+1)+' of '+o.frames);
     // Bound the encoder's internal lookahead even when its public queue is empty.
     if((i+1)%(2*o.fps)===0&&i+1<o.frames)await flush();
   }
   await checkpoint(context,'Finishing video');
   await flush();
   if(received.size!==o.frames)throw new Error('Missing encoded frames. Try another codec.');
   packets.close();await output.finalize();finished=true;guard();
   if(!target.buffer?.byteLength||target.buffer.byteLength>maxVideoBytes)throw new Error('Invalid video size. Reduce bitrate or duration.');
   report.video={container:ext,codec:settings.codec,settings,frames:o.frames,fps:o.fps,duration:o.duration,
     sourceRange:[o.time,o.end],sampling:'start + (end - start) * frame / frames',timebase:'microseconds, rounded per timestamp',
     opaque:true,audio:false,bytes:target.buffer.byteLength,peakQueue,peakPackets,closedFrames:closed,
     elapsedMs:Math.round(performance.now()-started)};
 }finally{
   signal?.removeEventListener('abort',closeEncoder);
   closeEncoder();session?.dispose();canvas.width=canvas.height=1;
   if(!finished)await output.cancel().catch(()=>{});
 }
 await checkpoint(context,'Preparing video and configuration');
 const data=new Uint8Array(target.buffer);
 const files={['sculpture.'+ext]:data,'configuration.json':configurationText(snapshot),
   'README.txt':'Silent opaque video. See fidelity.json for frame timing, range, encoder settings and limitations. Open configuration.json in Sculpt98 to edit the source.\n'};
 const result=await finishPackage(files,report,{three:'0.187.0',mediabunny:'1.66.7'},context);
 abort(signal);
 return {...result,video:new Blob([data],{type:'video/'+ext}),extension:ext};
}
