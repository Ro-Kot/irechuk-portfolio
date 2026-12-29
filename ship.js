// The vessel is a separate 3D mesh in the original panorama's coordinate
// system. Rotation happens in the ring plane, before the camera tilt.
window.createVessel = function createVessel(canvas) {
  'use strict';
  const tau=Math.PI*2;
  const vertices=[];
  let seed=38127;
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  // Coordinates use positive Y down and positive Z towards the camera.
  function quad(a,b,c,d,normal,material){
    for(const v of [a,b,c,a,c,d])vertices.push(...v,...normal,material);
  }
  function polar(r,a,z){return [r*Math.cos(a),r*Math.sin(a),z];}
  function band(ri,ro,z0,z1,a,b,m,n=1) {
    for(let i=0;i<n;i++){
      const l=a+(b-a)*i/n,r=a+(b-a)*(i+1)/n,mid=(l+r)/2;
      const A=polar(ri,l,z0),B=polar(ro,l,z0),C=polar(ro,r,z0),D=polar(ri,r,z0);
      const E=polar(ri,l,z1),F=polar(ro,l,z1),G=polar(ro,r,z1),H=polar(ri,r,z1);
      quad(E,F,G,H,[0,0,1],m);
      quad(A,D,H,E,polar(-1,mid,0),m*.7);
      quad(B,C,G,F,polar(1,mid,0),m);
      if(i===0)quad(A,B,F,E,polar(1,l-tau/4,0),m*.72);
      if(i===n-1)quad(D,C,G,H,polar(1,r+tau/4,0),m*.72);
    }
  }
  // Strings of axial pressure seals around the recessed central aperture.
  band(.343,.79,-.205,.139,0,tau,.21,72);
  for(const z of [-.202,-.116,.038,.144])band(.318,.373,z,z+.018,0,tau,.92,72);
  band(.349,.405,.148,.176,0,tau,.34,72);
  band(.398,.493,.152,.173,0,tau,.19,48);
  for(let i=0;i<12;i++){
    const a=.565+i*tau/12;
    const edge=[1.0,.95,.986,.969][i%4];
    const front=.19+random()*.047;
    const paint=.52+random()*.54;
    const part=(ri,ro,z0,z1,offset,half,mat,n)=>band(ri,ro,z0,z1,a+offset-half,a+offset+half,mat,n);
    // Load-bearing drum, couplers, and twelve separate armoured housings.
    part(.42,.88,-.11,.16,0,.259,.26,3);
    part(.605,.925,-.07,.126,.26,.042,.41);
    part(.49,edge-.022,-.194,front,0,.218,paint,2);
    part(.86,edge,-.153,front-.027,0,.205,paint);
    if(i%4===0){
      part(.885,1.017,-.195,.044,.189,.074,.95);
      part(.96,1.025,-.095,-.024,.189,.072,.44);
    }
    part(.43,.58,.174,front+.022,0,.17,.48,2);
    for(const side of [-1,1]){
      part(.56,edge-.031,-.155,front-.014,.206*side,.019,paint*.42);
      part(.51,.89,front,front+.012,.174*side,.009,.42);
      part(.53,.585,front+.023,front+.028,.098*side,.043,.10);
      // The exterior service lanes catch the bright grazing light.
      part(edge-.004,edge+.014,-.141,front-.065,side*.098,.089,paint*(.46+.47*random()));
      part(edge+.012,edge+.018,-.133,-.118,side*.098,.089,paint);
      part(edge+.012,edge+.018,.073,.085,side*.098,.089,paint);
    }
    for(let j=0;j<4;j++){
      const a0=(j-1.5)*.084;
      part(.618,.905,front,front+.009,a0,.039,paint*(.22+.60*random()));
      part(edge+.013,edge+.022,-.14,.11,a0-.038,.004,.23);
      part(.918,.953,front,front+.007,a0,.032,.18);
    }
    // Recesses and cooling fins break up the reflective outer skin.
    for(let j=0;j<9;j++){
      const side=random()*.334-.167,z=random()*.188-.116;
      part(edge+.017,edge+.028,z,z+.012+random()*.038,side,.007+random()*.017,.17+random()*.83);
    }
    for(let j=0;j<7;j++){
      const r=.63+.032*j;
      part(r,r+.011,front+.009,front+.014,-.093,.059,.14);
    }
    for(let j=0;j<6;j++){
      const off=random()*.28-.14, ri=.60+.27*random();
      part(ri,ri+.024,front+.014,front+.027,off,.014,.85*random()+.21);
    }
    if(i%3!==1){
      for(const sign of [-1,1]){
        part(.765,.797,front+.028,front+.03,sign*.028,.009,-(.32+random()*.49));
      }
    }
    part(.508,.524,front+.03,front+.036,-.104,.018,-(.3+random()*.36));
    if(i%3===0)part(.965,1.034,-.025,.07,.108,.041,.65);
  }
  // The guidance lamp is attached to one module, including its little bezel.
  const lamp=polar(.701,.565,.275);
  for(let i=0;i<40;i++){
    const point=(r,t,z)=>[lamp[0]+r*Math.cos(t),lamp[1]+r*Math.sin(t),lamp[2]+z];
    const a=i*tau/40,b=(i+1)*tau/40;
    quad(point(0,a,0),point(.065,a,0),point(.065,b,0),point(0,b,0),[0,0,1],.13);
    quad(point(.029,a,.003),point(.048,a,.003),point(.048,b,.003),point(.029,b,.003),[0,0,1],-2);
  }

  const mesh=new Float32Array(vertices);
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:true});
  const extent=1.36;
  let draw,resize;
  const plating=new Image();
  const map=canvas.dataset.src;
  if(gl && map && (location.protocol!=='file:' || map.startsWith('data:')))plating.src=map;
  if(gl){
    const program=(vertex,fragment)=>{
      const p=gl.createProgram();
      for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const s=gl.createShader(type);
        gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+src);
        gl.compileShader(s);
        if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
        gl.attachShader(p,s);gl.deleteShader(s);
      }
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      return p;
    };
    const solid=program(`
      layout(location=0) in vec3 position;
      layout(location=1) in vec3 normal;
      layout(location=2) in float metal;
      uniform mat3 rotation;
      out vec3 p,n,local;
      out float paint;
      void main(){
        p=rotation*position;
        n=rotation*normal;
        paint=metal;
        local=position;
        gl_Position=vec4((p.xy*vec2(1.,-1.)/${extent})/(1.-.044*p.z),-p.z,1.);
      }`,`
      in vec3 p,n,local;
      uniform sampler2D skin;
      uniform bool textured;
      in float paint;
      out vec4 pixel;
      void main(){
        if(paint<0.){
          pixel=vec4(paint<-1.?vec3(.43,.88,.40):vec3(.72,.79,.87)*(-paint),1.);
          return;
        }
        vec3 L=normalize(vec3(.64,-.83,-.44));
        float r=length(local.xy);
        float side=dot(p.xy,normalize(L.xy));
        float incidence=max(dot(n,L),0.);
        float exposed=smoothstep(.73,1.02,r)*smoothstep(-.56,.68,side);
        float aperture=1.-smoothstep(.31,.38,r);
        float rim=incidence*exposed;
        float seal=aperture*max(0.,-side*3.)*paint;
        // Interrupted metallic edges around the tunnel.
        float rib=abs(fract(atan(local.y,local.x)*5.73)-.5);
        seal*=.55+.47*smoothstep(.04,.11,rib);
        float grain=fract(52.982*fract(dot(floor(local.xy*93.+local.z*71.),vec2(.06711,.00584))));
        // The narrow edge of each panel catches more light than the
        // recessed casing. Vary this in model space so the shadows travel
        // with the hardware, while the incident light stays fixed.
        float bay=fract((atan(local.y,local.x)-.565)*1.9098593+.5);
        float panelEdge=smoothstep(.22,.37,abs(bay-.5));
        float recess=1.-smoothstep(.06,.13,abs(local.z+.02));
        rim*=(.86+.25*grain)*(1.-.67*recess*(1.-panelEdge));
        float glass=pow(max(0.,dot(normalize(p.xy),normalize(vec2(.62,-.77)))),2.);
        float reflected=pow(max(0.,dot(n,normalize(L+vec3(0.,0.,1.)))),12.);
        float fill=.043+.014*paint+.011*side+.013*max(n.z,0.);
        vec3 albedo=vec3(.86,.89,1.)*fill*(.62+paint*.58);
        albedo+=vec3(.07,.04,.025)*paint*max(0.,side);
        vec3 hot=vec3(1.,.69,.55)*(rim*2.25+reflected*exposed*.58)*paint;
        hot+=vec3(1.,.59,.43)*seal*seal*(.23+.72*grain);
        hot+=vec3(.03,.022,.01)*glass*grain*paint;
        // Project the unrotated hull onto the supplied reference. Transfer
        // small metallic variations only. Directional light stays in world space.
        vec2 face=local.xy-vec2(-.55,.835)*(.145*dot(local.xy,vec2(-.55,.835))-.516*local.z);
        vec2 uv=vec2(.5)+face*.322;
        vec3 plate=texture(skin,uv).rgb;
        float value=dot(plate,vec3(.23,.66,.11));
        float highlight=textureLod(skin,uv,3.).r;
        float seams=clamp(plate.r-highlight,-.038,.16);
        if(textured){
          float panel=clamp(value*.83,.025,.089);
          float pass=(1.-smoothstep(.76,.97,r))*smoothstep(.32,.45,r)*smoothstep(.10,.19,local.z);
          pass*=smoothstep(.017,.056,distance(uv,vec2(.666,.654)));
          albedo=mix(albedo,vec3(.86,.87,1.)*panel+.29*seams,pass*.45);
          albedo+=vec3(.85,.89,1.)*max(0.,seams)*pass*.75;
          hot*=clamp(.94+1.55*seams,.7,1.32);
        }
        pixel=vec4(albedo+hot/(1.+.13*hot),1.);
      }`);
    const bloom=program(`
      out vec2 uv;
      void main(){
        uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
        gl_Position=vec4(uv*2.-1.,0.,1.);
      }`,`
      in vec2 uv;
      out vec4 pixel;
      uniform sampler2D light;
      uniform float lod;
      void main(){
        vec4 c=textureLod(light,uv,0.);
        vec3 defocus=textureLod(light,uv,lod).rgb;
        vec3 halo=textureLod(light,uv,lod+1.6).rgb;
        vec3 glow=max(vec3(0.),defocus-.095)*.68+max(vec3(0.),halo-.055)*.55;
        glow.g+=.28*max(0.,defocus.g-defocus.r);
        float edge=1.-smoothstep(.404,.50,length(uv-.5));
        vec3 dust=vec3(.014,.019,.032)*exp(-17.*dot(uv-vec2(.73,.30),uv-vec2(.73,.30)));
        vec3 soft=textureLod(light,uv,1.25).rgb;
        pixel=vec4(mix(c.rgb,soft,.37)+edge*(glow+dust),c.a);
      }`);
    const skin=gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,skin);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
    gl.useProgram(solid);
    gl.uniform1i(gl.getUniformLocation(solid,'skin'),1);
    gl.activeTexture(gl.TEXTURE0);
    let loaded=false;
    const rotation=gl.getUniformLocation(solid,'rotation');
    const lod=gl.getUniformLocation(bloom,'lod');
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for(let i=0;i<3;i++){
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,i===2?1:3,gl.FLOAT,false,28,i*12);
    }
    gl.bindVertexArray(null);
    const fb=gl.createFramebuffer(),color=gl.createTexture(),depth=gl.createRenderbuffer();
    gl.bindTexture(gl.TEXTURE_2D,color);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    resize=size=>{
      canvas.width=canvas.height=size;
      gl.viewport(0,0,size,size);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    };
    draw=matrix=>{
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.enable(gl.DEPTH_TEST);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.useProgram(solid);
      if(!loaded && plating.naturalWidth){
        gl.activeTexture(gl.TEXTURE1);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,plating);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(gl.getUniformLocation(solid,'textured'),1);
        loaded=true;
      }
      gl.uniformMatrix3fv(rotation,false,matrix);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES,0,mesh.length/7);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.disable(gl.DEPTH_TEST);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.useProgram(bloom);
      gl.uniform1f(lod,Math.log2(canvas.width/48));
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }
  // Project the same triangles with a small software depth buffer if the
  // browser has disabled WebGL. Only the ship's bounding square is shaded.
  if(!gl){
    const ctx=canvas.getContext('2d');
    let zbuffer,frame,W;
    resize=size=>{
      W=canvas.width=canvas.height=Math.min(448,size);
      frame=ctx.createImageData(W,W);
      zbuffer=new Float32Array(W*W);
    };
    const screen=new Float32Array(9);
    draw=m=>{
      const pixels=frame.data;
      pixels.fill(0);zbuffer.fill(-2);
      for(let k=0;k<mesh.length;k+=21){
        for(let i=0;i<3;i++){
          const j=k+7*i,x=mesh[j],y=mesh[j+1],z=mesh[j+2];
          const depth=m[2]*x+m[5]*y+m[8]*z;
          const scale=W*.5/(extent*(1-.044*depth));
          screen[3*i]=W*.5+(m[0]*x+m[3]*y+m[6]*z)*scale;
          screen[3*i+1]=W*.5+(m[1]*x+m[4]*y+m[7]*z)*scale;
          screen[3*i+2]=depth;
        }
        const ax=screen[0],ay=screen[1],az=screen[2],bx=screen[3],by=screen[4],bz=screen[5],
          cx=screen[6],cy=screen[7],cz=screen[8];
        const area=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
        if(Math.abs(area)<.01)continue;
        const x0=Math.floor(Math.min(ax,bx,cx)),x1=Math.ceil(Math.max(ax,bx,cx));
        const y0=Math.floor(Math.min(ay,by,cy)),y1=Math.ceil(Math.max(ay,by,cy));
        const a=mesh[k+3],b=mesh[k+4],c=mesh[k+5],metal=mesh[k+6];
        const nx=m[0]*a+m[3]*b+m[6]*c,ny=m[1]*a+m[4]*b+m[7]*c,nz=m[2]*a+m[5]*b+m[8]*c;
        const facing=Math.max(0,.57*nx-.74*ny-.4*nz);
        const radial=Math.hypot(mesh[k],mesh[k+1]);
        const side=(.61*((ax+bx+cx)/3-W/2)-.79*((ay+by+cy)/3-W/2))*2*extent/W;
        const brightness=10+metal*9+side*6;
        const rim=radial<.35?Math.max(0,-side*3)*metal*235:
          facing*Math.min(1,Math.max(0,side+.35))*Math.max(0,(radial-.73)*4)*metal*551;
        const r=metal<-1?111:metal<0?-metal*165:brightness+rim;
        const g=metal<-1?232:metal<0?-metal*178:brightness+rim*.70;
        const blue=metal<-1?110:metal<0?-metal*200:brightness*1.1+rim*.46;
        for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
          const u=((x+.5-ax)*(cy-ay)-(y+.5-ay)*(cx-ax))/area;
          const v=((y+.5-ay)*(bx-ax)-(x+.5-ax)*(by-ay))/area;
          if(u<0||v<0||u+v>1)continue;
          const z=az+(bz-az)*u+(cz-az)*v, index=y*W+x;
          if(z<=zbuffer[index])continue;
          zbuffer[index]=z;
          const p=index*4;
          pixels[p]=r;pixels[p+1]=g;pixels[p+2]=blue;pixels[p+3]=255;
        }
      }
      ctx.putImageData(frame,0,0);
    };
  }

  const matrix=new Float32Array(9);
  let size=0, lastTime=0;
  plating.addEventListener('load',()=>{if(size)render(lastTime);});
  if(gl){
    canvas.addEventListener('webglcontextlost',event=>event.preventDefault());
    canvas.addEventListener('webglcontextrestored',()=>{
      const next=canvas.cloneNode(false);
      canvas.replaceWith(next);
      document.dispatchEvent(new Event('restorevessel'));
    });
  }
  function layout(){
    const next=Math.max(256,Math.min(640,Math.ceil(canvas.clientWidth*devicePixelRatio*2.15/32)*32));
    if(next!==size){size=next;resize(next);}
  }
  function render(t){
    lastTime=t;
    // The marker travels about 30 degrees in the ten-second reference.
    const spin=-t*Math.PI/60;
    const lean=.543+.019*Math.sin(.48*t);
    const azimuth=2.152+.012*Math.sin(.35*t);
    const x=Math.cos(azimuth),y=Math.sin(azimuth),c=Math.cos(lean),s=Math.sin(lean);
    const a=1+(c-1)*x*x,b=(c-1)*x*y,d=1+(c-1)*y*y;
    const cs=Math.cos(spin),sn=Math.sin(spin);
    matrix.set([a*cs+b*sn,b*cs+d*sn,-s*(x*cs+y*sn),
                b*cs-a*sn,d*cs-b*sn,s*(x*sn-y*cs),
                x*s,y*s,c]);
    canvas.style.transform='translate('+(-50+1.08*Math.sin(t*.38))+'%,'+(-50+.76*Math.sin(t*.44))+ '%)';
    draw(matrix);
  }
  return {layout,render};
};
