(()=>{
'use strict';
const $=s=>document.querySelector(s), scene=$('.reach'),earth=$('#earth'),label=$('#location'),canvas=$('#burst'),g=canvas.getContext('2d');
const phone=matchMedia('(max-aspect-ratio:11/10)'),reduce=matchMedia('(prefers-reduced-motion:reduce)');
let W,H,R,C,T,origin,start,raf=0,source=null,leader,compact,beginZoom=1,scale=1;
const tau=Math.PI*2,rad=tau/360,sat=x=>Math.min(1,Math.max(0,x)),smooth=t=>sat(t)**2*(3-2*sat(t)),fade=(t,a,b)=>smooth((t-a)/(b-a));
const city={lat:47.236389,lon:39.713889};
// Same unit sphere, camera and focal length as globe.cpp.
function project(lat,lon){
 const a=26*rad,b=lat*rad,l=(lon-50)*rad,c=Math.cos(b)*Math.cos(l);
 const k=Math.sqrt(2.2**2-1)/(2.2-(Math.sin(a)*Math.sin(b)+Math.cos(a)*c));
 return {x:C.x+R*k*Math.cos(b)*Math.sin(l),y:C.y-R*k*(Math.cos(a)*Math.sin(b)-Math.sin(a)*c)};
}
function prepare(c){
 const ratio=Math.min(2,devicePixelRatio,3840/W,3840/H);
 c.width=Math.round(W*ratio);c.height=Math.round(H*ratio);
 const ctx=c.getContext('2d');ctx.setTransform(ratio,0,0,ratio,0,0);return ctx;
}
function radius(w,h){
 return phone.matches?Math.min(.91*w,.55*h):Math.min(.536*w,.98*h);
}
// Size the map for the projected diameter at peak zoom. Upgrade on resize,
// but never fetch a second, smaller asset if the larger texture is resident.
const failedMaps=new Set();
function load(){
 const pixels=radius(innerWidth,innerHeight)*2.16*devicePixelRatio;
 const {smallSrc:small,src:large}=earth.dataset;
 const current=earth.getAttribute('src');
 const low=small&&(pixels<=2048||navigator.connection?.saveData);
 if(current&&!failedMaps.has(current)&&(current===large||low))return;
 const preferred=low?[small,large]:[large,small];
 const next=preferred.find(url=>url&&!failedMaps.has(url));
 if(next&&next!==current)earth.src=next;
}
earth.addEventListener('load',async()=>{
 // With decoding=async the load event can precede the first paint.
 try{await earth.decode()}catch{}
 if(earth.complete&&earth.naturalWidth)scene.classList.add('mapped');
});
earth.addEventListener('error',()=>{
 scene.classList.remove('mapped');
 failedMaps.add(earth.getAttribute('src'));
 load();
});
window.addEventListener('online',()=>{
 if(!failedMaps.size)return;
 failedMaps.clear();
 if(earth.complete&&!earth.naturalWidth)earth.removeAttribute('src');
 if(!scene.hidden)load();
});
function place(){
 if(scene.hidden)return;
 W=scene.clientWidth;H=scene.clientHeight;compact=phone.matches;
 R=radius(W,H);load();
 if(compact){
   const tablet=fade(W/H,.61,.96);
   C={x:W*(.685-.04*tablet),y:(.53+.047*tablet)*H+R};
 }else{
   C={x:W*.931,y:H*.229+R};
 }
 orbit();
 T=project(city.lat,city.lon);
 const left=C.x-1.24*R, top=C.y-1.24*R;
 Object.assign(earth.style,{width:2*R+'px',left:left+'px',top:top+'px',transformOrigin:(T.x-left)+'px '+(T.y-top)+'px'});
 // Retain a dim atmospheric rim while the first map is in flight.
 scene.style.setProperty('--earth-r',R+'px');
 scene.style.setProperty('--earth-x',C.x+'px');
 scene.style.setProperty('--earth-y',C.y+'px');
 const sky=prepare($('#stars'));let state=172356;
 const random=()=>((state=Math.imul(state,16807)>>>0)/4294967296);
 for(let i=0;i<W*H/1650;i++){
   const x=random()*W,y=random()*H,q=random();
   if(Math.hypot(x-C.x,y-C.y)<R*1.04)continue;
   sky.fillStyle='rgba(255,244,227,'+(.085+q**6*.63)+')';const r=.23+.63*q**5;
   sky.beginPath();sky.arc(x,y,r,0,tau);sky.fill();
 }
 if(source){geometry();paint(Math.max(0,performance.now()-start))}
}
// Lay out the controls on a concentric arc outside the visible Earth.
function orbit(){
 const radius=R+(compact?Math.min(.16*W,.082*H):Math.min(.091*W,.133*H));
 function point(i){
   if(compact){
     const x=W*(.18+i*.32);
     return [x,C.y-Math.sqrt(Math.max(0,radius*radius-(x-C.x)**2))];
   }
   const angle=(27+16.5*i)*rad;
   return [C.x-radius*Math.sin(angle),C.y-radius*Math.cos(angle)];
 }
 // The ends must lie on the true circle even if they extend off-screen.
 const [x,y]=compact?[C.x-radius,C.y]:point(-1);
 const [u,v]=compact?[C.x+radius,C.y]:point(3);
 $('#trail').setAttribute('d','M'+x+' '+y+' A'+radius+' '+radius+' 0 0 '+Number(compact)+' '+u+' '+v);
 scene.querySelectorAll('.satellite').forEach((el,i)=>{
   const [x,y]=point(i);el.style.left=x+'px';el.style.top=y+'px';
 });
}
// Keep the transmission layer tightly cropped. The rest of the sky is static.
function fitLayer(points){
 const pad=106*Math.max(.78,Math.min(W/1180,1.9));
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const x=Math.max(0,Math.floor(Math.min(...xs)-pad));
 const y=Math.max(0,Math.floor(Math.min(...ys)-pad));
 const w=Math.min(W,Math.ceil(Math.max(...xs)+pad))-x;
 const h=Math.min(H,Math.ceil(Math.max(...ys)+pad))-y;
 const d=Math.min(2,devicePixelRatio,3840/W,3840/H);
 canvas.width=Math.ceil(w*d);canvas.height=Math.ceil(h*d);
 Object.assign(canvas.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
 g.setTransform(canvas.width/w,0,0,canvas.height/h,-x*canvas.width/w,-y*canvas.height/h);
}
function geometry(){
 const icon=source.querySelector('.vehicle').getBoundingClientRect();
 const box=scene.getBoundingClientRect();
 origin={x:(icon.left+icon.width/2-box.left)*W/box.width,y:(icon.top+icon.height/2-box.top)*H/box.height};
 const dx=T.x-origin.x,dy=T.y-origin.y;
 const p1={x:origin.x+dx*(compact?.27:.38),y:origin.y+(compact?dy*.39:-.025*H)};
 const p2={x:compact?T.x+.15*W:origin.x+dx*.75,y:T.y-(compact?.15*dy:.104*H)};
 const at=t=>{
   const s=1-t,coord=k=>origin[k]*s*s*s+3*p1[k]*s*s*t+3*p2[k]*s*t*t+T[k]*t*t*t;
   return {x:coord('x'),y:coord('y')};
 };
 // Resample by arc length so wavefronts keep their separation.
 let poly=[{...origin,d:0}],d=0;
 for(let i=1;i<=180;i++){
  const p=at(i/180),q=poly[i-1];d+=Math.hypot(p.x-q.x,p.y-q.y);poly.push({...p,d});
 }
 let j=1;curve=[];
 for(let i=0;i<=200;i++){
  let u=d*i/200;while(j<180&&poly[j].d<u)j++;
  const a=poly[j-1],b=poly[j],f=(u-a.d)/(b.d-a.d);
  curve.push({x:a.x+f*(b.x-a.x),y:a.y+f*(b.y-a.y)});
 }
 curve[200]=T;
 label.innerHTML='Ростов-на-Дону<small>47.2364° N &nbsp; 39.7139° E</small>';
 const w=label.offsetWidth,h=label.offsetHeight;
 const lx=Math.max(16,T.x-w-(compact?22:W*.052)),ly=Math.min(H-h-10,T.y+(compact?H*.052:H*.082));
 label.style.left=lx+'px';label.style.top=ly+'px';
 leader=[T,{x:T.x-(ly-T.y)-h*.36,y:ly+h*.36},{x:lx+w+10,y:ly+h*.36}];
 if(compact||leader[2].x>leader[1].x)leader=[T,{x:T.x-18,y:ly-10},{x:lx+w*.59,y:ly-10}];
 fitLayer([...leader,origin,p1,p2]);
}
let curve=[],timer;
function dot(p,r,color,alpha=1){
 g.globalAlpha=sat(alpha);g.fillStyle=color;g.beginPath();g.arc(p.x,p.y,r,0,tau);g.fill();
}
function halo(p,r,alpha){
 const grad=g.createRadialGradient(p.x,p.y,0,p.x,p.y,r);
 grad.addColorStop(0,'#fffada');grad.addColorStop(.095,'#ffb74a');grad.addColorStop(.33,'#ff852044');grad.addColorStop(1,'#ff681000');
 dot(p,r,grad,alpha);
}
function ring(p,r,alpha,width=1,ratio=1){
 g.globalAlpha=sat(alpha);g.lineWidth=width;g.strokeStyle='#ffcb74';g.beginPath();g.ellipse(p.x,p.y,r,r*ratio,-.21,0,tau);g.stroke();
}
function line(points,alpha,width=1,color='#ffb552'){
 if(!points.length)return;
 g.globalAlpha=sat(alpha);g.strokeStyle=color;g.lineWidth=width;
 g.beginPath();g.moveTo(points[0].x,points[0].y);for(const p of points)g.lineTo(p.x,p.y);g.stroke();
}
function zoom(z){if(z===scale)return;scale=z;earth.style.transform='scale('+z+')'}
function paint(ms){
 const motion=window.orbitScene.moving&&!reduce.matches;
 const t=ms/1000,unit=Math.max(.78,Math.min(W/1180,1.9)),arrive=1.38;
 const m=sat((t-.14)/1.24),f=.5-.5*Math.cos(m*Math.PI);
 const a=t-arrive,out=1-fade(t,4.35,5.1),sz=compact?.047:.079;
 zoom(!motion?1:1+((beginZoom-1)*(1-fade(t,0,1.65))+sz*fade(t,0,1.65))*(1-fade(t,3.8,5.25)));
 g.clearRect(0,0,W,H);g.globalCompositeOperation='lighter';g.lineCap='round';
 if(motion&&a<1.46){
  halo(origin,32*unit,(1-fade(t,.08,.54))*.9);
  for(let i=0;i<2;i++){
    const u=sat((t-i*.13)/.54);if(u>0&&u<1)ring(origin,(3+u*24)*unit,(1-u)**1.6*.8);
  }
  const pos=f*200,idx=Math.floor(pos),p=curve[idx],q=curve[Math.min(200,idx+1)],head={x:p.x+(q.x-p.x)*(pos-idx),y:p.y+(q.y-p.y)*(pos-idx)};
  const pts=curve.slice(0,idx+1).concat(head);
  const trail=1-fade(a,.16,1.45);
  line(pts,.47*trail,unit*.85);
  for(let j=7;j>=0;j--)line(pts.slice(-j*6-3),(.11+.023*(7-j))*trail,unit*(.9+j*.35),'#ffa537');
  const crossing=Math.abs(Math.hypot(head.x-C.x,head.y-C.y)-R*scale);
  if(crossing<R*.09)halo(head,unit*56,(1-crossing/(R*.09))*.91);
  if(a<0){
   const dir=Math.atan2(q.y-p.y,q.x-p.x);
   for(let j=0;j<3;j++){
    const u=((t*2.15+j/3)%1);g.globalAlpha=(1-u)*.74*fade(m,0,.16)*(1-fade(m,.77,1));
    g.strokeStyle='#ffda91';g.lineWidth=1.15*unit;g.beginPath();g.arc(head.x,head.y,(5+u*25)*unit,dir-.83,dir+.83);g.stroke();
   }
   for(let j=1;j<=6;j++){const v=curve[idx-j*6];if(v)dot(v,unit*(1.55-j*.15),'#ffe3a2',.88-j*.115)}
   halo(head,30*unit,1);dot(head,3.25*unit,'#fffdf4');
  }
 }
 if(a>=0){
  const u=!motion?0:Math.exp(-a*3.2);
  halo(T,(22+82*u)*unit,(.68+u)*out);
  dot(T,3.35*unit,'#fff9e6',out);ring(T,10*unit,.94*out,1.1*unit);
  if(motion)for(let j=0;j<3;j++){
   const v=sat((a-j*.19)/1.18);if(v>0&&v<1)ring(T,(10+63*(1-(1-v)**1.5))*unit,(1-v)**1.55*.96,1.28*unit,.79);
  }
  line(leader,fade(a,.03,.35)*out*.9,.92*unit,'#ffcf89');
 }
 label.style.opacity=fade(a,.08,.43)*out;
}
function stop(){
 clearTimeout(timer);cancelAnimationFrame(raf);raf=0;zoom(1);g.clearRect(0,0,W,H);label.style.opacity=0;label.replaceChildren();
 source?.classList.remove('hot');source=null;
 canvas.width=canvas.height=1;
}
function play(btn){
 beginZoom=scale;stop();source=btn;source.classList.add('hot');geometry();start=performance.now();

 const frame=now=>{
   const elapsed=Math.max(0,now-start);
   if(elapsed>=5270){stop();return}
   paint(elapsed);
   if(elapsed>3030&&elapsed<3730){
     timer=setTimeout(()=>{raf=requestAnimationFrame(frame)},3760-elapsed);
   }else raf=requestAnimationFrame(frame);
 };
 if(!window.orbitScene.moving || reduce.matches){paint(2200);start-=2200;timer=setTimeout(stop,2900);}
 else frame(start);
}
function release(){
 stop();
 const sky=$('#stars');sky.width=sky.height=1;
}
window.rostovSignal={load,place,play,stop,release};
})();
