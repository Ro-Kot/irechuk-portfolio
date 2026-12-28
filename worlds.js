(() => {
  'use strict';
  const $=q=>document.querySelector(q);
  const viewport=$('.viewport'), sky=$('.night'), effects=$('.emission'), surface=$('.globe');
  const background=sky.getContext('2d',{alpha:false}), ctx=effects.getContext('2d');
  let flux=$('.flux');
  let magnet;
  const bodies={
    projects:{kind:0,image:$('#pulsar'),cx:615,cy:619,r:110,color:[204,164,255],size:.68,offset:.71},
    about:{kind:1,image:$('#sirius'),cx:619,cy:618,r:467,color:[115,192,255],size:.535,offset:.713},
    contact:{kind:2,image:$('#saturn'),cx:621,cy:621,r:466,color:[250,203,149],size:.533,offset:.735}
  };
  const tau=Math.PI*2;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const sin=Math.sin, cos=Math.cos;
  function randomFrom(seed) {
    return ()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  }
  const random=randomFrom(19877341);
  const field=Array.from({length:2450},()=>Array.from({length:7},()=>random()));
  const glowStamp=document.createElement('canvas');
  const stamp=glowStamp.getContext('2d');
  glowStamp.width=glowStamp.height=128;
  let active, globe, page, w, h, x, y, d, scale, unit, pixel;
  let raf, start, last, awake=false, ready=false, clock=0;
  let crop, bounds, nativeSide;
  // Start close to 1.5 MP, then calibrate each effect independently.
  // Stars, text, and the ring plate always stay on the device pixel grid.
  const maximum=[2816,2304,2048];
  const limits=[1380,1280,1080];
  const floor=[984,870,760],settled=[false,false,false];
  function resolution() {
    const kind=active.kind;
    nativeSide=Math.min(d*scale,maximum[kind]);
    return window.orbitScene.moving?Math.min(nativeSide,limits[kind]):nativeSide;
  }
  const time=[0,0,0];
  function sizeMagnet() {
    magnet.resize(resolution(),y-active.cy*unit>0 || y+(1254-active.cy)*unit<h);
  }
  function sizeGlobe() {
    globe.set(active,resolution(),crop);
  }
  function initGlobe() {
    if(globe!==undefined)return;
    try {globe=window.createGlobe(surface);} catch {globe=null;}
    if(globe)surface.addEventListener('webglcontextlost',()=>{
      globe=null;
      surface.hidden=true;
      if(active?.kind>0 && ready){paint();sync();}
    },{once:true});
  }
  function location() {
    const rect=viewport.getBoundingClientRect();
    w=rect.width; h=rect.height;
    const portrait=w/h<1.04;
    const pulsar=active.kind===0;
    if (portrait) {
      x=w*(pulsar?.527:.521);
      y=h*(pulsar?.674:.663);
      d=Math.min(w*(pulsar?1.304:1.04),h*(pulsar?.805:.73));
    } else {
      x=w*active.offset;
      y=h*(pulsar?.53:.54);
      d=Math.min(w*active.size,h*(pulsar?1.23:.984));
    }
    const ratio=window.devicePixelRatio || 1;
    scale=Math.min(ratio,5120/w,5120/h,Math.sqrt(9e6/(w*h)));
    unit=d/1254;
    pixel=1/(unit*scale);
    const click=$('.motion-control');
    click.style.left=x+'px';
    click.style.top=y+'px';
    click.style.width=(unit*active.r*1.6)+'px';
    if(sky.width!==Math.round(w*scale))sky.width=Math.round(w*scale);
    if(sky.height!==Math.round(h*scale))sky.height=Math.round(h*scale);
    const sw=active.kind===2?2*d:d;
    const sx=x-active.cx*unit-(sw-d)*.5,sy=y-active.cy*unit;
    const left=Math.max(0,sx),top=Math.max(0,sy);
    const width=Math.min(w,sx+sw)-left, height=Math.min(h,sy+d)-top;
    bounds=[left,top,width,height];
    crop=[(left-sx)/sw,(top-sy)/d,width/sw,height/d];
    const style={left:left+'px',top:top+'px',width:width+'px',height:height+'px'};
    if(!pulsar)Object.assign(surface.style,style);
    effects.hidden=!ready || (pulsar?!!magnet?.integrated:!!globe);
    if(effects.hidden) {
      effects.width=effects.height=1;
      return;
    }
    Object.assign(effects.style,style);
    const density=Math.min(scale,Math.sqrt(1760000/(width*height)));
    effects.width=Math.round(width*density); effects.height=Math.round(height*density);
    ctx.setTransform(unit*density,0,0,unit*density,(x-left)*density,(y-top)*density);
  }

  function paint() {
    if(ready && active.kind===0)initMagnet();
    location();
    const c=background, W=sky.width,H=sky.height;
    c.setTransform(1,0,0,1,0,0);
    c.fillStyle='#010101';
    c.fillRect(0,0,W,H);
    flux.hidden=active.kind!==0 || !ready;
    if(ready && active.kind===0) {
      Object.assign(flux.style,{left:(x-active.cx*unit)+"px",top:(y-active.cy*unit)+"px",width:d+"px",height:d+"px"});
      sizeMagnet();
    }
    surface.hidden=true;
    if(ready && active.kind!==0 && globe) {
      try {sizeGlobe();}
      catch {globe=null; surface.hidden=true; location();}
    }
    if(ready && (active.kind===2 || active.kind===1 && !globe)) {
      c.save();
      c.scale(scale,scale);
      c.imageSmoothingQuality='medium';
      const outer=active.kind===2?d:0;
      c.drawImage(active.texture,x-active.cx*unit-outer*.5,y-active.cy*unit,d+outer,d);
      c.restore();
    }
    const rand=randomFrom(5812305+active.kind*751);
    const stars=Math.min(11800,Math.round(1470*(W*H/1e6)**.86));
    const radius=scale*unit*active.r;
    const size=Math.max(.87,Math.min(2.4,Math.sqrt(Math.max(W,H)/1310)));
    const tint=active.color.join(',');
    const colors=['#f9fbff','#f4eadd','#d2def8','rgb('+tint+')'];
    for(let i=0;i<stars;i++){
      const ax=rand()*W, ay=rand()*H;
      const dx=ax-x*scale, dy=ay-y*scale;
      const r=Math.hypot(dx,dy);
      const n=rand()**5, shade=rand();
      const f=clamp((r-radius)/(radius*.37));
      if(f<.025) continue;
      if(active.kind===2 && Math.hypot(dx,(dy+.231*dx)/.178)<radius*2.59)continue;
      c.globalAlpha=f*(.15+.81*n);
      c.fillStyle=colors[Math.floor(shade*4)];
      const s=Math.max(1,size*(.43+.95*n));
      c.fillRect(Math.floor(ax),Math.floor(ay),s,s);
      if(n>.942) {
        c.globalAlpha=.135*f;
        c.fillRect(ax-size*2,ay,5*size,size);
        c.fillRect(ax,ay-2*size,size,5*size);
      }
    }
    c.globalAlpha=1;
    // Keep bright poles clear of the header and title without flattening
    // the contrast on the rest of the scene.
    const top=c.createLinearGradient(0,0,0,H*.182);
    top.addColorStop(0,'#000000ad');
    top.addColorStop(.47,'#00000066');
    top.addColorStop(1,'#00000000');
    c.fillStyle=top;
    c.fillRect(0,0,W,H*.182);
    if(w>h) {
      const night=c.createLinearGradient(0,0,W*.525,0);
      night.addColorStop(0,'#0000001f');
      night.addColorStop(.69,'#00000067');
      night.addColorStop(1,'#00000000');
      c.fillStyle=night;
      c.fillRect(0,0,W*.53,H);
    }
    const glow=stamp.createRadialGradient(64,64,0,64,64,64);
    glow.addColorStop(0,'#fff');
    glow.addColorStop(.12,'rgba('+tint+',.82)');
    glow.addColorStop(.38,'rgba('+tint+',.33)');
    glow.addColorStop(.67,'rgba('+tint+',.084)');
    glow.addColorStop(1,'rgba('+tint+',0)');
    stamp.clearRect(0,0,128,128);
    stamp.fillStyle=glow;
    stamp.fillRect(0,0,128,128);
    if (ready) {
      render();
      sky.dataset.ready=page;
    }
  }

  function halo(u,v,r,opacity) {
    ctx.globalAlpha=clamp(opacity);
    ctx.drawImage(glowStamp,u-r,v-r,r*2,r*2);
  }
  function streak(a,b,u,v,width,brightness) {
    if(brightness<.009)return;
    ctx.globalAlpha=clamp(brightness);
    ctx.lineWidth=Math.max(.72*pixel,width);
    ctx.beginPath();
    ctx.moveTo(a,b);ctx.lineTo(u,v);
    ctx.stroke();
  }

  function pulsar(t) {
    // The projected outflow follows the same inclined magnetic poles as
    // the field. Light pulses move outwards, not in unison along the beam.
    const pulse=.5+.5*cos(t*2.47);
    ctx.save();
    ctx.strokeStyle='#e7d6ff';
    for (let i=0;i<460;i++) {
      const [a,b,c,q,f,k]=field[i];
      const side=i%2?1:-1;
      const z=(a+t*(.21+.116*c))%1;
      const m=side*(109+z*649);
      const yaw=magnet.angle(t,Math.abs(m));
      const ca=cos(yaw),sa=sin(yaw);
      const v=(6+.051*(Math.abs(m)-108))*(.12+f)*sin(2.58*t+b*tau-.005*Math.abs(m));
      const ex=m*sa+v*ca,ey=v*sa-m*ca;
      const length=(2+19*q)*side;
      const gain=clamp(z*13)*clamp((1-z)*4.5)*(.62+.38*sin(t*2.47-Math.abs(m)*.018));
      streak(ex,ey,ex-sa*length,ey+ca*length,.45+1.05*k,gain*(.04+.28*f));
    }
    const a=magnet.angle(t,113);
    ctx.rotate(a-Math.PI/2);
    for(const side of [-1,1]) {
      halo(side*113,0,67+19*pulse,.63+.35*pulse);
      halo(side*127,0,149,.14+.095*pulse);
    }
    ctx.restore();
    halo(0,0,173,.041+.072*pulse);
  }

  function stellar(t) {
    // Looping prominences above a rotating photosphere.
    ctx.strokeStyle='#75caff';
    for(let i=0;i<930;i++){
      const [a,b,c,e,f,k]=field[i];
      const spot=i<320?-.663:i<534?2.54:tau*k;
      const size=i<320?156:i<534?85:24;
      const phase=t*(.084+e*.072);
      const z=(phase+a)%1, u=z*Math.PI;
      const longitude=spot+.072*(b-.5)+.063*sin(phase*3.7);
      const height=size*(.35+.85*f)*(.81+.19*sin(t*.71+spot));
      const radius=464+height*sin(u);
      const angle=longitude-.18*cos(u);
      const x0=radius*cos(angle), y0=radius*sin(angle);
      const step=.009+.039*e;
      const r1=464+height*sin(u+step), a1=longitude-.18*cos(u+step);
      const power=(.044+.31*c**2)*sin(u)**.72;
      streak(x0,y0,r1*cos(a1),r1*sin(a1),.59+1.26*f,power);
      if(e>.958)halo(x0,y0,12+f*10,power*.77);
    }
    for(const [a,rate] of [[-.642,1.52],[2.49,.89],[-1.41,.7],[.37,.64]]){
      const f=.5+.5*sin(t*rate+a);
      halo(464*cos(a),464*sin(a),68+f*92,.19+.44*f*f);
    }
    // Point emitters rotate in 3D. Points on the receding hemisphere are
    // hidden instead of shining through the opaque sphere.
    ctx.save();
    ctx.rotate(-.262);
    ctx.strokeStyle='#a1e2ff';
    for(let i=930;i<2280;i++){
      const [a,b,c,e,f,k]=field[i];
      const y=2*b-1, arc=.04*(1-.24*y*y);
      const phi=a*tau+t*arc;
      if(cos(phi)<0)continue;
      const r=467*Math.sqrt(1-y*y), q=r*sin(phi);
      const h=467*y;
      const power=(.043+e**2*.18)*(.69+.31*sin(t*k*1.55+f*tau));
      if(c>.899)halo(q,h,4+c*18,power);
      else streak(q,h,q+.46+3*c,h+.93*f,.57+1.8*k,power);
    }
    ctx.restore();
  }

  function rings(t) {
    // Each icy fragment follows its own Kepler orbit. Far-side fragments
    // are masked by the planet. The shadows extend out along the ring plane.
    ctx.strokeStyle='#ffe6bc';
    for(let i=0;i<field.length;i++) {
      const [a,b,c,e,f,k,j]=field[i];
      const r=636+(i<1860?552:651)*b;
      if (r>969 && r<998 || r>1158 && r<1174) continue;
      const angle=tau*a+t*.084*(835/r)**1.5;
      const s=sin(angle), co=cos(angle);
      const u=r*co, v=.178*r*s-.231*u;
      if(s<0 && u*u+v*v<468*468)continue;
      const shadow=clamp(1-(u*.65+v)*.0008);
      const strength=shadow*(.12+.68*e**3)*(.51+.49*sin(f*tau+t*(.72+k)));
      const step=(.001+j**3*.048)*(.71+.33*k);
      const u1=r*cos(angle-step);
      const v1=.178*r*sin(angle-step)-.231*u1;
      streak(u,v,u1,v1,.51+1.51*c**2,strength*.8);
      if(j>.935)halo(u,v,1.6+6.6*f,strength);
    }
    // Sunlit cloud bands ride different latitudinal winds.
    ctx.save();
    ctx.rotate(-.227);
    ctx.strokeStyle='#f8c882';
    for(let i=0;i<772;i++) {
      const [a,b,c,e,f,k]=field[i];
      const lat=-.94+b*.957;
      const phi=a*tau+t*(.018+.005*sin(lat*36));
      const r=458*Math.sqrt(1-lat*lat), x=r*sin(phi);
      if (x>226 || cos(phi)<0)continue;
      const intensity=(.043+.173*e**2)*clamp((218-x)/354)*sin(Math.PI*b);
      streak(x,lat*458,x+4+13*c,lat*458+f*2-1,.49+1.8*k,intensity);
    }
    ctx.restore();
  }

  function render() {
    if(active.kind===0)magnet.draw(clock);
    else globe?.draw(clock);
    if(effects.hidden)return;
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0,0,effects.width,effects.height);
    ctx.restore();
    ctx.globalCompositeOperation='lighter';
    ctx.lineCap='round';
    if(active.kind===0)pulsar(clock);
    else if(active.kind===1)stellar(clock);
    else rings(clock);
  }
  let frames=0, measured=0;
  function animate(now) {
    raf=requestAnimationFrame(animate);
    if(now-last<1000/60-.9)return;
    const delta=start ? Math.min((now-start)*.001,.13):0;
    clock+=delta;
    last=start=now;
    const kind=active.kind;
    if((kind===0?magnet.integrated:globe) && delta>0) {
      measured+=delta;
      if(++frames===15) {
        const period=measured/frames;
        const current=Math.min(nativeSide,limits[kind]);
        let next=current;
        if(period>.044 && current>floor[kind]) {
          next=Math.max(floor[kind],Math.round(current*Math.sqrt(.031/period)));
          settled[kind]=true;
        } else if(period<.026 && current<nativeSide && !settled[kind]) {
          next=Math.min(nativeSide,Math.round(current*1.35));
        }
        if(next!==current){
          limits[kind]=next;
          if(kind===0)sizeMagnet();else sizeGlobe();
        }
        frames=0;measured=0;
      }
    }
    render();
  }

  function sync() {
    cancelAnimationFrame(raf);
    start=last=0;
    if(awake && ready && active && window.orbitScene.moving && !document.hidden)raf=requestAnimationFrame(animate);
  }
  function show(next) {
    if(active)time[active.kind]=clock;
    page=next;
    active=bodies[page];
    ready=false;
    delete sky.dataset.ready;
    sync();
    if(!active) {
      $('.motion-control').removeAttribute('style');
      return;
    }
    clock=time[active.kind];
    frames=measured=0;
    if(active.kind!==0)initGlobe();
    const spec=active;
    if(spec.texture)ready=true;
    else {
      window.requestPlate(spec.image).then(texture=>{
        spec.texture=texture;
        if(spec===active && !ready){ ready=true; paint(); sync(); }
      }).catch(()=>{});
    }
    paint();
    sync();
  }
  let resize;
  window.addEventListener('resize',()=>{
    cancelAnimationFrame(resize);
    resize=requestAnimationFrame(()=>{if(active)paint();});
  });
  document.addEventListener('visibilitychange',sync);
  document.addEventListener('scenemotion',()=>{
    if(ready && active && awake && !document.hidden) {
      if(nativeSide>limits[active.kind]){
        if(active.kind===0)sizeMagnet();else if(globe)sizeGlobe();
        render();
      }
    }
    sync();
  });
  window.addEventListener('pageshow',sync);
  window.addEventListener('pagehide',()=>cancelAnimationFrame(raf));
  function fallbackMagnet() {
    const old=flux;
    flux=old.cloneNode(false);
    old.replaceWith(flux);
    magnet=window.createMagnetosphere(flux,bodies.projects.texture,true);
  }
  function initMagnet() {
    if(magnet)return;
    try {
      magnet=window.createMagnetosphere(flux,bodies.projects.texture);
      if(magnet.integrated)flux.addEventListener('webglcontextlost',()=>{
        fallbackMagnet();
        if(active?.kind===0 && ready){paint();sync();}
      },{once:true});
    } catch {fallbackMagnet();}
  }
  function prepare(name,priority='high') {
    const body=bodies[name];
    if(!body || body===active)return;
    return window.requestPlate(body.image,priority).then(texture=>{
      body.texture=texture;
      if(body===active)return;
      if(body.kind===0) {
        if(magnet)return;
        initMagnet();
        if(magnet.integrated) {
          magnet.resize(96,true);
          magnet.draw(0);
        }
      } else {
        initGlobe();
        globe?.prepare(body);
      }
    }).catch(()=>{});
  }
  window.chapterSky={
    get constrained() {
      if(!active)return false;
      return (active.kind===0?!magnet?.integrated:!globe) || limits[active.kind]<nativeSide*.91;
    },
    capture(c){
      if(!active || !ready)return;
      c.save();
      if(active.kind===0){
        magnet.draw(clock);
        if(!magnet.integrated)c.globalCompositeOperation='screen';
        c.drawImage(flux,x-active.cx*unit,y-active.cy*unit,d,d);
      } else if(globe) {
        globe.draw(clock);
        c.drawImage(surface,...bounds);
      }
      if(!effects.hidden){
        c.globalCompositeOperation='screen';
        c.drawImage(effects,...bounds);
      }
      c.restore();
    },
    show, setRunning(value){ awake=value;sync(); },
    prepare
  };
})();
