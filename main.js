(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = $('.motion-control');
  const starfield = $('.stars');
  const ship = $('.vessel');
  const canvas = $('.exhaust');
  const ctx = canvas.getContext('2d');
  const picture = $('.horizon');
  // Keep accretion independent of station-keeping and exhaust timing.
  const diskRate = 1.55;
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

  // The two emitters are fixed to the bright apertures on the ship texture.
  // Axial shock cells and the outer plume travel aft in hull coordinates.
  function light(x, y, w, h, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0, 'rgba('+color+','+alpha+')');
    g.addColorStop(.38, 'rgba('+color+','+alpha*.48+')');
    g.addColorStop(1, 'rgba('+color+',0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }

  function nozzle(x, y, t, offset) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(-.128);
    const q = t * 11.6 + offset;
    const throttle = .94 + .072*Math.sin(q*1.6) + .038*Math.sin(q*2.7+.3) + .05*Math.sin(t*5.7);
    const length = 172*throttle;
    light(26,0,97,46,'255,91,9',.24*throttle);
    light(6,0,41,23,'255,133,33',.53*throttle);
    light(80,0,165,11,'255,127,12',.35);
    // Warm rarefied gas envelope, then the narrow incandescent jet.
    for (let layer = 0; layer < 3; layer++) {
      const len = length * [1.32, .94, .50][layer];
      const width = [16,9,6.6][layer];
      const grad = ctx.createLinearGradient(0,0,len,0);
      grad.addColorStop(0, ['#ff761ca1','#ffbc48ef','#fffff8'][layer]);
      grad.addColorStop(.25, ['#fe641044','#ff851bcc','#fff2c6de'][layer]);
      grad.addColorStop(.65, ['#fe481017','#ff6d0758','#ffaa3a8b'][layer]);
      grad.addColorStop(1,'#ff630000');
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let edge = 1; edge >= -1; edge -= 2) {
        for (let j = 0; j <= 32; j++) {
          const s = edge===1 ? j/32 : 1-j/32;
          const wobble = s * (2.6*Math.sin(10*s-q)+1.4*Math.cos(23*s-1.6*q));
          const spread = (.86 + .15*Math.sin(16*s-.68*q+layer) + .08*Math.cos(40*s-q+edge)) *
             (1 + .68*Math.sin(3.14*Math.pow(s,.58))) * (1-s);
          ctx.lineTo(s*len, wobble + edge*width*spread);
        }
      }
      ctx.fill();
    }
    for (let k=0;k<4;k++) {
      const s = (k + (t*3.1+offset)%1) / 4;
      light(14+length*.68*s, 0, 18*(1-.5*s), 5*(1-.67*s), '255,219,140', .53*(1-s)*Math.sin(Math.PI*s));
    }
    light(1,0,16,14,'255,240,185',1);
    light(2,0,10,10,'255,255,255',1);
    ctx.restore();
  }

  function flight(t) {
    // Slow station-keeping in the camera frame with a little pitch lag.
    // Percentages are measured against the ship, so the drift scales with it.
    const surge = 3.2*Math.sin(.53*t) + 1.15*Math.sin(.91*t+.28);
    const heave = 9.6*Math.sin(.86*t+.19) + 3.8*Math.sin(.365*t-.61);
    const pitch = 1.78*Math.sin(.86*t-.68) + .58*Math.sin(.49*t+.9);
    ship.style.transform = 'translate3d(' + (surge-50) + '%,' + (heave-50) + '%,0) rotate(' + pitch + 'deg)';
    ctx.clearRect(0,0,400,160);
    ctx.globalCompositeOperation = 'lighter';
    nozzle(64.1,91.4,t,0);
    nozzle(66.6,113.8,t,1.93);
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
