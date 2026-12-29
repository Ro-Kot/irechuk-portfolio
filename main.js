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
  let dirty = true, retryStandard = false, resumeAt = 0;
  let resizeTimer;

  // The UHD source excludes the strips that are outside a wide viewport.
  // Never request both video sizes on page load.
  function useUltra() {
    return !retryStandard && !navigator.connection?.saveData &&
      innerWidth >= innerHeight*1.53 && innerHeight*devicePixelRatio >= 1050 &&
      !!movie.canPlayType('video/mp4; codecs="avc1.640033"');
  }
  // Servers without byte ranges expose only time zero as seekable.
  // On these hosts use a seekable blob when switching a running shot.
  const localClips=new Map();
  async function selectMovie(id) {
    const ultra=useUltra();
    if (movie.hasAttribute('src') && movie.hasAttribute('data-ultra')===ultra) return;
    let url=ultra ? movie.dataset.ultraSrc : movie.dataset.src;
    if (movie.currentTime>0 && (!movie.seekable.length || !movie.seekable.end(0)) &&
        !url.startsWith('data:') && location.protocol!=='file:') {
      if(!localClips.has(url)) {
        localClips.set(url,fetch(url).then(r=>{
          if(!r.ok) throw Error('Video HTTP '+r.status);
          return r.blob();
        }).then(blob=>URL.createObjectURL(blob)).catch(()=>{
          localClips.delete(url);
          return url;
        }));
      }
      url=await localClips.get(url);
      if(id!==request) return;
    }
    if (movie.readyState>=1) resumeAt=movie.currentTime;
    movie.removeAttribute('data-live');
    movie.toggleAttribute('data-ultra',ultra);
    if(!playing && resumeAt>0) movie.preload='auto';
    movie.src=url;
  }
  movie.addEventListener('loadedmetadata',()=>{
    if(resumeAt>0) movie.currentTime=resumeAt;
    resumeAt=0;
  });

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
  async function sync() {
    const id=++request;
    updateButton();
    if (suspended || document.hidden) {
      movie.pause();
      return;
    }
    if (!playing) movie.pause();
    prepare();
    if (dirty) resize();
    movie.muted=true;
    if(playing || movie.hasAttribute('src')) await selectMovie(id);
    if(id!==request || !playing)return;
    movie.play().catch(() => {
      if(id!==request || movie.error) return;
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
  window.addEventListener('pagehide',()=>{ ++request;movie.pause(); });
  window.addEventListener('pageshow',event=>{ if(event.persisted)sync(); });
  if(!suspended){prepare();resize();}
  sync();
})();
