(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = $('.motion-control');
  const viewport = $('.viewport');
  const poster = $('.horizon');
  const movie = $('.shot video');
  const stars = $('.stars');
  let playing = !reduce.matches;
  let suspended = ['#projects','#about','#contact'].includes(location.hash.split('/')[0]);
  let resized = 0, iconTimer, request = 0;
  let dirty = true, retryStandard = false;
  let resizeTimer;

  // The UHD source excludes the strips that are outside a wide viewport.
  // Never request both video sizes on page load.
  const lightVideo=new URLSearchParams(location.search).get('quality')==='hd';
  function useUltra() {
    return !lightVideo && !retryStandard && !navigator.connection?.saveData &&
      innerWidth >= innerHeight*1.53 && innerHeight*devicePixelRatio >= 1050 &&
      !!movie.canPlayType('video/mp4; codecs="avc1.640033"');
  }
  const diskLoop=window.createDiskLoop(movie,sync);
  const traffic=window.createTraffic($('.traffic'));
  let ship, raf=0, epoch=0, elapsed=0, lastDraw=0;
  function frame(now){
    raf=requestAnimationFrame(frame);
    if(now-lastDraw<1000/30-1)return;
    lastDraw=now;
    const time=elapsed+(now-epoch)/1000;
    ship.render(time);
    traffic.render(time);
  }
  function motion(run){
    // Use active time, independent of the video decoder and its loop.
    if(!run && raf){
      elapsed+=(performance.now()-epoch)/1000;
      cancelAnimationFrame(raf);
      raf=0;
    } else if(run && !raf){
      epoch=performance.now();
      raf=requestAnimationFrame(frame);
    }
  }
  function selectMovie() {
    const ultra=useUltra();
    if (movie.hasAttribute('src') && movie.hasAttribute('data-ultra')===ultra) return;
    const start=movie.currentTime%diskLoop.period;
    movie.removeAttribute('data-live');
    movie.toggleAttribute('data-ultra',ultra);
    if(!playing && start>0) movie.preload='auto';
    diskLoop.load(ultra ? movie.dataset.ultraSrc : movie.dataset.src,ultra,start);
  }

  // Direct links to chapters never need the panoramic movie. On a slow
  // connection the matching first frame stays visible until playback starts.
  function prepare(priority='high') {
    if (!poster.hasAttribute('src')) {
      poster.fetchPriority=priority;
      poster.src=poster.dataset.src;
    }
  }
  function resize() {
    resized=0;
    dirty=true;
    if (suspended) return;
    window.drawStarfield(stars,poster);
    if(!ship)ship=window.createVessel($('.vessel'));
    ship.layout();
    const time=elapsed+(raf?(performance.now()-epoch)/1000:0);
    ship.render(time);
    traffic.layout();
    if(time>0)traffic.render(time);
    dirty=false;
  }
  document.addEventListener('restorevessel',()=>{ship=null;resize();});
  function updateButton() {
    toggle.toggleAttribute('data-stopped',!playing);
    toggle.setAttribute('aria-label',playing?'Приостановить анимацию':'Запустить анимацию');
  }
  function sync() {
    const id=++request;
    updateButton();
    motion(playing && !suspended && !document.hidden);
    if (suspended || document.hidden) {
      movie.pause();
      return;
    }
    if (!playing) movie.pause();
    prepare();
    if (dirty) resize();
    movie.muted=true;
    if(playing || movie.hasAttribute('src')) selectMovie();
    if(id!==request || !playing)return;
    movie.play().catch(() => {
      if(id!==request || movie.error) return;
      motion(false);
      playing=false;
      updateButton();
    });
  }
  movie.addEventListener('playing',()=>movie.setAttribute('data-live',''));
  movie.addEventListener('error',()=>{
    movie.removeAttribute('data-live');
    if(movie.hasAttribute('data-ultra')){
      retryStandard=true;
      sync();
      return;
    }
    motion(false);
    playing=false;
    updateButton();
  });
  function toggleMotion() {
    playing=!playing;
    toggle.setAttribute('data-feedback','');
    clearTimeout(iconTimer);
    iconTimer=setTimeout(()=>toggle.removeAttribute('data-feedback'),760);
    sync();
  }
  function cinema(on) {
    viewport.toggleAttribute('data-cinema',on);
    if(!on && location.hash==='#scene') history.replaceState(null,'','#home');
  }
  cinema(location.hash==='#scene');
  window.addEventListener('hashchange',()=>cinema(location.hash==='#scene'));
  viewport.addEventListener('click',()=>{
    if(viewport.hasAttribute('data-cinema')) cinema(false);
  });
  toggle.addEventListener('click',toggleMotion);
  reduce.addEventListener('change',()=>{ playing=!reduce.matches;sync(); });
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('keydown',event=>{
    if(event.repeat || viewport.inert || suspended || event.ctrlKey || event.altKey || event.metaKey) return;
    if(event.code==='KeyH')cinema(!viewport.hasAttribute('data-cinema'));
    if(event.key==='Escape')cinema(false);
    if(event.code==='Space' && (event.target===document.body || event.target.matches('main h1'))) {
      event.preventDefault();
      toggleMotion();
    }
  });
  window.orbitScene={
    get moving(){return playing;},
    prepare,
    suspend(value) {
      if(value===suspended)return;
      suspended=value;
      if(!suspended && dirty)resize();
      toggle.removeAttribute('data-feedback');
      sync();
    }
  };
  window.addEventListener('resize',()=>{
    if(!resized)resized=requestAnimationFrame(resize);
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>{
      if(!suspended && movie.hasAttribute('src') && useUltra()!==movie.hasAttribute('data-ultra')){
        sync();
      }
    },220);
  });
  movie.addEventListener('seeked',()=>{
    if(movie.readyState>=2) movie.setAttribute('data-live','');
  });
  window.addEventListener('pagehide',()=>{ ++request;motion(false);movie.pause(); });
  window.addEventListener('pageshow',event=>{ if(event.persisted)sync(); });
  if(!suspended){prepare();resize();}
  sync();
})();
