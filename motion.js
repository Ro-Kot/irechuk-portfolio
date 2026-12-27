/*
 * Project the front of a tilted, optically thin disk and the lensed view
 * of its far side. Only the emission field evolves. The photographic light
 * envelope, shadow and distant stars stay at their original coordinates.
 */
window.createAccretionDisk = function createAccretionDisk(canvas, sky) {
  'use strict';
  const vertex = `#version 300 es
    precision highp float;
    out vec2 uv;
    void main() {
      vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      uv = vec2(p.x, 1.-p.y);
      gl_Position = vec4(p*2.-1.,0.,1.);
    }`;

  const fragment = `#version 300 es
    precision highp float;
    in vec2 uv;
    out vec4 result;
    uniform sampler2D envelope;
    uniform sampler2D turbulence;
    uniform float t;
    uniform float pxRatio;
    uniform vec3 feather;

    const float TAU = 6.28318530718;
    const float TILT = .12;
    const vec2 axis = vec2(.94909,-.31503);
    const vec2 side = vec2(.31503,.94909);
    // Turbulent fluctuations in the local comoving frame. The first
    // coordinate wraps exactly once around each orbit.
    vec2 sampleGas(vec2 cell) {
      vec2 field = texture(turbulence,cell*vec2(1.,.43)).rg - .5;
      vec2 c = cell + vec2(.019*field.y, .008*field.x);
      vec3 a = texture(turbulence,c).rgb - .5;
      c.y += .0028 * a.y;
      vec2 b = texture(turbulence,c*vec2(2.,2.83)).rg - .5;
      vec2 d = texture(turbulence,(c+vec2(.012*b.x,.0008*b.y))*vec2(5.,4.18)).ba - .5;
      d *= smoothstep(.44,1.77,pxRatio);
      float medial = 1.28*a.x + .79*b.x + .56*field.y + .66*d.x;
      float filaments = max(0., .72*a.z+1.6*b.y+1.13*d.y);
      return vec2(medial,filaments*filaments);
    }

    // Re-seed two out-of-phase parcels so Keplerian shear never winds
    // the same eddy indefinitely, even in a tab left open for hours.
    vec2 plasma(float phi,float lane,float angularSpeed) {
      const float period = 16.;
      float phase = fract(t/period);
      float b = fract(phase+.5);
      float f = .5-.5*cos(phase*TAU);
      vec2 parcel0 = vec2((phi - (phase-.5)*period*angularSpeed)/TAU, lane);
      vec2 parcel1 = vec2((phi - (b-.5)*period*angularSpeed)/TAU+.437, lane+.351);
      return mix(sampleGas(parcel1), sampleGas(parcel0), f)* (1.+.85*f*(1.-f));
    }

    void main() {
      vec2 p = (uv*vec2(1672.,941.)-vec2(1162.,462.))/282.;
      float x = dot(p,axis);
      float y = dot(p,side);
      // The reference camera sees the circular rim at a slight eccentricity.
      float lens = length(p*vec2(1.009,.987));
      float zone = smoothstep(.966,1.019,lens)*(1.-smoothstep(1.095,1.86,lens));
      float width = .294 + .123*smoothstep(.42,1.62,abs(x));
      float band = .26 - .092*smoothstep(.26,1.68,abs(x));
      float front = 1.-smoothstep(.032, width, abs(y-band));
      front *= 1.-smoothstep(3.43,4.29,abs(x));
      // The near stream occludes the receding side at both crossings.
      float visibility = smoothstep(.11,.54,abs(y-band));
      zone *= mix(.13,1.,visibility);
      if (zone+front < .001) { result=vec4(0.); return; }

      vec3 plate = texture(envelope,uv).rgb;
      float radiance = dot(plate,vec3(.39,.46,.15));
      float dust = smoothstep(.042,.29,radiance);
      if (dust<.001) { result=vec4(0.); return; }

      vec2 flux=vec2(0.);
      if (front>.001) {
        // Ray-plane intersection, rotating the camera around the projected
        // major axis. The near side crosses in front of the central shadow.
        float z = (y-.012)/TILT;
        vec3 world = vec3(x,z*TILT,z*sqrt(1.-TILT*TILT));
        float r = max(1.18,length(world));
        float phi = atan(x,max(.01,z));
        float omega = .059*pow(2./r,1.5);
        // Keep the high altitude layers optically thin.
        float lane = r*.0205 + y*.011;
        vec2 surface = plasma(phi,lane,omega);
        flux += front*surface * (.62+.38*smoothstep(.095,.21,y));
      }
      if (zone>.001 && front < .995) {
        // Far-side rings appear curved above and below the shadow.
        float phi = atan(y,x);
        float lane = .246*(lens-1.) + .009*sin(2.*phi) +.004*sin(5.*phi);
        float omega = -.064*pow(1./max(1.,lens),1.75);
        vec2 arcs = plasma(phi,lane,omega);
        flux += zone*(1.-front)*arcs*.82;
      }
      // One transparent pass models self-absorption, hot knots and filaments.
      // Keep fine static detail even when effects run at reduced resolution.
      float heat = flux.x*.78 + .62*flux.y;
      float exposure = dust * (1.-.38*smoothstep(.77,1.,radiance));
      float density = min(.76,abs(heat)*exposure*1.19);
      vec3 hot = mix(vec3(1.,.48,.145),vec3(1.,.947,.79),
             smoothstep(.04,.84,radiance+.4*flux.y+.14*zone));
      vec3 cold = plate*vec3(.54,.32,.16);
      vec3 color = heat > 0. ? hot : cold;
      float edge = clamp(uv.y/feather.x,0.,1.)*clamp((1.-uv.y)/feather.y,0.,1.)*clamp(uv.x/feather.z,0.,1.);
      result = vec4(color*density,density)*edge;
    }`;

  let seed = 0x9ea17;
  const rand = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
  let gl, program, tick, pixels, fallback, lost = false;
  function compile(p, type, src) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p,shader);
    gl.deleteShader(shader);
  }

  function createProgram(fs) {
    const p = gl.createProgram();
    compile(p,gl.VERTEX_SHADER,vertex);
    compile(p,gl.FRAGMENT_SHADER,fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    gl.uniform1i(gl.getUniformLocation(p,'envelope'),0);
    gl.uniform1i(gl.getUniformLocation(p,'turbulence'),1);
    return p;
  }
  function setup() {
    program = createProgram(fragment);
    gl.useProgram(program);
    tick = gl.getUniformLocation(program, 't');
    pixels = gl.getUniformLocation(program, 'pxRatio');
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const repeat = gl.REPEAT, clamp = gl.CLAMP_TO_EDGE;
    const noise = new Uint8Array(32*256*4);
    for(let i=0;i<noise.length;i++) noise[i]=Math.floor(rand()*256);
    for (let i=0;i<2;i++) {
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S,i===1?repeat:clamp);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T,i===1?repeat:clamp);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if (i===1) gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,32,256,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
      else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sky);
    }
    canvas.hidden = false;
  }

  // Light arcs are also projected at full display resolution when the
  // hardware cannot sustain fragment shading. The inclination on the near
  // side is identical to that of the WebGL renderer.
  function createFallback() {
    if (fallback) return;
    if (gl) {
      const replacement = document.createElement('canvas');
      replacement.className = canvas.className;
      const previous = canvas;
      canvas.replaceWith(replacement);
      canvas = replacement;
      gl = null;
      previous.width = previous.height = 1;
    }
    const ctx = canvas.getContext('2d',{alpha:true});
    const particles = [];
    // Orbital segments are seeded only once. Their angular velocities
    // are functions of radius, rather than synchronized keyframes.
    for (let i=0;i<2140;i++) {
      const ring = i<835;
      const r = ring ? 284+Math.pow(rand(),1.42)*128 : 341+Math.pow(rand(),1.42)*815;
      const rate = ring ? -.064*Math.pow(282/r,1.75) : -.059*Math.pow(564/r,1.5);
      const n = Math.pow(rand(),3);
      particles.push({ring, r, rate, a: rand()*Math.PI*2,
        length: (.022+rand()*.138), width:.53+rand()**1.5*2.7, depth:rand()*8-4,
        glow:.13+n*.50, phase:rand()*Math.PI*2, bright:rand()>.42});
    }
    const clamp = x=>Math.max(0,Math.min(x,1));
    fallback = (time) => {
      const w=canvas.width, h=canvas.height;
      ctx.setTransform(w/1672,0,0,h/941,0,0);
      ctx.clearRect(0,0,1672,941);
      ctx.translate(1162,462);
      ctx.rotate(-.3205);
      ctx.lineCap = 'round';
      for(const p of particles) {
        const a=p.a+time*p.rate, r=p.r, s=Math.sin(a);
        if (!p.ring && s<.08) continue;
        const x = r*Math.cos(a);
        const y = r*s * (p.ring?1:.12)+p.depth;
        const xp = 1162 + .94909*x+.31503*y, yp=462-.31503*x+.94909*y;
        if (xp>1740 || yp>1010 || yp < -70) continue;
        const skirt = 73-25*clamp((Math.abs(x)-66)/406);
        const fade = p.ring ? clamp((Math.abs(y-skirt)-34)/95)*(1-(r-284)/134) :
          clamp(1-Math.abs(y-skirt)/73)*clamp((s-.08)*3)*clamp((1150+x)/280);
        const edge=clamp(yp/(941*fadeEdges[0]))*clamp((941-yp)/(941*fadeEdges[1]))*
                   clamp(xp/(1672*fadeEdges[2]));
        if (fade*edge<.028) continue;
        ctx.globalAlpha = Math.min(1,p.glow*fade*edge*(.79+.41*Math.sin(time*1.13+p.phase)));
        ctx.lineWidth = p.width;
        ctx.strokeStyle = p.bright?'#ffebc5':'#aa531d';
        ctx.beginPath();
        ctx.ellipse(0,p.depth,r,r*(p.ring?1:.12),0,a-p.length*.5,a+p.length*.5);
        ctx.stroke();
      }
    };
  }
  let fadeEdges = [.00001,.00001,.00001];
  let scale = 1, elapsed = 0, samples = 0, prev = 0, previousTime = 0;
  let lastNative=0, stepDowns=0, cooldown=2;
  function resize() {
    const width = Math.round(Math.min(5120,canvas.getBoundingClientRect().width*(devicePixelRatio||1)));
    const style = getComputedStyle(canvas);
    fadeEdges = ['--cover-top','--cover-end','--cover-left'].map(k=>Math.max(.00001,parseFloat(style.getPropertyValue(k))*.01||0));
    if (lastNative && Math.abs(lastNative-width)/width>.15) {
      scale=1; stepDowns=0; samples=0;elapsed=0;prev=0;cooldown=2;
    }
    lastNative=width;
    canvas.width = Math.round(width * (fallback?1:scale));
    canvas.height = Math.round(canvas.width * 9/16);
    if (gl && !lost) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform1f(pixels, canvas.width/1672);
      gl.uniform3fv(gl.getUniformLocation(program,'feather'),fadeEdges);
    }
  }

  function draw(time) {
    previousTime = time;
    if (lost) return;
    if (fallback) { fallback(time); return; }
    const now = performance.now();
    // Adapt only the translucent moving light. Surface detail, stars, the
    // ship and interface retain full device resolution at all times.
    if (prev && now-prev > 4 && now-prev < 920 && cooldown===0) {
      elapsed += now-prev;
      if (++samples >= (stepDowns ? 14 : 6)) {
        const period=elapsed/samples;
        if (period>105 || period>53 && (canvas.width<=1390 || stepDowns>=2)) {
          createFallback();
          resize();
          fallback(time);
          return;
        }
        if (period>47 && canvas.width>1050) {
          const reduction=Math.min(.83,Math.sqrt(31/period));
          const desired=Math.max(Math.min(lastNative,1024),canvas.width*reduction);
          scale=desired/lastNative;
          stepDowns++;
          resize();
          cooldown=3;
        }
        elapsed=0; samples=0;
      }
    }
    if(cooldown>0) cooldown--;
    prev=now;
    gl.uniform1f(tick, time%16);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  try {
    gl = canvas.getContext('webgl2',{alpha:true, depth:false, stencil:false,
      antialias:false, powerPreference:'default', premultipliedAlpha:true});
    if (gl) setup();
    else createFallback();
  } catch (error) {
    if (error.name !== 'SecurityError') console.warn('Using the Canvas renderer.', error);
    createFallback();
  }
  if (gl) {
    canvas.addEventListener('webglcontextlost',(e)=>{
      e.preventDefault();
      if (!fallback) lost=true;
    });
    canvas.addEventListener('webglcontextrestored',()=>{
      if (fallback) return;
      try { setup(); } catch { createFallback(); }
      lost=false; resize(); draw(previousTime);
    });
  }
  return {resize,draw,get software() { return !!fallback; }};
};
