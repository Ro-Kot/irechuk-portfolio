/*
 * An optically thin magnetic dipole viewed at a small, changing inclination.
 * Trace the plasma in magnetic latitude, shell and azimuth coordinates.
 * The initial radiance texture seeds the two emitting layers. There is no
 * still picture of the magnetosphere behind the moving plasma.
 */
window.createMagnetosphere=function(canvas,image,force2D) {
  'use strict';
  const sin=Math.sin, cos=Math.cos, sqrt=Math.sqrt, abs=Math.abs;
  const tau=Math.PI*2;
  const clamp=x=>Math.max(0,Math.min(1,x));
  function ramp(a,b,x) {
    const f=clamp((x-a)/(b-a));
    return f*f*(3-2*f);
  }
  const tilt=.561, ca=cos(tilt), sa=sin(tilt);
  const cx=615, cy=619, radius=110;
  // A common mesh for WebGL and the low-power software rasterizer. Each
  // vertex holds two independently advected rays and the local emissivity.
  const N=128, stride=5, row=N+1;
  const rays=new Float32Array(row*row*stride);
  const vertices=[];
  const indices=new Uint16Array(N*N*6);
  let index=0, mix=0, taperY=false;
  // The retarded angle is shared by the nozzle, gas and field lines.
  function inclination(t,r) {
    return .053*sin(.78*t-.0014*r)+.014*sin(1.37*t-.0031*r);
  }
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++) {
    const px=i/N*1254-cx, py=j/N*1254-cy;
    const eq=ca*px+sa*py, pole=sa*px-ca*py;
    const distance=Math.hypot(eq,pole);
    const layer=Math.hypot(eq,pole/1.49);
    const lat=Math.atan2(pole/1.49,abs(eq)+.0001);
    const axial=clamp(abs(eq)/(layer+.001));
    // Keep neighboring tubes coherent at high latitudes. Using raw shell
    // numbers for phase would give unbounded frequencies near the axis.
    const shell=layer/(.53+.47*axial*axial);
    const active=ramp(106,179,distance);
    const rim=1-ramp(.80,1,distance/radius);
    const edgeX=ramp(0,.084,Math.min(i,N-i)/N);
    const edgeY=ramp(0,.124,Math.min(j,N-j)/N);
    const rate=.079+.014*cos(shell*.010+lat*1.6);
    vertices.push({eq,pole,distance,lat,shell,active,rim,edgeX,edgeY,rate});
    if(i<N && j<N) {
      const m=j*row+i;
      indices.set([m,m+1,m+row,m+1,m+row+1,m+row],index);
      index+=6;
    }
  }

  // Positions on a closed field line satisfy r = L cos²(latitude).
  // Backtrace two streams born half a turnover apart. Their energy tends
  // smoothly to zero as new material arrives, with no backwards rebound.
  function sample(v,out,u,n,polar,lag) {
    let a,b;
    if(v.rim>0) {
      const z=sqrt(Math.max(0,radius*radius-u*u-n*n));
      const spin=.257*lag;
      const longitude=u*cos(spin)-z*sin(spin);
      a=u+(longitude-u)*v.rim;
      b=n;
    } else {
      const side=u<0?-1:1;
      const mag=abs(u);
      const vertical=n/1.49;
      const length=sqrt(mag*mag+vertical*vertical)+.0001;
      const c=mag/length, s=vertical/length;
      const dt=lag*v.active;
      // Along-shell velocity changes with latitude and curvature.
      const dPhi=v.rate*side*dt*c;
      const dc=cos(dPhi), ds=sin(dPhi);
      const cp=c*dc+s*ds, sp=s*dc-c*ds;
      const ratio=dc+(c>.00001?s*ds/c:0);
      const radial=length*ratio*ratio;
      a=side*radial*cp;
      b=1.49*radial*sp;
      if(polar>0) {
        // Open field lines: the gas accelerates away from BOTH poles.
        // Conservation of flux narrows the outflow towards its source.
        const m=abs(n);
        // Exact backward integration of ds/dt = k*s*(1-s). The beam
        // accelerates gently from its footpoint without folding the gas
        // or clamping a band of hot pixels along the edge of the frame.
        const u0=clamp((m-105)/654);
        const source=m+654*(u0/(u0+(1-u0)*Math.exp(.58*dt))-u0);
        const jet=source/(m+.001);
        const across=u*(.47+.53*jet)+1.62*sin(lag*2.1+.018*m)*v.active;
        a+=(across-a)*polar;
        b+=(Math.sign(n)*source-b)*polar;
      }
    }
    rays[out]=(cx+ca*a+sa*b)/1254;
    rays[out+1]=(cy+sa*a-ca*b)/1254;
  }
  function integrate(t) {
    const period=3.9;
    const phase=t/period%1, other=(phase+.5)%1;
    const dt0=(phase-.5)*period, dt1=(other-.5)*period;
    mix=.5-.5*cos(phase*tau);
    // The projected magnetic axis is retarded by the flight time of the
    // outflow. A rotating inclined dipole also changes its apparent depth.
    const view=.028*sin(.46*t+.21);
    let offset=0;
    for(const v of vertices) {
      const r=v.distance, l=v.shell;
      const angle=inclination(t,r);
      const c=cos(angle), s=sin(angle);
      const transverse=v.eq*c-v.pole*s;
      const axial=v.eq*s+v.pole*c;
      const polar=1-ramp(.103,.47,abs(transverse)/(r+.01));
      const closed=v.active*(1-polar);
      const side=transverse<0?-1:1;
      const wave=1.14*t-side*4.8*v.lat-l*.006;
      const phase3d=side*.51*t+v.lat*1.83+l*.0041;
      // A family of flux tubes at differing depths crosses the sky plane.
      const depth=.32*transverse*sin(phase3d);
      const twist=.091*sin(.63*t-.003*l+1.15*v.lat);
      const q=1+closed*(.026*sin(wave)+.008*cos(2.4*wave+.013*l));
      const u=(transverse+closed*depth*twist)*q;
      const n=(axial+closed*depth*view)*(1+closed*.032*cos(phase3d));
      sample(v,offset,u,n,polar,dt0);
      sample(v,offset+2,u,n,polar,dt1);
      const pulse=sin(2.47*t-.018*r)+.46*cos(4.44*t-.029*r);
      const hotspot=clamp(1-((r-115)**2+transverse*transverse)/6800);
      const radiation=1+closed*(.139*sin(wave*1.65-l*.014)+.076*sin(l*.035-2.6*t))+
        (.13*polar*v.active+.026*(1-v.active))*pulse+
        hotspot*hotspot*(.16+.084*cos(2.47*t));
      rays[offset+4]=radiation*v.edgeX*(taperY?v.edgeY:1);
      offset+=stride;
    }
  }

  // Individual flux tubes have a longitude around the magnetic axis, a
  // shell radius and a travel time. Only the near limb can pass in front
  // of the star. The long exposure is a tapered ribbon in screen space.
  function strands(gl) {
    const program=gl.createProgram();
    function attach(type,code) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
layout(location=0) in vec4 shell;
layout(location=1) in vec4 act;
uniform float time;
uniform float scale;
uniform float taper;
out float across;
out float power;
out vec3 tint;
const float PI=3.14159265;
const float TAU=6.28318531;
vec3 position(float f) {
  float L=shell.x;
  float azimuth=shell.y+.17*sin(.43*time+act.w)+.13*cos(3.2*f-.82*time);
  float e,n,z;
  if(L>0.) {
    // Colatitude follows a dipole with its footpoint on the neutron star.
    float lat=(f*2.-1.)*acos(sqrt(100./L));
    float c=cos(lat);
    float r=L*c*c;
    float wave=.021*sin(10.*f-1.6*time+act.w)+.009*sin(25.*f+act.w-2.1*time);
    float u=c*r*(1.+wave);
    e=u*cos(azimuth);
    z=u*sin(azimuth);
    n=1.48*r*sin(lat)+.14*z;
  } else {
    // Material streams out along both open polar caps.
    float height=105.+665.*f;
    float radius=(3.+.056*(height-105.))*act.w;
    float twist=azimuth+f*7.-2.4*time;
    e=radius*cos(twist);
    z=radius*sin(twist);
    n=sign(shell.w)*height+.09*z;
  }
  float d=length(vec2(e,n));
  float a=.561+.053*sin(.78*time-.0014*d)+.014*sin(1.37*time-.0031*d);
  float sa=sin(a),ca=cos(a);
  return vec3(ca*e+sa*n,sa*e-ca*n,z);
}
void main() {
  float f=float(gl_VertexID/2)/56.;
  float phase=fract(shell.z+time*abs(shell.w));
  vec3 p=position(f);
  vec2 tangent=position(f+.002).xy-p.xy;
  vec2 normal=normalize(vec2(-tangent.y,tangent.x)+vec2(.0001));
  float orientation=(gl_VertexID%2==0)?-1.:1.;
  float radius=act.x*scale;
  vec2 q=p.xy+vec2(615.,619.)+normal*orientation*max(1.18,radius)/scale;
  gl_Position=vec4((q/1254.*2.-1.)*vec2(1.,-1.),0.,1.);
  across=orientation;
  float ahead=shell.x>0. && shell.w<0.?1.-f:f;
  float lag=fract(phase-ahead+.5)-.5;
  float head=exp(-lag*lag*act.y);
  float tail=exp(-abs(lag)*19.)*smoothstep(-.018,.032,lag);
  float visibility=mix(smoothstep(109.,133.,length(p.xy)),1.,smoothstep(0.,24.,p.z));
  float ends=smoothstep(.0,.11,f)*(1.-smoothstep(.885,1.,f));
  float edge=smoothstep(0.,100.,min(q.x,1254.-q.x))*mix(1.,smoothstep(0.,156.,min(q.y,1254.-q.y)),taper);
  float strength=shell.x>0.?.028:.081;
  float surge=.77+.23*sin(2.4*time+shell.z*14.-f*15.);
  power=act.z*visibility*ends*edge*surge*min(1.,radius/1.18)*(strength+head+.57*tail);
  tint=shell.x>0.?vec3(.69,.45,1.):vec3(.79,.71,1.);
}`);
    attach(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
in float across;
in float power;
in vec3 tint;
out vec4 color;
void main() {
  float k=1.-abs(across);
  float light=power*k*k;
  color=vec4(tint*light,light);
}`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const clock=gl.getUniformLocation(program,'time');
    const scale=gl.getUniformLocation(program,'scale');
    const fade=gl.getUniformLocation(program,'taper');
    let seed=81424;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const data=[];
    for(let i=0;i<42;i++){
      const side=i%2?1:-1;
      const shell=222+random()*352;
      const azimuth=(side===1?0:Math.PI)+(random()-.5)*1.3;
      const start=random(), twist=random()*tau;
      const speed=(.094+.115*random())*side;
      for(let j=0;j<5;j++) {
        const shift=(random()-.5)*18;
        data.push(shell+shift,azimuth+.055*(random()-.5),start+shift*.006,speed,
          .62+1.6*random(),73+random()*580,.105+.36*random(),twist);
      }
    }
    for(let i=0;i<112;i++) {
      const speed=(i%2?1:-1)*(.188+.202*random());
      data.push(-1,random()*tau,random(),speed,1.08+random()*1.8,130+random()*470,
        .21+.33*random(),.18+1.17*random());
    }
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
    for(let k=0;k<2;k++) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k,4,gl.FLOAT,false,32,k*16);
      gl.vertexAttribDivisor(k,1);
    }
    gl.bindVertexArray(null);
    return t=>{
      gl.useProgram(program);
      gl.uniform1f(clock,t);
      gl.uniform1f(scale,canvas.width/1254);
      gl.uniform1f(fade,taperY?1:0);
      gl.bindVertexArray(vao);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,114,data.length/8);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    };
  }

  function hardware(gl) {
    const program=gl.createProgram();
    function attach(type,code) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `#version 300 es
layout(location=0) in vec4 rays;
layout(location=1) in float energy;
uniform int row;
out vec4 sampleAt;
out float brightness;
void main(){
  vec2 p=vec2(gl_VertexID%row,gl_VertexID/row)/float(row-1);
  gl_Position=vec4(2.*p.x-1.,1.-2.*p.y,0.,1.);
  sampleAt=rays;
  brightness=energy;
}
`);
    attach(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;
in vec4 sampleAt;
in float brightness;
uniform sampler2D emission;
uniform float blend;
out vec4 color;
void main(){
  vec3 a=texture(emission,sampleAt.xy).rgb;
  vec3 b=texture(emission,sampleAt.zw).rgb;
  vec3 energy=mix(b*b,a*a,blend);
  vec3 radiance=sqrt(energy)*brightness;
  color=vec4(radiance,max(radiance.b,max(radiance.r,radiance.g)));
}
`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const blend=gl.getUniformLocation(program,'blend');
    gl.uniform1i(gl.getUniformLocation(program,'row'),row);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    const rayBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,rayBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,rays.byteLength,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,20,0);
    gl.vertexAttribPointer(1,1,gl.FLOAT,false,20,16);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    for(const key of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    const ribbons=strands(gl);
    return {
      resize(n){
        const side=Math.round(Math.min(2816,n));
        if(canvas.width!==side || canvas.height!==side)canvas.width=canvas.height=side;
        gl.viewport(0,0,canvas.width,canvas.height);
      },
      draw(t) {
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER,rayBuffer);
        gl.uniform1f(blend,mix);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,rays);
        gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0);
        ribbons(t);
      }
    };
  }
  // Scan-convert the same field on browsers without WebGL. Interpolate
  // rays across each cell and sample the optically thin layers in one pass.
  function software() {
    const ctx=canvas.getContext('2d',{alpha:false});
    // Opaque fallback pixels need screen compositing over the starfield.
    canvas.style.mixBlendMode='screen';
    const buffer=document.createElement('canvas');
    const side=buffer.width=buffer.height=1536;
    const c=buffer.getContext('2d',{alpha:false,willReadFrequently:true});
    c.drawImage(image,0,0,side,side);
    const tex=new Uint32Array(c.getImageData(0,0,side,side).data.buffer);
    let frame,pixels,size,step;
    const L=new Float32Array(stride),D=new Float32Array(stride);
    return {
      resize(n) {
        step=Math.min(8,Math.max(3,Math.ceil(n/N)));
        size=canvas.width=canvas.height=N*step;
        frame=ctx.createImageData(size,size);
        pixels=new Uint32Array(frame.data.buffer);
      },
      draw() {
        let o=0;
        for(let j=0;j<size;j++) {
          const y=(j+.5)/step, v=y%1;
          let a=(y|0)*row*stride;
          for(let col=0;col<N;col++,a+=stride) {
            for(let k=0;k<stride;k++) {
              const i=a+k,b=i+row*stride;
              const left=rays[i]+(rays[b]-rays[i])*v;
              const right=rays[i+stride]+(rays[b+stride]-rays[i+stride])*v;
              const factor=k===4?256:side;
              D[k]=(right-left)*factor/step;
              L[k]=left*factor+D[k]*.5;
            }
            for(let z=0;z<step;z++) {
              const ax=Math.min(side-1,Math.max(0,L[0]+z*D[0]))|0;
              const ay=Math.min(side-1,Math.max(0,L[1]+z*D[1]))|0;
              const bx=Math.min(side-1,Math.max(0,L[2]+z*D[2]))|0;
              const by=Math.min(side-1,Math.max(0,L[3]+z*D[3]))|0;
              const src=tex[ay*side+ax], dst=tex[by*side+bx];
              const light=L[4]+D[4]*z;
              const m=light*mix|0,n=(light-m)|0;
              const r=Math.min(255,((src&255)*m+(dst&255)*n)>>8);
              const g=Math.min(255,(((src>>8)&255)*m+((dst>>8)&255)*n)>>8);
              const b=Math.min(255,(((src>>16)&255)*m+((dst>>16)&255)*n)>>8);
              pixels[o++]=0xff000000|(b<<16)|(g<<8)|r;
            }
          }
        }
        ctx.putImageData(frame,0,0);
      }
    };
  }
  let renderer;
  const gl=!force2D && canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,stencil:false});
  if(gl) {
    renderer=hardware(gl);
  } else renderer=software();
  return {
    integrated:!!gl,
    angle(t,r) {return tilt+inclination(t,r);},
    resize(size,fade) {
      taperY=fade;
      renderer.resize(size);
    },
    draw(t) {
      integrate(t);
      renderer.draw(t);
    }
  };
};
