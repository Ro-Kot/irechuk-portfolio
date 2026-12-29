(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = $('.motion-control');
  const starfield = $('.stars');
  const ship = $('.vessel');
  const universe = $('.universe');
  const picture = $('.horizon');
  // The flow rate is independent of the camera roll and spacecraft drift.
  const diskRate = 1.15;
  let disk = null;
  let playing = !reduce.matches;
  let raf = 0, start = 0, last = 0, time = 0, sized = 0;
  let suspended = ['#projects','#about','#contact'].includes(location.hash), iconTimer;
  let started=false, needsResize=true;
  const hull=ship.querySelector('img');

  // Until a scene is needed its image has no src, so a direct link only
  // downloads that scene. Keep one decode operation per image in flight.
  const decoding=new WeakMap(), decoded=new WeakMap();
  // Sending an HTMLImageElement directly to texImage2D can trigger a
  // second, synchronous WebP decode. Decode a Blob off the rendering path
  // and share the resulting bitmap across WebGL, the lens and Canvas.
  async function loadPlate(image,priority) {
    const url=image.dataset.src;
    const displayed=image===picture || image===hull;
    const remote=/^https?:$/.test(location.protocol);
    if(window.createImageBitmap && (remote || url.startsWith('data:'))) {
      try {
        const response=await fetch(url,{priority});
        if(!response.ok)throw Error('Image HTTP '+response.status);
        const blob=await response.blob();
        if(displayed)image.src=URL.createObjectURL(blob);
        const bitmap=await createImageBitmap(blob);
        if(displayed)await image.decode();
        return bitmap;
      } catch {
        // Some engines restrict fetch or ImageBitmap on local files.
      }
    }
    image.fetchPriority=priority;
    image.src=url;
    await image.decode();
    return image;
  }
  window.platePixels=image=>decoded.get(image);
  window.requestPlate=function requestPlate(image,priority='high') {
    if(decoding.has(image))return decoding.get(image);
    const queued=loadPlate(image,priority).then(source=>{
      decoded.set(image,source);
      return source;
    }).catch(error=>{
      decoding.delete(image);
      image.removeAttribute('src');
      throw error;
    });
    decoding.set(image,queued);
    return queued;
  };

  function stars() {
    window.drawStarfield(starfield, picture);
  }

  // The camera slowly rolls around the black hole while the spacecraft
  // drifts independently across the frame. The long, eased cycle matches
  // the measured movement of the reference without a discontinuous loop.
  function flight(t) {
    const cameraPhase=1-Math.cos(t*Math.PI/12);
    const roll=-.15-2.25*cameraPhase;
    universe.style.transform='rotate('+roll+'deg)';
    const drift=1-Math.cos(t*Math.PI/14);
    const horizontal=-11+17*drift;
    const vertical=1.8*drift+1.25*Math.sin(.28*t);
    const pitch=-.55-1.6*cameraPhase+.4*Math.sin(.36*t);
    ship.style.transform='translate3d('+(horizontal-50)+'%,'+(vertical-50)+'%,0) rotate('+pitch+'deg)';
  }

  function resize() {
    sized = 0;
    if(suspended) {needsResize=true;return;}
    needsResize=false;
    stars();
    if (disk) { disk.resize(); disk.draw(time*diskRate); }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    // A lower cadence avoids rendering duplicate frames on fast monitors.
    if (now - last < 1000/60 - .9) return;
    if (start) time += Math.min((now-start)/1000, .13);
    start = last = now;
    flight(time);
    disk?.draw(time*diskRate,now);
  }
  function sync() {
    cancelAnimationFrame(raf);
    start = last = 0;
    document.dispatchEvent(new Event('scenemotion'));
    toggle.toggleAttribute('data-stopped',!playing);
    toggle.setAttribute('aria-label', playing ? 'Приостановить анимацию' : 'Запустить анимацию');
    if (playing && !suspended && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function toggleMotion() {
    playing = !playing;
    toggle.setAttribute('data-feedback','');
    clearTimeout(iconTimer);
    iconTimer = setTimeout(()=>toggle.removeAttribute('data-feedback'),760);
    sync();
  }
  toggle.addEventListener('click',toggleMotion);
  reduce.addEventListener('change',()=> { playing = !reduce.matches; sync(); });
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && !event.repeat && !$('.viewport').inert &&
        (event.target === document.body || event.target.matches('main h1'))) {
      event.preventDefault();
      toggleMotion();
    }
  });

  window.orbitScene = {
    get moving() { return playing; },
    get software() { return !!disk?.software; },
    prepare,
    paintDisk() { disk?.draw(time*diskRate); },
    suspend(value) {
      if (value === suspended) return;
      suspended = value;
      if(!suspended) {
        prepare();
        if(needsResize)resize();
      }
      toggle.removeAttribute('data-feedback');
      sync();
    }
  };
  window.addEventListener('resize',()=>{ if (!sized) sized = requestAnimationFrame(resize); });
  window.addEventListener('pagehide',()=>cancelAnimationFrame(raf));
  window.addEventListener('pageshow',sync);
  function prepare(priority='high') {
    window.requestPlate(hull,priority).catch(()=>{});
    if(!started) {
      started=true;
      flight(0);
    }
    return window.requestPlate(picture,priority).then(launch).catch(()=>{});
  }
  function launch(texture) {
    if (disk || !window.createAccretionDisk || !picture.naturalWidth) return;
    disk = window.createAccretionDisk($('.plasma'),texture);
    disk.resize();
    disk.draw(time*diskRate);
    picture.setAttribute('data-ready','');
  }
  if(!suspended) {prepare();resize();}
  sync();
})();
