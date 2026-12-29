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
  let suspended = ['#projects','#about','#contact'].includes(location.hash);
  let resized = 0, iconTimer, request = 0;
  let dirty = true;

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
    dirty=false;
  }
  function updateButton() {
    toggle.toggleAttribute('data-stopped',!playing);
    toggle.setAttribute('aria-label',playing?'Приостановить анимацию':'Запустить анимацию');
  }
  function sync() {
    const id=++request;
    updateButton();
    if (suspended || !playing || document.hidden) {
      movie.pause();
      return;
    }
    prepare();
    if (dirty) resize();
    movie.muted=true;
    if (!movie.hasAttribute('src')) movie.src=movie.dataset.src;
    movie.play().catch(() => {
      if(id!==request) return;
      playing=false;
      updateButton();
    });
  }
  movie.addEventListener('playing',()=>movie.setAttribute('data-live',''));
  movie.addEventListener('error',()=>{
    movie.removeAttribute('data-live');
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
  window.addEventListener('resize',()=>{ if(!resized)resized=requestAnimationFrame(resize); });
  window.addEventListener('pagehide',()=>{ ++request;movie.pause(); });
  window.addEventListener('pageshow',event=>{ if(event.persisted)sync(); });
  if(!suspended){prepare();resize();}
  sync();
})();
