/* The hot gas moves along the lensed orbital arcs in the cinematic plate.
 * The camera geometry and photon shadow remain fixed. The original, sharp
 * photograph stays beneath the moving pass at the display's resolution. */
window.createAccretionDisk = function createAccretionDisk(canvas, sky) {
  'use strict';
  const photo = document.querySelector('.horizon');
  const imageWidth = 1672, imageHeight = 941;
  const crop = new Float32Array([0,0,1,1]);
  const feather = new Float32Array([.00001,.00001,.00001]);
  let gl, program, tick, pixelScale, cropLocation, featherLocation;
  let fallback, lost = false, previousTime = 0;
  let viewWidth=0, viewHeight=0, nativeArea=0, density=1;
  let pendingResize=false, budget=1350000, previousFrame=0, sampleSum=0, sampleCount=0, settle=3;
  let seed=0x5cab723d;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const vertex=`#version 300 es
    precision highp float;
    out vec2 uv;
    uniform vec4 crop;
    void main(){
      vec2 p=vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      uv=crop.xy+vec2(p.x,1.-p.y)*crop.zw;
      gl_Position=vec4(p*2.-1.,0.,1.);
    }`;
  const fragment=`#version 300 es
    precision highp float;
    in vec2 uv;
    out vec4 result;
    uniform sampler2D plate;
    uniform sampler2D noiseMap;
    uniform float t, pixelScale;
    uniform vec3 feather;
    const vec2 size=vec2(1672.,941.);
    const float PI=3.14159265359;
    // The top and bottom lensed images have slightly different apparent
    // centres. These were fitted to the sharp innermost photon arcs.
    vec3 rotateSample(vec2 p,vec2 origin,float a){
      vec2 q=p-origin;
      float c=cos(a), s=sin(a);
      vec2 ray=origin+vec2(c*q.x-s*q.y,s*q.x+c*q.y);
      // Reflected coordinates maintain a continuous direction of flow even
      // where the wide plate runs off screen.
      return texture(plate,ray/size).rgb;
    }
    float luminance(vec3 c){return dot(c,vec3(.50,.42,.08));}
    float ribbon(vec2 p,float time,float shift){
      // Correlated radial structure stretches along the orbit, with the
      // radius-dependent differential rotation of accreting gas.
      vec2 coordinate=p+vec2(time+shift,0.);
      float broad=texture(noiseMap,coordinate*vec2(.51,.46)).r;
      if(pixelScale<.48)return (broad-.5)*.35;
      float strand=texture(noiseMap,coordinate*vec2(1.37,1.81)).g;
      float fine=.5;
      if(pixelScale>.64)fine=mix(.5,texture(noiseMap,coordinate*vec2(2.31,4.27)).b,smoothstep(.64,1.75,pixelScale));
      return (broad-.5)*.35+(strand-.5)*.28+(fine-.5)*.15;
    }
    void main(){
      vec2 p=uv*size;
      vec3 original=texture(plate,uv).rgb;
      float lumin=luminance(original);
      float emission=smoothstep(.002,.063,lumin)*smoothstep(.0,.052,original.r-original.b);
      if(emission<.003 || p.x<385.){result=vec4(0.);return;}
      float top=1.-smoothstep(471.,545.,p.y);
      vec2 origin=vec2(1771.,mix(436.,497.,top));
      vec2 radial=p-origin;
      float radius=length(radial);
      float plane=abs(p.y-506.);
      float planeWeight=1.-smoothstep(16.,65.,plane);
      float shadow=smoothstep(365.,374.,radius);
      float arc=(1.-planeWeight)*shadow;
      if(max(arc,planeWeight)<.001){result=vec4(0.);return;}
      // Two advection parcels return to their source at different times.
      // The cosine weights are zero at each parcel's wrapping point.
      const float period=10.4;
      float phase=fract(t/period), other=fract(phase+.5);
      float weight=.5-.5*cos(phase*2.*PI);
      float knots=0.;
      vec3 movedArc=original,nearStream=original;
      float arcGas=0.,planeGas=0.;
      if(arc>.001){
        float angle=atan(radial.y,radial.x);
        float omega=pow(430./max(radius,370.),1.52);
        float amplitude=.212*omega;
        float bend=mix(.84,1.,top);
        if(pixelScale>=.48)knots=sin(angle*22.+radius*.033-t*1.17*omega)*.5+
              sin(angle*49.-radius*.051-t*.94*omega)*.23;
        vec3 a=rotateSample(p,origin,(phase-.5)*amplitude*bend);
        vec3 b=rotateSample(p,origin,(other-.5)*amplitude*bend);
        movedArc=mix(b,a,weight);
        vec2 orbit=vec2(angle/(2.*PI),radius/1330.);
        arcGas=ribbon(orbit,t*.009*omega,0.);
      }
      if(planeWeight>.001){
        // The near stream travels along the projected equatorial plane.
        float speed=35.+22.*smoothstep(690.,1350.,p.x);
        vec3 nearA=texture(plate,vec2(clamp((p.x+(phase-.5)*speed)/1672.,0.,1.),uv.y)).rgb;
        vec3 nearB=texture(plate,vec2(clamp((p.x+(other-.5)*speed)/1672.,0.,1.),uv.y)).rgb;
        nearStream=mix(nearB,nearA,weight);
        vec2 equator=vec2(p.x/1500.,(p.y-506.)/1130.);
        planeGas=ribbon(equator,t*.010,.6);
      }
      vec3 moving=mix(movedArc,nearStream,planeWeight);
      float turbulence=mix(arcGas,planeGas,planeWeight);
      float heat=turbulence*.54+knots*.10*(1.-planeWeight);
      float mask=emission*max(planeWeight,arc)*smoothstep(398.,560.,p.x);
      // Preserve the photographed envelope near the photon orbit and in the
      // bright narrow equator. Flow changes texture, never the shadow shape.
      moving=mix(original,moving,.96*max(planeWeight,arc));
      moving*=1.+heat;
      float opacity=mix(.62,.95,smoothstep(.64,1.8,pixelScale))*mask;
      float edge=smoothstep(0.,feather.x,uv.y)*clamp((1.-uv.y)/feather.y,0.,1.)*clamp(uv.x/feather.z,0.,1.);
      result=vec4(clamp(moving,0.,1.)*opacity,opacity)*edge;
    }`;

  function compile(type, source) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  function setup() {
    program=gl.createProgram();
    compile(gl.VERTEX_SHADER,vertex);
    compile(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    tick=gl.getUniformLocation(program,'t');
    pixelScale=gl.getUniformLocation(program,'pixelScale');
    cropLocation=gl.getUniformLocation(program,'crop');
    featherLocation=gl.getUniformLocation(program,'feather');
    gl.uniform1i(gl.getUniformLocation(program,'plate'),0);
    gl.uniform1i(gl.getUniformLocation(program,'noiseMap'),1);
    const noise=new Uint8Array(64*512*4);
    for(let i=0;i<noise.length;i++)noise[i]=Math.floor(random()*256);
    for(let i=0;i<2;i++){
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      const wrap=i?gl.REPEAT:gl.MIRRORED_REPEAT;
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if(i)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,64,512,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
      else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sky);
    }
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
  }

  // The Canvas renderer also transports the actual photographic emission.
  // Three masks isolate the upper arc, lower arc, and the equatorial plane.
  // Each image is sampled in the local orbital coordinates and crossfaded
  // as its two advection parcels wrap, just as in the fragment renderer.
  function createFallback(){
    if(fallback)return;
    if(gl){
      const old=canvas;
      canvas=document.createElement('canvas');canvas.className=old.className;
      old.replaceWith(canvas);old.width=old.height=1;gl=null;
    }
    const ctx=canvas.getContext('2d',{alpha:true,desynchronized:true});
    if(!ctx){fallback=()=>{};return;}
    const source=document.createElement('canvas');
    source.width=836;source.height=471;
    const read=source.getContext('2d',{willReadFrequently:true});
    read.drawImage(sky,0,0,source.width,source.height);
    const image=read.getImageData(0,0,source.width,source.height);
    const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
    const layers=[];
    for(let i=0;i<3;i++){
      const layer=document.createElement('canvas');
      layer.width=source.width;layer.height=source.height;
      const g=layer.getContext('2d'), pixels=new ImageData(new Uint8ClampedArray(image.data),image.width,image.height);
      for(let y=0;y<source.height;y++)for(let x=0;x<source.width;x++){
        const k=(y*source.width+x)*4;
        const r=pixels.data[k]/255,gc=pixels.data[k+1]/255,b=pixels.data[k+2]/255;
        const px=x*imageWidth/source.width,py=y*imageHeight/source.height;
        const warmth=smooth(0,.052,r-b),light=smooth(.002,.063,.5*r+.42*gc+.08*b);
        const plane=1-smooth(16,65,Math.abs(py-506)),top=1-smooth(471,545,py);
        const center=i===0?497:436;
        const radius=Math.hypot(px-1771,py-center);
        const orbitMask=smooth(365,374,radius)*(1-plane);
        const sector=i===0?orbitMask*top:i===1?orbitMask*(1-top):plane;
        pixels.data[k+3]=255*.78*sector*warmth*light*smooth(398,560,px);
      }
      g.putImageData(pixels,0,0);layers.push(layer);
    }
    fallback=(time)=>{
      const w=canvas.width/crop[2],h=canvas.height/crop[3];
      ctx.setTransform(w/imageWidth,0,0,h/imageHeight,-crop[0]*w,-crop[1]*h);
      ctx.clearRect(0,0,imageWidth,imageHeight);
      const phase=(time/10.4)%1,other=(phase+.5)%1,weight=.5-.5*Math.cos(phase*Math.PI*2);
      ctx.globalCompositeOperation='lighter';
      ctx.imageSmoothingEnabled=true;
      for(let i=0;i<3;i++)for(const [f,a] of [[phase,weight],[other,1-weight]]){
        ctx.save();ctx.globalAlpha=a;
        if(i===2)ctx.translate(-(f-.5)*53,0);
        else{
          const cy=i===0?497:436;
          ctx.translate(1771,cy);ctx.rotate(-(f-.5)*.178);ctx.translate(-1771,-cy);
        }
        ctx.drawImage(layers[i],0,0,imageWidth,imageHeight);ctx.restore();
      }
      ctx.globalAlpha=1;
      ctx.globalCompositeOperation='destination-in';
      const edges=[[0,0,0,imageHeight*feather[0]],[0,imageHeight,0,imageHeight*(1-feather[1])],[0,0,imageWidth*feather[2],0]];
      for(let i=0;i<3;i++)if(feather[i]>.0001){
        const gradient=ctx.createLinearGradient(...edges[i]);gradient.addColorStop(0,'#0000');
        if(i===0){gradient.addColorStop(.25,'#0002');gradient.addColorStop(.75,'#000e');}
        gradient.addColorStop(1,'#000');
        ctx.fillStyle=gradient;ctx.fillRect(0,0,imageWidth,imageHeight);
      }
      ctx.globalCompositeOperation='source-over';
    };
  }
  function allocate(){
    const target=fallback?Math.min(1100000,budget):budget;
    const d=density*Math.sqrt(Math.min(1,target/nativeArea));
    const width=Math.max(1,Math.round(viewWidth*d)),height=Math.max(1,Math.round(viewHeight*d));
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    if(gl&&!lost){
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform1f(pixelScale,canvas.width/(crop[2]*imageWidth));
      gl.uniform4fv(cropLocation,crop);
      gl.uniform3fv(featherLocation,feather);
    }
  }
  function resize(){
    const world=canvas.parentElement, plate=photo.parentElement;
    const width=plate.offsetWidth,height=plate.offsetHeight;
    const x=plate.offsetLeft-width,y=plate.offsetTop-height/2;
    if(!width||!height||!world.clientWidth||!world.clientHeight)return;
    // Use local camera coordinates and render only the visible emitting slice.
    const left=Math.max(0,x+width*.24),top=Math.max(0,y);
    viewWidth=Math.min(x+width,world.clientWidth)-left;
    viewHeight=Math.min(y+height,world.clientHeight)-top;
    if(viewWidth<=0||viewHeight<=0)return;
    crop[0]=(left-x)/width;crop[1]=(top-y)/height;
    crop[2]=viewWidth/width;crop[3]=viewHeight/height;
    const style=getComputedStyle(photo);
    ['--cover-top','--cover-end','--cover-left'].forEach((key,i)=>{
      feather[i]=Math.max(.00001,parseFloat(style.getPropertyValue(key))*.01||0);
    });
    density=Math.min(devicePixelRatio||1,5120/viewWidth,5120/viewHeight);
    nativeArea=viewWidth*viewHeight*density*density;
    Object.assign(canvas.style,{left:left+'px',top:top+'px',width:viewWidth+'px',height:viewHeight+'px',transform:'none'});
    previousFrame=sampleSum=sampleCount=0;settle=3;
    allocate();
  }
  function calibrate(now){
    if(lost||!nativeArea)return;
    const elapsed=now-previousFrame;previousFrame=now;
    if(elapsed<5||elapsed>1400)return;
    if(settle){settle--;return;}
    sampleSum+=elapsed;
    sampleCount++;
    if(sampleCount<12 && sampleSum<520)return;
    const frame=sampleSum/sampleCount;
    sampleSum=sampleCount=0;
    const current=Math.min(nativeArea,budget);
    let next=current;
    if(frame>39&&current>365000)next=Math.max(360000,Math.floor(current*29/frame));
    else if(frame<19.5&&current<nativeArea)next=Math.min(nativeArea,Math.floor(current*1.25));
    if(Math.abs(next-current)>current*.045){budget=next;settle=4;pendingResize=true;}
  }
  function draw(time){
    previousTime=time;
    if(pendingResize && !lost){pendingResize=false;allocate();}
    if(lost||!nativeArea)return;
    if(fallback){
      fallback(time);
      return;
    }
    gl.uniform1f(tick,time%4096);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  try{
    gl=canvas.getContext('webgl2',{alpha:true,depth:false,stencil:false,antialias:false,powerPreference:'default',premultipliedAlpha:true});
    if(gl)setup();else createFallback();
  }catch(error){
    console.warn('Using the Canvas disk renderer.',error);
    createFallback();
  }
  if(gl){
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});
    canvas.addEventListener('webglcontextrestored',()=>{
      try{setup();}catch{createFallback();}
      lost=false;resize();draw(previousTime);
    });
  }
  return {resize,draw,calibrate,get software(){return !!fallback;},get element(){return canvas;}};
};
