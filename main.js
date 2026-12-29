(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = $('.motion-control');
  const starfield = $('.stars');
  const ship = $('.vessel');
  const universe = $('.universe');
  const plate = $('.sky');
  let cameraAngle=-.15,diskElement=$('.plasma');
  let plateAnimation,diskAnimation,orbit,lastRoll=-Infinity;
  let steadyCamera=false, slowFrames=0, cameraSamples=0;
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

  // The panoramic plate and moving radiance share the same camera pivot.
  // Compositor animations let the slow camera roll continue independently
  // of shader frame cadence, with no per-frame layout or style recalculation.
  function cameraAnimation(element,isPlate) {
    if(steadyCamera||!element.animate)return null;
    const translate=isPlate?'translate(-100%, -50%) ':'';
    const animation=element.animate([
      {transform:translate+'rotate(-.15deg)'},
      {transform:translate+'rotate(-4.65deg)'}
    ],{duration:12000,easing:'ease-in-out',direction:'alternate',iterations:Infinity,fill:'both'});
    animation.pause();
    animation.currentTime=!isPlate&&plateAnimation?plateAnimation.currentTime:time*1000;
    return animation;
  }
  function syncCamera() {
    for(const animation of [plateAnimation,diskAnimation]){
      if(!animation)continue;
      if(playing&&!suspended&&!document.hidden)animation.play();
      else animation.pause();
    }
  }
  function cameraGeometry() {
    const px=universe.clientWidth*.96,py=universe.clientHeight*.52;
    const left=plate.offsetLeft-plate.offsetWidth,top=plate.offsetTop-plate.offsetHeight/2;
    plate.style.transformOrigin=(px-left)+'px '+(py-top)+'px';
    const updated=disk?.element||$('.plasma');
    if(updated!==diskElement){diskAnimation?.cancel();diskAnimation=null;diskElement=updated;}
    if(diskElement.style.left){
      diskElement.style.transformOrigin=(px-parseFloat(diskElement.style.left))+'px '+(py-parseFloat(diskElement.style.top))+'px';
      if(!diskAnimation)diskAnimation=cameraAnimation(diskElement,false);
    }
    if(!plateAnimation)plateAnimation=cameraAnimation(plate,true);
    // The projected orbit is an ellipse tilted towards the observer. The
    // ship begins on its visible lower-left arc and spirals very slowly in.
    const holeX=universe.offsetLeft+left+plate.offsetWidth*1771/1672;
    const holeY=universe.offsetTop+top+plate.offsetHeight*477/941;
    const x=ship.offsetLeft-holeX,y=(ship.offsetTop-holeY)/.56;
    orbit={radius:Math.hypot(x,y),angle:Math.atan2(y,x),x,y};
    lastRoll=-Infinity;
    syncCamera();
  }
  function flight(t) {
    if(disk&&diskElement!==disk.element)cameraGeometry();
    if(!steadyCamera&&!plateAnimation && t-lastRoll>=.031){
      cameraAngle=-.15-2.25*(1-Math.cos(t*Math.PI/12));
      plate.style.transform='translate(-100%, -50%) rotate('+cameraAngle+'deg)';
      diskElement.style.transform='rotate('+cameraAngle+'deg)';
      lastRoll=t;
    }
    if(!orbit)return;
    const advance=.25*Math.atan(t/39)+.009*Math.sin(t*.038);
    const contraction=1-.12*(1-Math.exp(-t/92));
    const angle=orbit.angle-advance,r=orbit.radius*contraction;
    const dx=r*Math.cos(angle)-orbit.x;
    const dy=(r*Math.sin(angle)-orbit.y)*.56;
    const spin=-.8*t-.3*Math.sin(t*.13);
    const scale=1-.065*(1-Math.exp(-t/85));
    ship.style.transform='translate3d(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px),0) rotate('+spin+'deg) scale('+scale+')';
  }

  // Large rotated layers are unusually expensive in software compositors.
  // If sustained measured frame delivery is very poor, keep the camera
  // level while accretion and the ship's orbit continue in full motion.
  function measureCamera(elapsed) {
    if(steadyCamera||innerWidth*innerHeight*(devicePixelRatio||1)**2<3200000||elapsed<5||elapsed>1200)return;
    cameraSamples++;
    if(elapsed>80)slowFrames++;
    if(cameraSamples<10)return;
    if(slowFrames>=8){
      steadyCamera=true;
      plateAnimation?.cancel();diskAnimation?.cancel();
      plateAnimation=diskAnimation=null;
      cameraAngle=0;
      plate.style.transform='translate(-100%, -50%)';
      diskElement.style.transform='none';
    }
    cameraSamples=slowFrames=0;
  }

  function resize() {
    sized = 0;
    if(suspended) {needsResize=true;return;}
    needsResize=false;
    stars();
    if(steadyCamera&&innerWidth*innerHeight*(devicePixelRatio||1)**2<3200000){steadyCamera=false;cameraSamples=slowFrames=0;}
    if (disk) { disk.resize(); disk.draw(time*diskRate); }
    cameraGeometry();
    flight(time);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    // A lower cadence avoids rendering duplicate frames on fast monitors.
    if (now - last < 1000/60 - .9) return;
    if(start){
      measureCamera(now-start);
      time+=Math.min((now-start)/1000,.5);
    }
    start = last = now;
    flight(time);
    disk?.draw(time*diskRate,now);
  }
  function sync() {
    cancelAnimationFrame(raf);
    start = last = 0;
    syncCamera();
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
    get steadyCamera() { return steadyCamera; },
    get cameraAngle() {
      if(!plateAnimation)return cameraAngle;
      const value=new DOMMatrix(getComputedStyle(plate).transform);
      return Math.atan2(value.b,value.a)*180/Math.PI;
    },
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
    cameraGeometry();
    flight(time);
    disk.draw(time*diskRate);
    picture.setAttribute('data-ready','');
  }
  if(!suspended) {prepare();resize();}
  sync();
})();
