// Development writes local PNGs; a static export offers ordinary downloads.
// No server endpoint is required by the exported playground.
export function createCaptureStore(document=globalThis.document){
  const download=document.querySelector('meta[name="capture-mode"]')?.content==='download';
  const urls=new Map();
  const url=name=>urls.get(name)||`assets/captures/${name}.png`;
  return {
    download,url,
    async save(name,blob){
      if(!blob)throw new Error('Could not encode the sculpture image');
      if(download){
        if(urls.has(name))URL.revokeObjectURL(urls.get(name));
        const address=URL.createObjectURL(blob);urls.set(name,address);
        const link=document.createElement('a');link.href=address;link.download=`sculpt98-${name}.png`;
        document.body.append(link);link.click();link.remove();
      }else{
        const response=await fetch(new URL(`capture?name=${name}`,document.baseURI),{method:'POST',headers:{'Content-Type':'image/png'},body:blob});
        if(!response.ok)throw new Error('Could not save sculpture capture');
        urls.set(name,`assets/captures/${name}.png?t=${Date.now()}`);
      }
      return url(name);
    },
    dispose(){if(download)for(const address of urls.values())URL.revokeObjectURL(address);urls.clear();},
  };
}
