// Optional release probe. Requires the three browser fixtures and local ffmpeg/ffprobe.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const rgb=(p,filter=[])=>execFileSync('ffmpeg',['-v','error','-i',p,...filter,'-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{maxBuffer:64*1024**2});
function diff(a,b){
 assert.equal(a.length,b.length);
 let total=0,peak=0;
 const bias=[0,0,0];
 for(let i=0;i<a.length;i++){
   const d=a[i]-b[i];
   peak=Math.max(peak,Math.abs(d));total+=Math.abs(d);bias[i%3]+=d;
 }
 return {mean:total/a.length,peak,bias:bias.map(x=>x*3/a.length)};
}
const report=[];
for(const name of ['mercury','nautilus','pleats']){
 const dir='.artifacts/m5/m8-'+name+'/';
 const {video:v}=read(dir+'fidelity.json');
 const file=dir+'sculpture.'+v.container;
 for(const item of read(dir+'manifest.json').files){
   const data=readFileSync(dir+item.path);
   assert.equal(data.length,item.bytes);assert.equal(createHash('sha256').update(data).digest('hex'),item.sha256);
 }
 const {streams,format,frames}=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_entries',
  'frame=best_effort_timestamp_time,key_frame:format=duration:stream=codec_name,width,height,pix_fmt,color_range,color_space,color_transfer,color_primaries,avg_frame_rate',file]));
 assert.equal(streams.length,1);
 const s=streams[0];
 assert.deepEqual([s.width,s.height,frames.length],[v.settings.width,v.settings.height,v.frames]);
 if(name==='mercury')assert.deepEqual([s.width,s.height,frames.length,v.fps],[1920,1080,300,30]);
 assert.equal(s.pix_fmt,'yuv420p');
 assert.equal(s.avg_frame_rate,v.fps+'/1');
 assert.equal(s.codec_name,v.container==='mp4'?'h264':v.codec.slice(0,4)==='vp09'?'vp9':'vp8');
 assert.equal(frames[0].key_frame,1);assert(Math.abs(Number(format.duration)-v.duration)<.002);
 const times=frames.map(f=>Number(f.best_effort_timestamp_time));
 const maxPtsErrorMs=1000*Math.max(...times.map((t,i)=>Math.abs(t-i/v.fps)));
 assert(maxPtsErrorMs<=1.01&&times.every((t,i)=>!i||t>times[i-1]));
 const indices=[0,1,Math.floor(v.frames/2),v.frames-1],len=s.width*s.height*3;
 const data=rgb(file,['-vf','select='+indices.map(i=>'eq(n\\,'+i+')').join('+'),'-fps_mode','passthrough']);
 assert.equal(data.length,indices.length*len);
 const decoded=indices.map((_,i)=>data.subarray(i*len,(i+1)*len));
 const reference=i=>rgb(dir+'ref-'+i+'.png');
 const refs=indices.map(reference),errors=refs.map((ref,j)=>diff(decoded[j],ref));
 assert(errors.every(e=>e.mean<8),'Check colour, orientation and frame correspondence');
 assert(refs[0].equals(reference(v.frames)),'Source endpoints differ');
 const seam=diff(decoded.at(-1),decoded[0]).mean,expected=diff(refs.at(-1),refs[0]).mean;
 assert(expected>0&&seam>0&&Math.abs(seam-expected)<5);
 report.push({name,...s,frames:frames.length,seconds:Number(format.duration),maxPtsErrorMs,
   first:times[0],last:times.at(-1),indices,errors,sourceSeam:expected,decodedSeam:seam,
   firstStep:diff(decoded[0],decoded[1]).mean,keyFrames:frames.filter(f=>f.key_frame).length});
}
console.log(JSON.stringify(report,null,2));
