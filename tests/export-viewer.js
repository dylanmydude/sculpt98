(async()=>{const report={engine:'Babylon.js 9.39.0',fixtures:[]};let engine,scene;try{
 const canvas=document.getElementById('canvas');engine=new BABYLON.Engine(canvas,true,{preserveDrawingBuffer:true});scene=new BABYLON.Scene(engine);scene.useRightHandedSystem=true;scene.clearColor=new BABYLON.Color4(.035,.045,.065,1);const camera=new BABYLON.FreeCamera('Viewer',new BABYLON.Vector3(0,0,8.8),scene);camera.setTarget(BABYLON.Vector3.Zero());camera.fov=36*Math.PI/180;new BABYLON.HemisphericLight('Fill',new BABYLON.Vector3(0,1,0),scene).intensity=.8;new BABYLON.DirectionalLight('Key',new BABYLON.Vector3(-1,-1,-1),scene).intensity=3;
 const faces=[];for(let f=0;f<6;f++){const data=new Uint8Array(64*64*4);for(let y=0;y<64;y++)for(let x=0;x<64;x++){const i=(y*64+x)*4,v=(x>12&&x<32&&y>8&&y<55)?255:25;data[i]=data[i+1]=data[i+2]=v;data[i+3]=255;}faces.push(data);}scene.environmentTexture=new BABYLON.RawCubeTexture(scene,faces,64,BABYLON.Engine.TEXTUREFORMAT_RGBA,BABYLON.Engine.TEXTURETYPE_UNSIGNED_BYTE,true,false,BABYLON.Texture.TRILINEAR_SAMPLINGMODE);scene.environmentTexture.gammaSpace=false;
 const motion=new URLSearchParams(location.search).has('animated')?['mixed','vertex','rings','hover'].flatMap(n=>['m6-'+n+'-glb','m6-'+n+'-gltf']):[];
 const advanced=new URLSearchParams(location.search).has('advanced')?['liquid','inflated','shell','gyroid','origami'].flatMap(n=>['m7-'+n+'-glb','m7-'+n+'-gltf']):[];
 for(const name of ['physical-glb','physical-gltf','legacy-glb','glass-glb','rings-glb','turntable-glb',...motion,...advanced]){const ext=name.endsWith('gltf')?'gltf':'glb',container=await BABYLON.LoadAssetContainerAsync('../'+name+'/sculpture.'+ext,scene);container.addAllToScene();
 if(name.startsWith('m7-')){
  if(!container.animationGroups.length)throw new Error('Missing transform clip '+name);
  if(!container.materials.some(m=>m.bumpTexture))throw new Error('Missing finish '+name);
  if(/gyroid|shell/.test(name)&&!container.materials.some(m=>m.albedoTexture&&m.metallicTexture))throw new Error('Missing patina '+name);
 }
 if(name.startsWith('m6-')){
   const group=container.animationGroups[0];
   if(!group)throw new Error('Missing authored animation '+name);
   group.start(false);group.pause();group.goToFrame(group.from+.3*(group.to-group.from));
   if(/rings|vertex/.test(name)&&!container.meshes.some(m=>m.morphTargetManager?.getTarget(0)?.influence>0))throw new Error('Missing weight animation '+name);
 }
 await scene.whenReadyAsync();scene.activeCamera=camera;scene.render();scene.render();const vertices=container.meshes.reduce((n,m)=>n+m.getTotalVertices(),0),materials=container.materials.map(m=>({type:m.getClassName(),normalMap:!!m.bumpTexture,refraction:!!m.subSurface?.isRefractionEnabled,anisotropy:!!m.anisotropy?.isEnabled}));if(!vertices)throw new Error('Empty '+name);if(name==='turntable-glb'&&!container.animationGroups.length)throw new Error('Missing turntable');if(name==='glass-glb'&&!materials.some(m=>m.refraction))throw new Error('Missing glass');if(name.startsWith('physical')&&!materials.some(m=>m.normalMap&&m.anisotropy))throw new Error('Missing finish');report.fixtures.push({name,vertices,materials,animations:container.animationGroups.length});const fig=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');img.src=canvas.toDataURL('image/png');img.alt=name;caption.textContent=name;fig.append(img,caption);document.getElementById('gallery').append(fig);container.removeAllFromScene();container.dispose();}
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;}finally{scene?.dispose();engine?.dispose();document.getElementById('results').textContent=JSON.stringify(report,null,2);}})();
