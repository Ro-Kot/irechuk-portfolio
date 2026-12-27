// One shared GPU sphere for all three secondary views. A separate particle
// renderer remains active when there is no hardware acceleration.
window.createGlobe = function(canvas) {
  const options={antialias:false,depth:false,stencil:false,alpha:true,premultipliedAlpha:true};
  const gl=canvas.getContext('webgl2',options);
  if (!gl) return null;
  const program=gl.createProgram();
  function attach(type,code) {
    const shader=gl.createShader(type);
    gl.shaderSource(shader,code);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,'#version 300 es\nout vec2 uv;\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=vec2(p.x,1.-p.y); gl_Position=vec4(2.*p-1.,0.,1.);}');
  attach(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source;
uniform sampler2D field;
uniform vec2 center;
uniform float radius;
uniform float clock;
uniform int kind;

const float TAU=6.28318530718;
vec2 coord(vec2 pos){
  vec2 st=(center+pos*radius)/1254.;
  if (kind==2) st.x=.5+.5*(st.x-.5);
  return st;
}

// Latitude and longitude use the observer's true ray/sphere intersection.
// Material cells on two overlapping time intervals fade in and out away
// from the central meridian. This bounds accumulated differential shear.
vec3 emission(float latitude, float longitude, vec2 axis, float phase, float rate) {
  float lambda=longitude-(phase-.5)*rate;
  float x=sin(lambda)*sqrt(max(0.,1.-latitude*latitude));
  vec2 normal=vec2(-axis.y,axis.x);
  return texture(source,coord(x*axis+latitude*normal)).rgb;
}
void main() {
  vec2 p=uv*2.-1.;
  float r2=dot(p,p);
  if(r2>=1.) { color=vec4(0.);return; }
  vec2 axis=kind==0?vec2(.849,.5284):(kind==1?vec2(.9659,-.25882):vec2(.97434,-.22507));
  float latitude=dot(p,vec2(-axis.y,axis.x));
  float longitude=atan(dot(p,axis),sqrt(1.-r2));
  float mask=1.-smoothstep(.737,.992,r2);
  if(kind==2){
    // Occlusion by the foreground rings. The day/night terminator remains
    // fixed with respect to the light source as the clouds move under it.
    mask*=1.-smoothstep(.0,.13,latitude)*(1.-smoothstep(.441,.505,latitude));
    mask*=1.-smoothstep(.02,.84,p.x*.8+p.y*.63);
  }
  if(mask<.005){color=vec4(0.);return;}
  float period=kind==0?4.7:(kind==1?9.8:15.);
  float phase=fract(clock/period), other=fract(phase+.5);
  float rate=kind==0?.97:(kind==1?.39:.318);
  rate*=1.-.24*latitude*latitude;
  if(kind==2) rate+=.062*sin(latitude*36.)+.037*sin(latitude*58.);
  float q=.5-.5*cos(phase*TAU);
  vec3 a=emission(latitude,longitude,axis,phase,rate);
  vec3 b=emission(latitude,longitude,axis,other,rate);
  vec3 base=mix(b,a,q);
  float light=dot(base,vec3(.27,.58,.15));
  vec2 lane=vec2((longitude-clock*rate/period)/TAU,latitude);
  if(kind==2)lane.y*=3.;
  vec3 gas=texture(field,lane*vec2(4.,.66)).rgb-.5;
  float churn=texture(field,lane*vec2(2.,.327)+.003*gas.rg).b-.5;
  vec3 hue=kind==0?vec3(.87,.75,1.):(kind==1?vec3(.41,.84,1.):vec3(1.,.84,.62));
  float charge=kind==0?.39:(kind==1?.31:.073);
  float flux=(.46*gas.x+.35*gas.y+.46*churn)*charge*smoothstep(.04,.31,light);
  base+=flux*hue;
  color=vec4(clamp(base,0.,1.)*mask,mask);
}
`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const uniform=k=>gl.getUniformLocation(program,k);
  const clock=uniform('clock');
  const noise=new Uint8Array(256*256*4);
  let seed=4273943;
  for(let i=0;i<noise.length;i++) {
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    noise[i]=seed>>>24;
  }
  for(const name of ['field','source']) {
    const index=name==='field'?1:0;
    gl.uniform1i(uniform(name),index);
    gl.activeTexture(gl.TEXTURE0+index);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    for(const key of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,index?gl.REPEAT:gl.CLAMP_TO_EDGE);
    if(index)gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
  }
  let loaded;
  canvas.addEventListener('webglcontextlost',()=>{canvas.hidden=true;});
  return {
    set(spec,size){
      if(gl.isContextLost())return;
      canvas.width=canvas.height=Math.round(size);
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform1i(uniform('kind'),spec.kind);
      gl.uniform2f(uniform('center'),spec.cx,spec.cy);
      gl.uniform1f(uniform('radius'),spec.r);
      if(loaded!==spec){
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,spec.image);
        loaded=spec;
      }
      canvas.hidden=false;
    },
    draw(seconds){
      if(gl.isContextLost() || !loaded)return;
      gl.uniform1f(clock,seconds);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
  };
};
