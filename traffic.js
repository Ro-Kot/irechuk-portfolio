// Distant traffic. All flights use the station clock, including pauses.
window.createTraffic = function createTraffic(canvas) {
  'use strict';
  const ctx=canvas.getContext('2d');
  if(!ctx)return {layout(){},render(){}};
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>clamp(x)**2*(3-2*clamp(x));
  const jump=.39, after=.36;
  // Flight start, direction, time under local thrust, bearings (wide / tall),
  // range in hull-canvas widths, transverse drift, point brightness.
  const routes=[
    [-3.6, 1, 7.6, 193, 265, 1.17, .08, 1],
    [ 1.1,-1, 9.5, 151, 313, 1.02,-.06, .86],
    [ 6.7, 1, 9.1, 223, 284, 1.15,-.09, .83],
    [11.4,-1, 8.6, 183, 250, 1.34, .10, 1],
    [16.9, 1, 7.2, 132,  14,  .91, .05, .91],
    [21.1,-1,10.3, 210, 275, 1.26,-.11, .8],
    [26.7, 1, 9.9, 172, 300, 1.41, .07, .96],
    [32.1,-1, 8.3, 233, 337, 1.05, .06, .83],
    [37.3, 1, 8.1, 202, 255, 1.30,-.10, .9],
    [42.8,-1, 9.8, 159, 288, 1.12,-.05, .95]
  ];
  let radius,unit,left,top,width,height,paths=[];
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
    paths=routes.map(([start,direction,duration,wide,narrow,range,bend,energy])=>{
      const a=(tall?narrow:wide)*Math.PI/180;
      const dx=Math.cos(a),dy=Math.sin(a);
      // Keep local flight in the dark gap between disk, station and text.
      const limitX=dx<0?(cx-(tall?9:Math.min(W*.30,cx-radius*.97)))/-dx:(W-cx-8)/dx;
      const limitY=dy<0?(cy-H*.534)/-dy:(H*(tall?.87:.973)-cy)/dy;
      const available=Math.min(limitX,limitY)/radius;
      const reach=Math.min(range,available*.82);
      const jumpLength=radius*Math.min(.71,available-reach);
      const far=reach*radius+jumpLength;
      x0=Math.min(x0,dx*far);x1=Math.max(x1,dx*far);
      y0=Math.min(y0,dy*far);y1=Math.max(y1,dy*far);
      return {start,direction,duration,dx,dy,reach,jumpLength,bend,energy};
    }).filter(p=>p.reach>.49);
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
  const dirty=new Float64Array(routes.length*4);
  let dirtyCount=0;
  function render(time){
    for(let i=0;i<dirtyCount;i+=4){
      ctx.clearRect(dirty[i],dirty[i+1],dirty[i+2],dirty[i+3]);
    }
    dirtyCount=0;
    // Match the sub-pixel bob of the docking hub, without sampling WebGL.
    const bx=radius*.0108*Math.sin(time*.38),by=radius*.0076*Math.sin(time*.44);
    for(const p of paths){
      const age=((time-p.start)%52+52)%52;
      if(age>p.duration+jump+after)continue;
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
