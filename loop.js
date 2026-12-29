// Feed successive copies of the same fragmented MP4 to one decoder.
// Each copy starts at the next frame, without a seek through time zero.
window.createDiskLoop = function createDiskLoop(video, sync) {
  const period=246/30;
  let active;
  function reset(){
    if(!active)return;
    const {abort,address,advance}=active;
    active=null;
    abort.abort();
    video.removeEventListener('timeupdate',advance);
    URL.revokeObjectURL(address);
  }
  function load(url,ultra,start) {
    reset();
    const mime='video/mp4; codecs="avc1.6400'+(ultra?'33':'32')+'"';
    function native(){
      const switching=!!active;
      const position=video.currentTime%period || start;
      reset();
      video.loop=true;
      video.src=url;
      if(position>0)video.currentTime=position;
      // Changing src cancels play() if the streaming decoder failed to
      // start. Reapply the current visibility and pause state in that case.
      if(switching)sync();
    }
    if(!window.MediaSource?.isTypeSupported(mime) ||
       (location.protocol==='file:' && !url.startsWith('data:'))){
      native();
      return;
    }
    const source=new MediaSource();
    const address=URL.createObjectURL(source);
    const abort=new AbortController();
    const job=active={address,abort,advance};
    let buffer,bytes,next=0,starting=true;
    function advance() {
      if(active!==job || source.readyState!=='open' || !buffer || buffer.updating || !bytes)return;
      try {
        if(starting && next>0){
          starting=false;
          if(start>0)video.currentTime=start;
        }
        // Keep decoder memory bounded even if the tab stays open for hours.
        if(buffer.buffered.length && video.currentTime-buffer.buffered.start(0)>period+4){
          buffer.remove(0,video.currentTime-3);
        } else if(next-video.currentTime<3.5){
          buffer.timestampOffset=next;
          buffer.appendBuffer(bytes);
          next+=period;
        }
      } catch { native(); }
    }
    source.addEventListener('sourceopen',async()=>{
      if(active!==job)return;
      try {
        buffer=source.addSourceBuffer(mime);
        buffer.addEventListener('error',()=>{if(active===job)native();});
        buffer.addEventListener('updateend',advance);
        const response=await fetch(url,{signal:abort.signal});
        if(!response.ok)throw Error('Disk unavailable');
        const clip=await response.arrayBuffer();
        if(active!==job)return;
        bytes=new Uint8Array(clip);
        advance();
      } catch { if(active===job)native(); }
    },{once:true});
    video.loop=false;
    video.addEventListener('timeupdate',advance);
    video.src=address;
  }
  return {load,period};
};
