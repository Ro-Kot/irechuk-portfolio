/*
 * The lens only runs during navigation. Paint the visible scene once using
 * the layout the browser measured, then trace rays back to this plane.
 * No screen capture permission, DOM cloning or network requests are needed.
 */
window.createLens = function createLens(output) {
  'use strict';
  const $ = query => document.querySelector(query);
  const rect = el => el.getBoundingClientRect();
  const surface = document.createElement('canvas');
  let paint, width, height, from, renderer;

  function words(ctx, el) {
    const css = getComputedStyle(el);
    const range = document.createRange();
    range.selectNodeContents(el);
    const b = range.getBoundingClientRect();
    ctx.save();
    ctx.font = css.fontWeight+' '+css.fontSize+' '+css.fontFamily;
    if ('letterSpacing' in ctx) ctx.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing;
    ctx.fillStyle = css.color;
    const m = ctx.measureText(el.textContent);
    const baseline = (b.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent)/2;
    ctx.translate(b.left, b.top);
    ctx.scale(b.width / (m.width || 1), 1);
    ctx.fillText(el.textContent, 0, Number.isFinite(baseline) ? baseline : b.height*.8);
    ctx.restore();
  }

  function icon(svg) {
    const t = svg.getScreenCTM();
    if (!t) return;
    paint.save();
    paint.transform(t.a,t.b,t.c,t.d,t.e,t.f);
    paint.strokeStyle = getComputedStyle(svg).color;
    paint.lineWidth = parseFloat(svg.getAttribute('stroke-width'));
    svg.querySelectorAll('path').forEach(p => paint.stroke(new Path2D(p.getAttribute('d'))));
    paint.restore();
  }

  // Paint an absolutely positioned element with the same compositor
  // transform and local transform origin used by the live scene.
  function localTransform(element) {
    const css=getComputedStyle(element);
    const matrix=new DOMMatrix(css.transform==='none'?undefined:css.transform);
    const [ox,oy]=css.transformOrigin.split(' ').map(parseFloat);
    paint.translate(element.offsetLeft+ox,element.offsetTop+oy);
    paint.transform(matrix.a,matrix.b,matrix.c,matrix.d,matrix.e,matrix.f);
    paint.translate(-ox,-oy);
  }
  function background() {
    const world=$('.universe'),scene=$('.horizon'),plate=scene.parentElement;
    paint.save();
    localTransform(world);
    const w=plate.offsetWidth,h=plate.offsetHeight;
    const x=plate.offsetLeft-w,y=plate.offsetTop-h/2;
    if(scene.naturalWidth){
      paint.drawImage(window.platePixels(scene)||scene,x,y,w,h);
      const css=getComputedStyle(scene);
      function feather(key,fx,fy,dx,dy){
        const f=parseFloat(css.getPropertyValue(key))*.01;
        if(!f)return;
        const g=paint.createLinearGradient(fx,fy,fx+dx*f,fy+dy*f);
        g.addColorStop(0,'#030202');
        if(key==='--cover-top'){g.addColorStop(.25,'#030202dd');g.addColorStop(.75,'#03020222');}
        g.addColorStop(1,'#03020200');
        paint.fillStyle=g;paint.fillRect(x,y,w,h);
      }
      feather('--cover-top',x,y,0,h);
      feather('--cover-end',x,y+h,0,-h);
      feather('--cover-left',x,y,w,0);
    }
    paint.drawImage($('.stars'),0,0,world.clientWidth,world.clientHeight);
    const disk=$('.plasma');
    if(scene.naturalWidth&&disk.style.width){
      window.orbitScene.paintDisk();
      paint.drawImage(disk,parseFloat(disk.style.left),parseFloat(disk.style.top),parseFloat(disk.style.width),parseFloat(disk.style.height));
    }
    paint.restore();
    const ship=$('.vessel'),hull=ship.querySelector('img');
    if(hull.naturalWidth){
      paint.save();
      localTransform(ship);
      const lit=ship.querySelector('canvas');
      paint.drawImage(lit||window.platePixels(hull)||hull,0,0,ship.offsetWidth,ship.offsetHeight);
      paint.restore();
    }
    const shade=paint.createLinearGradient(0,0,0,height*.18);
    shade.addColorStop(0,'#000000a8');
    shade.addColorStop(.45,'#00000059');
    shade.addColorStop(1,'#00000000');
    paint.fillStyle=shade;
    paint.fillRect(0,0,width,height*.18);
  }

  function imprint() {
    paint.setTransform(surface.width/width,0,0,surface.height/height,0,0);
    paint.fillStyle = '#030202';
    paint.fillRect(0,0,width,height);
    if ($('.intro').hidden) {
      paint.drawImage($('.night'),0,0,width,height);
      words(paint,$('.chapter h1'));
    } else {
      background();
      const cut = rect($('.intro h1 span:last-child'));
      paint.save();
      paint.beginPath();
      paint.rect(0,0,width,cut.bottom+cut.height*.168);
      paint.clip();
      const em=parseFloat(getComputedStyle($('.intro h1')).fontSize)*surface.width/width;
      paint.shadowBlur=em*.06;
      paint.shadowOffsetY=em*.012;
      paint.shadowColor='rgb(0 0 0 / 56%)';
      document.querySelectorAll('.intro h1 span').forEach(el => words(paint,el));
      paint.restore();
      words(paint,$('.role'));
    }
    icon($('.brand svg'));
    document.querySelectorAll('nav a').forEach(el => {
      words(paint,el.querySelector('span') || el);
      if (el.hasAttribute('aria-current') || el.matches(':hover')) {
        const b = rect(el);
        paint.fillStyle = '#fff';
        paint.fillRect(b.left,b.top + b.height*.5 + parseFloat(getComputedStyle(el).fontSize)*.81, b.width, 1);
      }
    });
    icon($('.contact svg'));
    const action = $('main:not([hidden]) .explore');
    words(paint,action.querySelector('.label'));
    const arrow = action.querySelector('.orbit');
    const css = getComputedStyle(arrow), b = rect(arrow);
    paint.lineWidth = parseFloat(css.borderTopWidth);
    paint.strokeStyle = css.borderTopColor;
    paint.fillStyle = css.backgroundColor;
    paint.beginPath();
    paint.arc(b.left+b.width/2,b.top+b.height/2,(b.width-paint.lineWidth)/2,0,Math.PI*2);
    paint.fill(); paint.stroke();
    icon(arrow.querySelector('svg'));
  }

  // r^2 = r0^2 - fall^2. The inner points fall faster, so a line of type
  // is pulled into a long arc before it disappears at the photon ring.
  function hardware(gl) {
    const program = gl.createProgram();
    function attach(type,code) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,[
      '#version 300 es',
      'out vec2 uv;',
      'void main(){',
      '  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);',
      '  uv=vec2(p.x,1.-p.y);',
      '  gl_Position=vec4(p*2.-1.,0.,1.);',
      '}'
    ].join('\n'));
    attach(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D frame;
uniform vec2 size, original;
uniform vec4 well;
out vec4 color;

void main(){
  vec2 p = uv*size-well.xy;
  float r = max(.01,length(p));
  float horizon = well.z, fall = well.w;
  float drift=fall/length(size);
  float scale=1.+.38*smoothstep(.053,.62,drift);
  float d = sqrt(r*r*scale*scale + fall*fall);
  float shear = .52*(d-r)/(r+4.*horizon+.01);
  vec2 direction = vec2(p.x+p.y*shear, p.y-p.x*shear)*inversesqrt(dot(p,p)*(1.+shear*shear)+.0001);
  vec2 sampleAt = (original + direction*d)/size;
  vec2 edge = min(sampleAt,1.-sampleAt);
  float coverage = smoothstep(-.0001,.0005+.34*drift,min(edge.x,edge.y));
  if (coverage<=0. || r<horizon*.985) {
    color=vec4(0.,0.,0.,1.); return;
  }
  vec3 light = texture(frame,sampleAt).rgb;
  float redshift = 1.-smoothstep(.97,2.7,r/max(.1,horizon));
  light *= mix(vec3(1.),vec3(.69,.41,.19),redshift);
  color=vec4(light*coverage,1.);
}
`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    const uniform = key => gl.getUniformLocation(program,key);
    const original = uniform('original'), size = uniform('size'), well = uniform('well');
    return {
      start(){
        output.width = surface.width;
        output.height = surface.height;
        gl.viewport(0,0,output.width,output.height);
        gl.uniform2f(original,from.x,from.y);
        gl.uniform2f(size,width,height);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,surface);
      },
      draw(x,y,r,fall){
        gl.uniform4f(well,x,y,r,fall);
        gl.drawArrays(gl.TRIANGLES,0,3);
      },
      release(){
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      }
    };
  }

  // Browsers without WebGL use the same radial mapping, calculated on the
  // CPU at a bounded sampling resolution. The stars and rim remain native.
  function software() {
    const ctx = output.getContext('2d',{alpha:false});
    paint = surface.getContext('2d',{alpha:false,willReadFrequently:true});
    let pixels, image, target, step, stride, scale, w, h;
    return {
      start(){
        scale = surface.width / width;
        stride = surface.width;
        pixels = new Uint32Array(paint.getImageData(0,0,stride,surface.height).data.buffer);
        step = Math.max(1/scale, Math.sqrt(width*height/560000));
        w = output.width = Math.round(width/step);
        h = output.height = Math.round(height/step);
        image = ctx.createImageData(w,h);
        target = new Uint32Array(image.data.buffer);
      },
      draw(x,y,r,fall){
        const k = fall*fall, drift = fall/Math.hypot(width,height);
        const q = Math.max(0,Math.min(1,(drift-.053)/.567));
        const contraction = (1+.38*q*q*(3-2*q))**2;
        const feather = .0005+.34*drift;
        const fx=1/(width*feather), fy=1/(height*feather);
        let n=0;
        for(let j=0;j<h;j++){
          const dy=(j+.5)*step-y, yy=dy*dy;
          for(let i=0;i<w;i++){
            const dx=(i+.5)*step-x, d2=dx*dx+yy+.001;
            const f=Math.sqrt(contraction+k/d2);
            const t=(f-1)*.52/(1+r*4/Math.sqrt(d2));
            const lens=f/Math.sqrt(1+t*t);
            const u=from.x+(dx+dy*t)*lens, v=from.y+(dy-dx*t)*lens;
            if(u<=0 || v<=0 || u>=width || v>=height) { target[n++]=0xff000000; continue; }
            const c=pixels[(v*scale|0)*stride+(u*scale|0)];
            const edge=Math.min(Math.min(u,width-u)*fx,Math.min(v,height-v)*fy);
            if (edge>=1) { target[n++]=c; continue; }
            const strength=(edge*edge*(3-2*edge)*256)|0;
            target[n++]=0xff000000 | ((((c&0xff00ff)*strength)>>>8)&0xff00ff) | ((((c&0xff00)*strength)>>>8)&0xff00);
          }
        }
        ctx.putImageData(image,0,0);
      },
      release(){ pixels=image=target=null; }
    };
  }

  function fallback() {
    const old = output;
    output = old.cloneNode();
    old.replaceWith(output);
    old.width = old.height = 1;
    renderer = software();
  }
  function setup() {
    if (renderer) return;
    try {
      const gl = output.getContext('webgl2',{alpha:false, antialias:false, depth:false, stencil:false});
      if (!gl) { renderer = software(); return; }
      renderer = hardware(gl);
      paint = surface.getContext('2d',{alpha:false});
      output.addEventListener('webglcontextlost', event => {
        if (event.target!==output) return;
        fallback();
        if (!output.hidden) window.dispatchEvent(new Event('passagecontextlost'));
      },{once:true});
    } catch { fallback(); }
  }

  return {
    setup, words,
    start(w,h,ratio,origin) {
      width=w; height=h; from=origin;
      setup();
      surface.width = Math.round(w*ratio);
      surface.height = Math.round(h*ratio);
      imprint();
      try { renderer.start(); }
      catch { fallback(); renderer.start(); }
      surface.width = surface.height = 1;
      output.hidden = false;
    },
    draw(x,y,r,fall) { renderer.draw(x,y,r,fall); },
    alpha(a) { output.style.opacity = a; },
    release(){
      if (output.hidden) return;
      output.hidden = true;
      output.width = output.height = 1;
      renderer?.release();
    }
  };
};
