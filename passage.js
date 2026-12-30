(() => {
  'use strict';
  const $ = q => document.querySelector(q);
  const scene = window.orbitScene;
  const viewport = $('.viewport');
  const pages=window.chapters;
  let title;
  const overlay = $('.passage');
  const canvas = $('.flight');
  const g = canvas.getContext('2d');
  const lens = window.createLens($('.lens'));
  const homeTitle = document.title;
  const owner = $('.intro h1').textContent;
  const labels = new Map([['home',homeTitle]]);
  const nav = [...document.querySelectorAll('nav a')];
  for (const link of nav) labels.set(link.dataset.section,link.textContent);
  const tau = 2*Math.PI;
  const clamp = f => Math.min(1,Math.max(0,f));
  const mix = (a,b,f) => a+(b-a)*f;
  function smooth(a,b,t) {
    const f = clamp((t-a)/(b-a));
    return f*f*(3-2*f);
  }
  function randomSequence(seed) {
    return function() {
      seed = Math.imul(1664525,seed)+1013904223 >>> 0;
      return seed/4294967296;
    };
  }
  function scaleFor(w,h) {
    return Math.min(devicePixelRatio||1,5120/w,5120/h,Math.sqrt(9e6/(w*h)));
  }

  const spectrum={
    home:['#fff1de','#ffba7d','#fff8ea'],
    projects:['#fff4dc','#ffac50','#fff6e8'],
    about:['#ffefd9','#f9b968','#fff3e7'],
    contact:['#fff3e1','#d9ae78','#fff6e8']
  };
  let constrained=false,incoming=false;

  // Relativistic ring and the luminous near side of a thin disk. Draw the
  // broad radiance profile once. Individual hot lanes move on Kepler orbits.
  const corona = document.createElement('canvas');
  const lanes = [];
  function glow(ctx,rx,ry,stops) {
    ctx.save();
    ctx.scale(rx,ry);
    const grad = ctx.createRadialGradient(0,0,0,0,0,1);
    for(const [k,v] of stops) grad.addColorStop(k,v);
    ctx.fillStyle = grad;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  function bakeLight() {
    if (lanes.length) return;
    const random = randomSequence(0x78a4120);
    corona.width = 1536; corona.height = 1024;
    const c = corona.getContext('2d');
    c.setTransform(212,0,0,212,768,512);
    glow(c,2.4,2.4,[
      [0,'#000'],[.332,'#000'],[.39,'#0e0603'],[.407,'#5d280c'],[.414,'#ffc586'],
      [.417,'#fff'],[.422,'#fff2cd'],[.433,'#f99340f0'],[.454,'#984419c0'],
      [.49,'#7c3510a2'],[.60,'#50200852'],[.8,'#26110423'],[1,'#11050000']
    ]);
    c.globalCompositeOperation = 'lighter';
    for (let i=0;i<500;i++) {
      const r = 1.009+.76*random()**2;
      const phi = random()*tau;
      c.beginPath();
      c.arc(0,0,r,phi,phi+random()*.62);
      c.lineWidth=.001+random()*.012;
      c.strokeStyle = i%2 ? '#f08c3d' : '#ffe3b9';
      c.globalAlpha = (.13+.33*random())*Math.exp(-5*(r-1));
      c.stroke();
    }
    for (let i=0;i<220;i++) {
      const ring=i<85;
      const radius=ring?1+random()**1.9*.58:1.55+random()**1.5*2.35;
      lanes.push({ring,radius,rate:(ring?1:-1)*3.2/radius**1.5,
        a:random()*tau, arc:.033+random()*.51, depth:(random()-.5)*.064,
        width:.003+random()*.012, alpha:.27+.65*random()});
    }
  }

  function aperture(t,x,y,r) {
    if(r<.1) return;
    g.save();
    g.translate(x,y);
    g.rotate(-.322-.039*Math.sin(t*5));
    g.scale(r,r);
    g.drawImage(corona,-768/212,-512/212,1536/212,1024/212);
    const near=1-smooth(.75,1,t);
    if(near>.001) {
      g.save();
      g.globalCompositeOperation='lighter';
      g.globalAlpha=near;
      g.translate(0,.222);
      glow(g,4.35,.49,[[0,'#ffb96a'],[.33,'#f0661988'],[.67,'#b341073a'],[1,'#fa4b0000']]);
      glow(g,4.4,.15,[[0,'#ffffed'],[.28,'#fff7dd'],[.58,'#ffa23dcc'],[.86,'#fc5a133a'],[1,'#ff580000']]);
      glow(g,5.4,.035,[[0,'#fff'],[.48,'#fff3cf'],[.84,'#ff9b4e55'],[1,'#ff610000']]);
      g.restore();
    }
    g.globalCompositeOperation='lighter';
    for (const p of lanes) {
      const a = p.a+t*p.rate;
      const R=p.radius;
      if (!p.ring && Math.sin(a)<.16) continue;
      g.globalAlpha=p.alpha*(p.ring?Math.max(0,1-(R-1)*1.8):near*(4-R)/2.6);
      if (g.globalAlpha<.015) continue;
      g.strokeStyle=p.alpha>.71?'#fff0c8':'#ff9f4b';
      g.lineWidth=Math.max(.55/r,p.width);
      g.beginPath();
      g.ellipse(0,p.depth,R,R*(p.ring?1:.119),0,a-p.arc*.5,a+p.arc*.5);
      g.stroke();
    }
    g.restore();
  }

  let W, H, diagonal, ratio, unit, reach, origin, core;
  function resolution(scale) {
    canvas.width=Math.round(W*scale);
    canvas.height=Math.round(H*scale);
    g.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
  }
  let points = [], debris = [], tunnel = [];
  function buildField() {
    const random=randomSequence(467829);
    const count=Math.round(Math.min(constrained?1760:2750,1300*Math.pow(W*H/1.1e6,.36)));
    for(let i=0;i<count;i++) {
      const a = random()*tau;
      const sine=Math.sin(a), cosine=Math.cos(a);
      const shell = i%3===0 ? .022+.075*random() : .05+.38*random()**1.65;
      tunnel.push({x:cosine*shell*diagonal, y:sine*shell*diagonal,
        z:random(), energy:.15+.8*random()**2, size:.45+.75*random(), exposure:.7+random()*.72});
      if (i%2===0) {
        const d=diagonal*(.048+1.24*random()**1.55);
        debris.push({u:cosine, v:sine, d, z:.61+random()*.8,
          size:.48+random()**2*.96, energy:.22+.7*random()**2});
      }
    }
  }

  // Each infalling mote moves on the same curved rays as the outgoing
  // image. Its short streak covers the distance travelled during exposure.
  function accrete(t,x,y,r,fall) {
    const opacity=smooth(.08,.38,t)*(1-smooth(.83,1.04,t));
    if (opacity<=.001) return;
    g.save();
    g.translate(x,y);
    g.strokeStyle='#ffdbb3';
    g.lineCap='round';
    for (const p of debris) {
      const d = p.d, q = fall*p.z;
      if(d<q) continue;
      const u = Math.sqrt(d*d-q*q);
      if (u<=r) continue;
      const v = Math.max(u+unit,Math.sqrt(d*d-q*q*.84));
      const a = .52*(d-u)/(u+4*r), b = .52*(d-v)/(v+4*r);
      const s = u/Math.sqrt(1+a*a), f=v/Math.sqrt(1+b*b);
      g.globalAlpha = opacity*p.energy*clamp((u-r)/r)*clamp((v-u)/(unit*5)+.28);
      g.lineWidth = p.size*unit;
      g.beginPath();
      g.moveTo(s*(p.u-p.v*a),s*(p.v+p.u*a));
      g.lineTo(f*(p.u-p.v*b),f*(p.v+p.u*b));
      g.stroke();
    }
    g.restore();
  }

  // Perspective projection: advance through depth, not outwards in 2D.
  // Shutter length follows velocity, leaving small points on exit.
  function stars(t,x,y,r) {
    const gain=smooth(.84,1.1,t)*(1-smooth(1.48,2.01,t));
    if (gain<.001) return;
    const run=clamp((t-.84)/1.07);
    const travel=1.28*(1-(1-run)**2.4);
    const exposure=.134*(1-run)**1.52;
    g.save();
    g.translate(x,y);
    if (r<diagonal*.6) {
      g.beginPath();
      g.arc(0,0,r*.98,0,tau);
      g.clip();
    }
    const colors=spectrum[target];
    const reach=diagonal*(.114+.13*run);
    g.save();
    g.globalAlpha=gain*.135*smooth(.91,1.19,t);
    const radiance=g.createRadialGradient(0,0,0,0,0,reach);
    radiance.addColorStop(0,colors[1]+'1a');
    radiance.addColorStop(.24,colors[1]+'97');
    radiance.addColorStop(.58,colors[1]+'38');
    radiance.addColorStop(1,colors[1]+'00');
    g.fillStyle=radiance;
    g.fillRect(-reach,-reach,2*reach,2*reach);
    g.restore();
    g.lineCap='round';
    g.strokeStyle=colors[0];
    for (const p of tunnel) {
      const z=1.19*((p.z+2-travel)%1)+.001;
      const near=1/z, far=1/(z+.001+exposure*p.exposure);
      const a=p.x*far, b=p.y*far;
      if (Math.abs(a)>W*.78 || Math.abs(b)>H*.78) continue;
      const intensity=gain*p.energy*clamp((1.19-z)*4.8);
      g.globalAlpha = intensity;
      g.lineWidth = unit*p.size;
      g.beginPath();
      g.moveTo(a,b);
      g.lineTo(p.x*near,p.y*near);
      g.stroke();
    }
    g.restore();
  }

  // Lay out a point cloud on the actual Cyrillic glyphs of the next title.
  // This mask is built once, after the route has changed behind the pupil.
  function setType() {
    const glyphs=$('.intro').hidden ? [title] : [...document.querySelectorAll('.intro h1 span')];
    const rect=$('main:not([hidden]) h1').getBoundingClientRect();
    const mask=document.createElement('canvas');
    const scale=Math.min(2,1100/rect.width);
    const left=rect.x-rect.width*.12, top=rect.y-rect.height*.26;
    mask.width=Math.ceil(1.32*rect.width*scale);
    mask.height=Math.ceil(1.64*rect.height*scale);
    const ctx=mask.getContext('2d',{willReadFrequently:true});
    ctx.setTransform(scale,0,0,scale,-left*scale,-top*scale);
    for(const word of glyphs) lens.words(ctx,word);
    const {data} = ctx.getImageData(0,0,mask.width,mask.height);
    const random=randomSequence(0x913fff1);
    const n=Math.min(constrained?7800:12800,Math.max(2550,Math.round(rect.width*10.4)));
    const home = !$('.intro').hidden;
    const bottom=rect.bottom+rect.height*.084;
    for(let i=0;i<n*18 && points.length<n;i++) {
      const cx=random()*mask.width, cy=random()*mask.height;
      if (data[((cy|0)*mask.width+(cx|0))*4+3]<102) continue;
      const x=left+cx/scale, y=top+cy/scale;
      if(home&&y>bottom) continue;
      const a=random()*tau;
      const length=(.015+random()**2*.33)*diagonal;
      points.push({x,y,
        startX:W*(.5+(random()-random())*.29),
        startY:H*(.5+(random()-random())*.18),
        dx:Math.cos(a)*length, dy:Math.sin(a)*length,
        energy:.28+.72*random()**1.7, lag:random()*.198,
        size:(.48+random()**1.6*1.52)*Math.max(.78,Math.sqrt(rect.width/715))});
    }
  }
  function assemble(t) {
    const alpha=smooth(1.31,1.72,t)*(1-smooth(2.07,2.36,t));
    if(!alpha) return;
    g.save();
    g.fillStyle=spectrum[target][2];
    for (const p of points) {
      const q=1-smooth(1.385+p.lag,1.955+p.lag*.74,t);
      const spread=q**2.5;
      const x=mix(p.x,p.startX,q)+spread*p.dx;
      const y=mix(p.y,p.startY,q)+spread*p.dy;
      g.globalAlpha=alpha*p.energy;
      g.fillRect(x,y,p.size,p.size);
    }
    g.restore();
  }

  let current = 'home', animation = 0, target = null;
  let startTime, swapped, firstFrame, previousTick, compensation;
  function route(){
    const hash=location.hash.slice(1);
    if(hash.startsWith('projects/'))return 'projects';
    return labels.has(hash)?hash:'home';
  }

  function show(page) {
    const home=page==='home';
    viewport.dataset.page=current=page;
    document.title=home?homeTitle:labels.get(page)+' — '+owner;
    $('.intro').hidden=!home;
    title=pages.show(page);
    for(const a of nav) {
      if (a.dataset.section===page) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    if(home){
      scene.prepare();
      warmLens();
    }

  }
  // Interior pages stay live during the pull. Only the home scene needs
  // a sampled lens texture, so section hops can use the compositor.
  let hop=false, outgoing=null;
  function releasePage(){
    if(!outgoing)return;
    outgoing.style.removeProperty('transform');
    outgoing.style.removeProperty('transform-origin');
    outgoing=null;
  }
  function finish(dest=target) {
    cancelAnimationFrame(animation);
    if (!dest) return;
    releasePage();
    if(current!==dest) show(dest);
    else if(hop) pages.resume();
    lens.release();
    overlay.hidden=true;
    canvas.width=canvas.height=1;
    viewport.inert=false;
    viewport.style.removeProperty('--reveal');
    viewport.style.removeProperty('--letters');
    target=null;
    points = []; debris = []; tunnel = [];
    scene.suspend(current!=='home');
    $('main:not([hidden]) h1').focus({preventScroll:true});
    pages.syncProject();
  }
  function draw(t) {
    const travel=smooth(.41,1.076,t);
    const x=mix(origin.x,W/2,travel), y=mix(origin.y,H/2,travel);
    const r=core*smooth(0,.177,t)*(1+.53*smooth(.25,.68,t))+
            diagonal*.68*clamp((t-.532)/.59)**5.12;
    const fall=reach*clamp((t-.134)/.835)**2.82+r*1.08;
    g.clearRect(0,0,W,H);
    if (t<.942) {
      if(hop){
        // Sweep darkness in from the periphery without shrinking the
        // landscape into a visible rectangular card.
        const edge=reach*(1.46-1.42*smooth(.12,.95,t));
        if(edge<reach*1.45){
          const shade=g.createRadialGradient(x,y,Math.max(0,edge-reach*.45),x,y,edge);
          shade.addColorStop(0,'rgba(0,0,0,0)');
          shade.addColorStop(1,'#000');
          g.fillStyle=shade;
          g.fillRect(0,0,W,H);
        }
        const pull=smooth(.15,1.04,t)**2;
        const scale=1-.86*pull;
        outgoing.style.transform=`translate3d(${x-origin.x}px,${y-origin.y}px,0) rotate(${-8*pull}deg) scale(${scale})`;
        viewport.style.setProperty('--reveal',1-smooth(.16,.65,t));
      }else{
        lens.alpha(smooth(.028,.155,t));
        lens.draw(x,y,r,fall);
      }
    } else if(!swapped) {
      releasePage();
      lens.release();
      show(target);
      if(!hop)setType();
      swapped=true;
    }
    if(t>.72) {
      g.globalAlpha=smooth(.72,.94,t)*(1-smooth(1.37,2.095,t));
      g.fillStyle='#000';
      g.fillRect(0,0,W,H);
      g.globalAlpha=1;
    }
    if(t<1.135) {
      accrete(t,x,y,r,fall);
      aperture(t,x,y,r);
    }
    stars(t,x,y,r);
    if (swapped) {
      // Start motion as soon as the arriving world becomes visible, even
      // while the last letters are condensing out of the stellar field.
      if(!incoming && t>(hop?1.16:constrained?1.91:1.55)){
        incoming=true;
        scene.suspend(current!=='home');
      }
      if(hop){
        const reveal=smooth(1.42,2.12,t);
        viewport.style.setProperty('--reveal',reveal);
        viewport.style.setProperty('--letters',reveal);
        return;
      }
      viewport.style.setProperty('--reveal',smooth(1.73,2.22,t));
      viewport.style.setProperty('--letters',smooth(2.113,2.345,t));
      assemble(t);
    }
  }

  function tick(now) {
    if(!target) return;
    if(firstFrame) {
      previousTick=startTime=now;
      compensation=0;
      firstFrame=false;
    }
    // Keep a first-use texture upload from skipping the horizon crossing.
    // A long wait never holds the user in the animation indefinitely.
    if(!hop && now-previousTick>85 && now-previousTick<600 && !incoming)
      compensation=Math.min(260,compensation+now-previousTick-65);
    previousTick=now;
    const t=(now-startTime-compensation)*(hop ? .002 : .001);
    if(t>=2.36 || document.hidden || !scene.moving) {
      finish();
      return;
    }
    try {
      draw(t);
      animation=requestAnimationFrame(tick);
    } catch (error) {
      console.error(error);
      finish();
    }
  }
  function open(dest,point) {
    if (target) { finish(dest); return; }
    if (current===dest) return;
    if (!scene.moving || document.hidden || !g) { finish(dest); return; }
    hop=current!=='home';
    target=dest;
    W=innerWidth; H=innerHeight; diagonal=Math.hypot(W,H);
    origin=point||{x:W*.5,y:H*.5};
    reach=Math.hypot(Math.max(W-origin.x,origin.x),Math.max(H-origin.y,origin.y));
    core=Math.max(21,Math.min(W,H)*.039);
    unit=Math.max(.68,Math.min(1.88,Math.sqrt(Math.max(W,H)/1450)));
    ratio=scaleFor(W,H);
    scene.suspend(true);
    prepareDestination(dest,'high');
    firstFrame=true; swapped=incoming=false;
    try {
      bakeLight();
      // Bound the short-lived lens textures on high-density displays.
      constrained=W*H*ratio*ratio>3000000 || (navigator.deviceMemory||8)<=4;
      buildField();
      resolution(constrained ? Math.min(ratio,Math.sqrt(2030000/(W*H))) : ratio);
      if(hop){
        $('.lens').hidden=true;
        outgoing=$('.chapter:not([hidden]) :is(.project-layout,.bio,.contact-copy)');
        const box=outgoing.getBoundingClientRect();
        outgoing.style.transformOrigin=`${origin.x-box.left}px ${origin.y-box.top}px`;
        pages.depart();
      }else{
        lens.start(W,H,constrained ? Math.min(ratio,Math.sqrt(1250000/(W*H))) : ratio,origin);
        lens.alpha(0);
      }
      viewport.inert=true;
      overlay.hidden=false;
      animation=requestAnimationFrame(tick);
    } catch(error) {
      console.error(error);
      finish();
    }
  }

  function center(el) {
    const b=el.getBoundingClientRect();
    return {x:b.left+b.width/2,y:b.top+b.height/2};
  }
  function prepareDestination(page,priority) {
    if(page===current)return;
    if(page==='home')scene.prepare(priority);
    else pages.warm(page,priority);
  }
  document.querySelectorAll('a[data-section]').forEach(a => {
    let timer;
    const warm=()=>{
      if(!navigator.connection?.saveData)prepareDestination(a.dataset.section,'low');
    };
    a.addEventListener('pointerenter',e=>{
      if(e.pointerType==='mouse')timer=setTimeout(warm,100);
    });
    a.addEventListener('pointerleave',()=>clearTimeout(timer));
    a.addEventListener('focus',warm);
    a.addEventListener('pointerdown',()=>prepareDestination(a.dataset.section,'high'));
    a.addEventListener('click', e => {
      if(e.defaultPrevented || e.button || e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      const page=a.dataset.section;
      if (target || page===current) return;
      const origin=e.detail ? {x:e.clientX,y:e.clientY} : center(a.querySelector('.orbit') || a);
      history.pushState(null,'',a.getAttribute('href'));
      open(page,origin);
    });
  });
  function historyChange() {
    const page=route();
    if (target===page) return;
    if (!target && current===page){pages.syncProject();return}
    pages.dismiss();
    const button=page==='home'?$('.brand'):nav.find(a=>a.dataset.section===page);
    open(page,button && button.getClientRects().length ? center(button) : null);
  }
  window.addEventListener('popstate',historyChange);
  window.addEventListener('hashchange',historyChange);
  window.addEventListener('resize',()=>{ if (target) finish(); });
  window.addEventListener('pagehide',()=>{ if (target) finish(); });
  window.addEventListener('passagecontextlost',()=>finish());
  document.addEventListener('visibilitychange',()=>{ if(document.hidden&&target) finish(); });
  document.addEventListener('keydown',e=>{ if(e.key==='Escape' && target) finish(); });
  // A direct visit to an inner section doesn't need a WebGL context.
  // Compile the lens only on home, outside its initial rendering frame.
  let lensReady=false;
  function warmLens(){
    if(lensReady||!scene.moving||document.hidden)return;
    const prepare=()=>{
      if(lensReady||!scene.moving||current!=='home'||document.hidden)return;
      lens.setup();
      lensReady=true;
    };
    if('requestIdleCallback' in window)requestIdleCallback(prepare,{timeout:1300});
    else setTimeout(prepare,350);
  }
  show(route());
  pages.syncProject();
  scene.suspend(current!=='home');
  const prepareLight=()=>{if(scene.moving&&!document.hidden)bakeLight()};
  if('requestIdleCallback' in window)requestIdleCallback(prepareLight,{timeout:1300});
  else setTimeout(prepareLight,350);
})();
