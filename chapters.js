(() => {
  'use strict';
  const $=s=>document.querySelector(s), data=window.portfolio, signal=window.rostovSignal, motion=window.orbitScene;
  const pages=Array.from(document.querySelectorAll('[data-view]')),pause=$('.pause-chapter');
  const dialog=$('.detail'),body=$('.detail-copy');
  const links=$('.links'),feedback=$('.feedback');
  const arrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><path d="M3 21 21 3M3 3h18v18"/></svg>';
  const copy='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><rect x="8" y="8" width="13.5" height="13.5" rx="2"/><path d="M4.5 16H4q-2 0-2-2V4q0-2 2-2h10q2 0 2 2v.5"/></svg>';
  function element(tag,text,parent){
    const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;
  }
  function external(name,url,parent){
    const a=element('a',name,parent);
    a.href=url;a.target='_blank';a.rel='noopener noreferrer';
    a.insertAdjacentHTML('beforeend',arrow);return a;
  }
  function content(title,eyebrow){
    selected=-1;body.replaceChildren();
    element('small',eyebrow,body);
    const heading=element('h2',title,body);heading.id='detail-title';heading.tabIndex=-1;
  }
  function text(heading,description){
    element('h3',heading,body);
    element('p',description,body);
  }
  function present(){
    if(active==='contact')signal.stop();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    $('#detail-title').focus({preventScroll:true});sync();
    if(motion.moving&&body.animate)body.animate([{opacity:.3,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:225,easing:'ease-out'});
  }
  // A single native dialog keeps Escape, tab order and return focus predictable.
  let selected=-1,fromPractice=false;
  const linearArrow='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" aria-hidden="true"><path d="M2 12h19m-8-8 8 8-8 8"/></svg>';
  function openRelative(offset){
    const projects=data.projects;
    project(projects[(selected+offset+projects.length)%projects.length],fromPractice);
  }
  function project(p,practice=false){
    content(p.title,p.tools);
    selected=data.projects.indexOf(p);fromPractice=practice;
    if(practice){
      const back=element('button','Проектный опыт',body);
      back.className='practice-back';back.insertAdjacentHTML('afterbegin',linearArrow);
      back.onclick=()=>info('practice');body.prepend(back);
    }
    text('Задача',p.summary);text('Как устроено',p.method);text('Результат',p.result);
    if(p.url)external('Код на GitHub',p.url,body);
    if(data.projects.length>1){
      const controls=element('div','',body);
      controls.className='pager';
      const prev=element('button','',controls);
      prev.innerHTML=linearArrow;prev.setAttribute('aria-label','Предыдущий проект');
      prev.onclick=()=>openRelative(-1);
      const n=selected+1;
      const count=element('span',String(n).padStart(2,'0')+' / '+String(data.projects.length).padStart(2,'0'),controls);
      count.setAttribute('aria-label','Проект '+n+' из '+data.projects.length);
      const next=element('button','Следующий проект',controls);
      next.insertAdjacentHTML('beforeend',linearArrow);next.onclick=()=>openRelative(1);
    }
    present();
  }
  dialog.addEventListener('keydown',e=>{
    if(selected<0||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();openRelative(e.key==='ArrowLeft'?-1:1);
    }
  });
  function info(type){
    if(type==='skills'){
      content('Навыки','Егор Иречук');
      text('Анализ данных','Проверка пропусков и дубликатов, поиск выбросов, сравнение распределений и корреляций. Пример — TopDS.');
      text('Веб-разработка','JavaScript, React и Express. В этом портфолио также используются Canvas, WebGL и MediaSource.');
      external('Проекты на GitHub',data.github,body);
    }else if(type==='practice'){
      content('Проектный опыт','Егор Иречук');
      for(const p of data.projects){
        const b=element('button',p.title,body);b.insertAdjacentHTML('beforeend',arrow);
        b.onclick=()=>project(p,true);element('p',p.summary,body);
      }
    }else{
      content('Земля ночью','Источники');
      text('Огни городов','NASA Earth Observatory, Joshua Stevens. Данные Suomi NPP VIIRS, Miguel Román, NASA GSFC.');
      external('Black Marble 2016','https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/',body);
      text('Облака','Текстура Solar System Scope смещена и тонирована при проекции на сферу.');
      external('Solar System Scope','https://commons.wikimedia.org/wiki/File:Solarsystemscope_texture_8k_earth_clouds.jpg',body);
      external('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/',body);
      text('Ростов-на-Дону','47.236389° с. ш., 39.713889° в. д.');
      external('Справочник ООН','https://ungegn.un.org/dashboard/cities/details?id=1663',body);
    }
    present();
  }
  $('.introduction').textContent=data.introduction;
  const ridges=[[42,62],[56,71],[72,55]];
  for(const [idx,p] of data.projects.entries()){
    const item=element('li','',$('.project-list'));
    const b=element('button','',item);
    element('small',String(idx+1).padStart(2,'0'),b);
    element('strong',p.title,b);
    element('span',p.tools,b);
    b.insertAdjacentHTML('beforeend',arrow);b.onclick=()=>project(p);
    const beacon=element('i','',$('.ridge'));
    const [x,y]=ridges[idx%ridges.length];
    beacon.className='beacon';beacon.setAttribute('aria-hidden','true');
    beacon.style.cssText='left:'+x+'%;top:'+y+'%';
    const light=()=>beacon.toggleAttribute('data-lit',b.matches(':hover,:focus-visible'));
    for(const event of ['pointerenter','pointerleave','focus','blur'])b.addEventListener(event,light);
  }
  document.querySelectorAll('[data-info]').forEach(b=>{
    if(b.closest('.topics'))b.insertAdjacentHTML('beforeend',arrow);
    b.onclick=()=>info(b.dataset.info);
  });
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  dialog.addEventListener('close',sync);
  let clipboardRun=0,clearFeedback;
  const radio='<svg viewBox="0 0 32 32" stroke="currentColor" fill="none" stroke-width="1.7" aria-hidden="true"><circle cx="16" cy="16" r="2" fill="currentColor"/><path d="M11 11q-5 5 0 10m10-10q5 5 0 10M7 7q-9 9 0 18M25 7q9 9 0 18"/></svg>';
  function satellite(name,icon,href){
    const slot=element('div','',links);slot.className='satellite';
    const action=element(href?'a':'button','',slot);
    if(href){
      action.href=href;
      action.rel='noopener noreferrer';
      action.target='_blank';
    }
    element('i','',action).className='vehicle';
    const label=element('span',name,action);
    label.className='legend';label.insertAdjacentHTML('beforeend',icon);
    action.onclick=()=>{
      clearTimeout(clearFeedback);clipboardRun++;feedback.textContent='';
      signal.play(action);
    };
    return action;
  }
  function copyAction(b,value,message){
    b.addEventListener('click',async()=>{
      const run=++clipboardRun;clearTimeout(clearFeedback);
      try{
        await navigator.clipboard.writeText(value);
        if(run!==clipboardRun||active!=='contact')return;
        feedback.textContent=message;
        clearFeedback=setTimeout(()=>feedback.textContent='',3600);
      }catch{
        if(run===clipboardRun)feedback.textContent='Скопируйте вручную — '+value;
      }
    });
  }
  if(data.telegram)satellite('Telegram',arrow,data.telegram);
  const github=satellite('GitHub',arrow,data.github);
  if(!data.email){
    const b=element('button','',github.parentNode);
    b.className='copy-url';b.innerHTML=copy;
    b.title='Скопировать ссылку на GitHub';b.setAttribute('aria-label',b.title);
    b.onclick=()=>signal.play(github);
    copyAction(b,data.github,'Ссылка на GitHub скопирована');
  }
  if(data.email)copyAction(satellite('Почта',copy),data.email,'Адрес скопирован');
  if(!data.email||!data.telegram){
    const send=satellite('Сигнал',radio);
    send.className='send-pulse';send.setAttribute('aria-label','Показать сигнал в Ростов-на-Дону');
  }
  if(!data.email&&!data.telegram){
    const cv=$('.download'),dl=satellite('Резюме',cv.querySelector('svg').outerHTML,cv.getAttribute('href'));
    dl.download=cv.download;dl.setAttribute('aria-label','Скачать резюме в PDF');
    dl.removeAttribute('target');
  }
  let active='home',current,travel,arriving;
  function warm(page,priority='high'){
    const el=pages.find(e=>e.dataset.view===page);
    if(!el)return;
    el.querySelectorAll('img[data-src]').forEach(img=>{
      img.fetchPriority=priority;
      if(img.id==='earth')signal.load();
      else if(!img.hasAttribute('src'))img.src=img.dataset.src;
    });
  }
  function sync(){
    const moving=motion.moving&&!document.hidden&&!dialog.open&&!travel;
    pause.hidden=active==='home';
    for (const page of pages)page.classList.toggle('drift',page===current&&moving);
    pause.setAttribute('aria-label',motion.moving?'Приостановить анимацию':'Запустить анимацию');
    pause.toggleAttribute('data-paused',!motion.moving);

  }
  function layout(){
    if(active==='contact'){signal.place();return}
    const sky=current?.querySelector('.dust');
    if(!sky)return;
    const dpr=Math.min(devicePixelRatio,2,3840/sky.clientWidth);
    const w=sky.width=Math.ceil(sky.clientWidth*dpr),h=sky.height=Math.ceil(sky.clientHeight*dpr);
    const ctx=sky.getContext('2d');let seed=234;
    const rand=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296);
    for(let i=0;i<sky.clientWidth*.55;i++){
      ctx.fillStyle='rgba(255,235,215,'+(rand()**3*.62+.06)+')';
      const r=(rand()**3*1.1+.45)*dpr;ctx.fillRect(rand()*w,rand()*h,r,r);
    }
  }
  pause.onclick=()=>{
    if(active==='contact')signal.stop();
    $('.motion-control').click();sync();
  };
  document.addEventListener('keydown',e=>{
    if(e.code==='Space'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!dialog.open&&!pause.hidden&&
      (e.target===document.body||e.target.matches('main h1'))){
      e.preventDefault();pause.click();
    }
    if(e.key==='Escape'){
      if(travel)travel.finish();
      else if(active==='contact')signal.stop();
    }
  });
  matchMedia('(prefers-reduced-motion:reduce)').addEventListener('change',()=>{signal.stop();sync()});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&travel)travel.finish();

    sync();
  });
  const frame=$('.portrait-frame');
  const fine=matchMedia('(min-aspect-ratio:11/10) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  let tick=0,x=0,y=0;
  function lean(dx,dy){
    x=dx;y=dy;
    if(!tick)tick=requestAnimationFrame(()=>{
      tick=0;
      frame.style.setProperty('--lean',x+'px');
      frame.style.setProperty('--lift',y+'px');
    });
  }
  $('.about').addEventListener('pointermove',e=>{
    if(fine.matches&&motion.moving&&!travel&&!dialog.open)lean((e.clientX/innerWidth-.5)*12,(e.clientY/innerHeight-.5)*8);
  });
  $('.about').addEventListener('pointerleave',()=>{if(x||y)lean(0,0)});
  let scheduled=0;
  window.addEventListener('resize',()=>{
    if(current&&!scheduled)scheduled=requestAnimationFrame(()=>{scheduled=0;layout()});
  });

  function show(page){
    if(dialog.open)dialog.close();
    if(active==='contact'){
      signal.release();clipboardRun++;feedback.textContent='';clearTimeout(clearFeedback);
    }
    if(active!==page){
      const sky=current?.querySelector('.dust');
      if(sky)sky.width=sky.height=1;
    }
    active=page;warm(page);
    for(const el of pages)el.hidden=el.dataset.view!==page;
    current=pages.find(el=>!el.hidden);
    if(current)current.scrollTop=0;
    layout();sync();
    return current?.querySelector('h1');
  }
  const keyframes={projects:'translateY(3%)',about:'scale(1.05)',contact:'translateX(3%)'};
  window.chapters={show,warm,get travelling(){return !!travel},
    cancelTravel(){
      if(arriving){arriving.cancel();arriving=null}
      if(!travel)return;
      travel.onfinish=null;travel.cancel();travel=null;sync();
    },
    travel(dest,finish){
      if(!current?.animate){finish();return}
      const outward=dest==='home'?'scale(.97)':'scale(1.045)';
      travel=current.animate([{opacity:1,transform:'none'},{opacity:0,transform:outward}],
        {duration:340,easing:'cubic-bezier(.5,0,.9,.65)',fill:'forwards'});
      sync();
      travel.onfinish=()=>{
        travel.cancel();travel=null;finish();
        const el=current||$('.intro');
        arriving=el.animate([{opacity:0,...(current?{transform:keyframes[dest]}:{})},{opacity:1,...(current?{transform:'none'}:{})}],
          {duration:540,easing:'cubic-bezier(.16,.76,.32,1)'});
      };
    }
  };
})();
