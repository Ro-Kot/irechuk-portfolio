// Distant traffic. All flights use the station clock, including pauses.
window.createTraffic = function createTraffic(canvas) {
  'use strict';
  const ctx=canvas.getContext('2d');
  if(!ctx)return {layout(){},render(){}};
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const jump=.39, after=.36;
  const random=(min,max)=>min+Math.random()*(max-min);
  const capacity=4, paths=[], bearings=[];
  let radius,unit,left,top,width,height,next=0,last=-1;
  // Store the relative bearing so resizing never rolls a new trip.
  function project(p){
    const lane=bearings[Math.floor(p.course*bearings.length)];
    p.dx=lane.dx;p.dy=lane.dy;
    p.reach=Math.min(p.range,lane.available*.82);
    p.jumpLength=radius*Math.min(.71,lane.available-p.reach);
  }
  function launch(start){
    // Avoid stacking several lights on the same approach.
    let course=0,best=-1;
    for(let i=0;i<12;i++){
      const candidate=Math.random();
      let gap=1;
      for(const path of paths)gap=Math.min(gap,Math.abs(path.course-candidate));
      if(gap>best){best=gap;course=candidate}
      if(gap>.15)break;
    }
    const p={start,course,direction:Math.random()<.5?1:-1,
      duration:random(7,12),range:random(.93,1.56),
      bend:random(-.11,.11),energy:random(.77,1.04)};
    project(p);
    paths.push(p);
    const roll=Math.random();
    if(roll<.15){
      // Occasionally let every outstanding flight finish before the next one.
      next=Math.max(...paths.map(f=>f.start+f.duration+jump+after))+random(1.3,5.5);
    }else{
      next=start+(roll<.52?random(.55,2.6):random(2.6,7.8));
    }
  }
  function advance(time){
    if(last<0||time<last||time-last>20){
      paths.length=0;
      launch(time-random(1.6,4.6));
    }
    last=time;
    for(let i=paths.length-1;i>=0;i--){
      const p=paths[i];
      if(time>=p.start+p.duration+jump+after)paths.splice(i,1);
    }
    if(time>=next&&paths.length<capacity)launch(time);
  }
  function layout(){
    const hull=document.querySelector('.vessel');
    const shot=hull.parentElement.getBoundingClientRect();
    const W=innerWidth,H=innerHeight;
    // Use the untransformed CSS anchor; rotation and bob stay on the original hull.
    const css=getComputedStyle(hull);
    const cx=shot.left+parseFloat(css.left),cy=shot.top+parseFloat(css.top);
    radius=parseFloat(css.width);
    unit=Math.max(.87,Math.min(2.6,radius/171));
    const tall=cx<radius*1.72;
    let x0=0,x1=0,y0=0,y1=0;
    bearings.length=0;
    // Measure the usable arc once per layout, including clearance for jumps.
    for(let deg=tall?225:83;deg<=(tall?385:261);deg+=.5){
      const a=deg*Math.PI/180;
      const dx=Math.cos(a),dy=Math.sin(a);
      // Keep local flight in the dark gap between disk, station and text.
      const limitX=dx<0?(cx-(tall?9:Math.min(W*.30,cx-radius*.97)))/-dx:(W-cx-8)/dx;
      const limitY=dy<0?(cy-H*.534)/-dy:(H*(tall?.87:.973)-cy)/dy;
      const available=Math.min(limitX,limitY)/radius;
      if(available<.68)continue;
      bearings.push({dx,dy,available});
      const reach=Math.min(1.56,available*.82);
      const jumpLength=radius*Math.min(.71,available-reach);
      const far=reach*radius+jumpLength;
      x0=Math.min(x0,dx*far);x1=Math.max(x1,dx*far);
      y0=Math.min(y0,dy*far);y1=Math.max(y1,dy*far);
    }
    if(bearings.length)paths.forEach(project);
    const pad=Math.ceil(.17*radius+22*unit);
    const x=Math.max(0,Math.floor(cx+x0-pad)),y=Math.max(0,Math.floor(cy+y0-pad));
    width=Math.min(W,Math.ceil(cx+x1+pad))-x;
    height=Math.min(H,Math.ceil(cy+y1+pad))-y;
    left=cx-x;top=cy-y;
    const dpr=Math.min(devicePixelRatio||1,3,2000/width,1400/height);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    Object.assign(canvas.style,{position:'absolute',left:x+'px',top:y+'px',width:width+'px',height:height+'px'});
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    dirtyCount=0;
    ctx.globalCompositeOperation='lighter';
  }
  function light(x,y,size,alpha,color){
    if(alpha<=.001)return;
    const g=ctx.createRadialGradient(x,y,0,x,y,size);
    g.addColorStop(0,'#ffffff');g.addColorStop(.14,color+'af');
    g.addColorStop(.42,color+'32');g.addColorStop(1,color+'00');
    ctx.globalAlpha=clamp(alpha);ctx.fillStyle=g;
    ctx.fillRect(x-size,y-size,size*2,size*2);
  }
  function streak(x,y,length,alpha,color){
    if(alpha<=.001||Math.abs(length)<.1)return;
    const g=ctx.createLinearGradient(x,y,x+length,y);
    g.addColorStop(0,'#fffefa');g.addColorStop(.22,color+'cc');g.addColorStop(1,color+'00');
    ctx.globalAlpha=clamp(alpha);ctx.strokeStyle=g;ctx.lineWidth=unit*.95;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+length,y);ctx.stroke();
  }
  // Erase only the previous points and their wakes. Clear all rectangles
  // before drawing to avoid punching holes where two routes intersect.
  const dirty=new Float64Array(capacity*4);
  let dirtyCount=0;
  function render(time){
    for(let i=0;i<dirtyCount;i+=4){
      ctx.clearRect(dirty[i],dirty[i+1],dirty[i+2],dirty[i+3]);
    }
    dirtyCount=0;
    if(!bearings.length)return;
    advance(time);
    // Match the sub-pixel bob of the docking hub, without sampling WebGL.
    const bx=radius*.0108*Math.sin(time*.38),by=radius*.0076*Math.sin(time*.44);
    for(const p of paths){
      const age=time-p.start;
      const t=p.direction===1?age:p.duration+jump+after-age;
      const u=clamp(t/p.duration),v=t-p.duration;
      const local=u*(.26+.74*u);
      const r=radius*(.325+(p.reach-.325)*local);
      const offset=radius*p.bend*16*u*u*(1-u)*(1-u);
      const thrust=clamp(v/jump),dist=p.jumpLength*thrust**2.5;
      const fade=smooth(u*8)*(1-smooth((thrust-.36)/.64));
      const flash=Math.exp(-((v-.045)**2)/.012);
      const tint=p.direction>0?'#ffc383':'#abdfff';
      const power=p.energy*(.91+.09*Math.sin(t*3.4+p.start));
      const ox=left+bx*(1-local),oy=top+by*(1-local);
      const px=ox+p.dx*r-p.dy*offset,py=oy+p.dy*r+p.dx*offset;
      // The flash appears at the fixed jump point before the ship reaches it.
      const pad=v>-.45 ? 25*unit+3+Math.abs(radius*p.reach-r)+Math.abs(offset) : 9*unit+3;
      dirty[dirtyCount++]=px+Math.min(0,p.dx*dist)-pad;
      dirty[dirtyCount++]=py+Math.min(0,p.dy*dist)-pad;
      dirty[dirtyCount++]=Math.abs(p.dx*dist)+2*pad;
      dirty[dirtyCount++]=Math.abs(p.dy*dist)+2*pad;
      ctx.save();
      ctx.translate(ox,oy);
      ctx.transform(p.dx,p.dy,-p.dy,p.dx,0,0);
      const x=r+dist;
      light(x,offset,8*unit,fade*power*.78,tint);
      if(fade>0){
        ctx.globalAlpha=fade;ctx.fillStyle='#fffcf2';
        ctx.beginPath();ctx.arc(x,offset,unit*power*1.13,0,Math.PI*2);ctx.fill();
      }
      if(v>-.45){
        const gate=radius*p.reach;
        light(gate,0,21*unit,flash*.96,tint);
        streak(gate,0,22*unit,flash*.8,tint);
        streak(gate,0,-12*unit,flash*.54,tint);
        // The luminous wake collapses outwards after the point has gone.
        const tail=p.jumpLength*clamp((v-.16)/jump)**2.5;
        const trail=smooth(thrust*4)*(1-smooth((v-.2)/.34));
        if(p.direction>0)streak(x,0,tail-dist,trail,tint);
        else streak(gate+tail,0,dist-tail,trail,tint);
      }
      ctx.restore();
    }
  }
  return {layout,render};
};
