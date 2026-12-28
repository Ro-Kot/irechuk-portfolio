// The star emits its own light. The planet keeps a native-resolution plate
// underneath the moving atmosphere so fine divisions in the rings survive
// resolution changes. Both views share one context and a tiled noise field.
window.createGlobe=function(canvas) {
  'use strict';
  const gl=canvas.getContext('webgl2',{antialias:false,depth:false,stencil:false,
    alpha:true,premultipliedAlpha:true});
  if(!gl)return null;
  const vertex=`#version 300 es
uniform vec4 crop;
out vec2 uv;
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=crop.xy+vec2(p.x,1.-p.y)*crop.zw;
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;
  const header=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D source;
uniform sampler2D field;
uniform vec2 center;
uniform float radius;
uniform float clock;
const float TAU=6.28318530718;
`;
  const star=`// Orthographic ray/sphere intersection. The material lives in a rotating
// 3-D frame. A triplanar projection switches charts at grazing angles so
// the far hemisphere stays detailed throughout a complete revolution.
vec3 convection(vec2 p,float depth) {
  const vec2 east=vec2(.9659258,-.258819);
  const vec2 north=vec2(.258819,.9659258);
  float lat=dot(north,p);
  float spin=.066*clock-.21*lat*lat*sin(clock*.077);
  float x=dot(p,east),c=cos(spin),s=sin(spin);
  vec3 n=vec3(x*c-depth*s,lat,x*s+depth*c);
  vec3 v=n*n;
  vec3 k=v*v*v;
  k/=dot(k,vec3(1.));
  // Small-scale changes ride with the convection cells.
  vec2 lane=vec2(n.x+.34*n.z,n.y-.16*n.z);
  vec2 cell=texture(field,.198*lane+clock*vec2(-.0014,.0016)).rg-.5;
  vec2 eddy=texture(field,.472*lane+clock*vec2(.0036,.0012)).ba-.5;
  vec2 shift=(cell+.38*eddy)*.0057;
  vec2 a=east*n.x+north*n.y;
  vec2 b=vec2(n.z*.74+n.y*.62,n.y*.74-n.z*.62);
  vec2 d=vec2(n.x*.293-n.z*.906,n.z*.293+n.x*.906);
  vec3 front=texture(source,(center+radius*(a+shift))/1254.).rgb;
  vec3 side=texture(source,(center+radius*(b-shift))/1254.).rgb;
  vec3 cap=texture(source,(center+radius*(d+shift))/1254.).rgb;
  vec3 sun=sqrt(k.z*front*front+k.x*side*side+k.y*cap*cap);
  float wave=.5+.5*cos(dot(p,vec2(4.,-5.))-clock*1.35+cell.x*.56);
  sun*=.975+.05*wave;
  sun+=vec3(.039,.066,.094)*(cell.x+.5*eddy.y);
  float limb=smoothstep(.825,1.,dot(p,p));
  return mix(sun,texture(source,uv).rgb,limb*limb);
}

// Trace a gas parcel along a prominence above the limb. Transport decays
// at the upper boundary so the plasma always returns to its footpoint.
vec2 corona(vec2 p,vec2 outward,float h,float lag,float flow,float arc) {
  vec2 tangent=vec2(-outward.y,outward.x);
  float reach=h*(1.-smoothstep(.0,.52,h));
  float height=h+lag*(-.078-.154*flow)*reach;
  float shear=(.168*arc+.062)*lag*reach;
  return p+outward*(height-h)+tangent*shear;
}
void main() {
  vec2 p=(uv*1254.-center)/radius;
  float r2=dot(p,p);
  if(r2>2.86){color=vec4(0.);return;}
  vec3 sun;
  if(r2<1.) {
    sun=convection(p,sqrt(max(0.,1.-r2)));
  } else {
    float phase=fract(clock/6.4);
    float w=.5-.5*cos(phase*TAU);
    float age=(phase-.5)*6.4;
    float other=(fract(phase+.5)-.5)*6.4;
    float r=sqrt(r2),h=r-1.;
    vec2 radial=p/r;
    float angle=atan(radial.y,radial.x);
    float east=dot(radial,vec2(.786,-.618));
    float west=dot(radial,vec2(-.762,.647));
    float arch=smoothstep(.955,.999,max(east,west));
    float foot=radial.y*.786+radial.x*.618;
    float flow=clamp(foot*10.,-1.,1.)*arch;
    float wave=sin(9.*angle-.019*clock)+.37*cos(angle*17.+clock*1.31);
    vec2 u=corona(p,radial,h,age,flow,arch);
    vec2 v=corona(p,radial,h,other,flow,arch);
    float sway=smoothstep(0.,.14,h)*.014*wave*sin(.93*clock+angle*4.-3.*h);
    vec2 curl=vec2(-radial.y,radial.x)*sway;
    float breathing=sin(angle*13.-1.4*clock-17.*h);
    float light=1.+(.16*breathing+.095*sin(7.*angle+1.6*clock-9.*h))*smoothstep(0.,.09,h);
    float flare=arch*.18*pow(.5+.5*cos(2.07*clock-22.*h-6.*foot),3.);
    vec2 edge=min(uv,1.-uv);
    float opacity=smoothstep(0.,.071,min(edge.x,edge.y))*(1.-smoothstep(2.16,2.86,r2));
    vec3 a=texture(source,(center+(u+curl)*radius)/1254.).rgb;
    vec3 b=texture(source,(center+(v+curl)*radius)/1254.).rgb;
    sun=(sqrt(mix(b*b,a*a,w))+.18*abs(b-a)*w*(1.-w))*(light+flare)*opacity;
  }
  vec2 spot=p-vec2(.789,-.607);
  vec2 foot=p-vec2(-.77,.65);
  float burst=pow(max(0.,cos(clock*1.84+.55)),8.);
  float flicker=pow(max(0.,sin(clock*1.53-.4)),6.);
  float halo=exp(-dot(spot,spot)*49.)*(.06+.39*burst)+exp(-dot(foot,foot)*58.)*(.04+.28*flicker);
  sun+=vec3(.39,.75,1.)*halo;
  color=vec4(sun,r2<1.?1.:max(sun.b,max(sun.r,sun.g)));
}
`;
  const planet=`// Work in the tilted equatorial plane. The ring divisions are stationary.
// Azimuth is advected at an orbital velocity proportional to R^(-3/2).
vec4 ringLight(vec2 disk,float R,float front) {
  if(R<489. || R>1210.)return vec4(0.);
  float speed=.123*pow(830./R,1.5);
  float angle=atan(disk.y,disk.x);
  float longitude=(angle-clock*speed)/TAU;
  // Integer turns on a periodic field prevent a seam at the meridian.
  vec2 lanes=vec2(longitude,R*.00284);
  vec2 dust=texture(field,lanes*vec2(1.,.51)).rg-.5;
  vec2 ice=texture(field,lanes*vec2(5.,1.24)).ba-.5;
  float ebb=.55*dust.x+.24*dust.y+.32*ice.y;
  float flash=pow(max(0.,1.2*ice.x+.91*dust.y),7.);
  float crest=sin(angle*5.-clock*speed*5.+R*.021);
  float light=dot(texture(source,uv).rgb,vec3(.36,.52,.12));
  float strength=smoothstep(.022,.31,light)*(1.-smoothstep(1191.,1210.,R));
  float gain=strength*(.35*ebb+.053*crest+.77*flash)*mix(.62,1.,front);
  if(gain<0.)return vec4(0.,0.,0.,-gain);
  return vec4(vec3(1.,.88,.67)*gain,gain);
}

vec3 material(vec2 sampleAt,vec3 incident) {
  vec3 clouds=textureLod(source,sampleAt,0.).rgb;
  // Separate illumination from the transported storms using a broad
  // mip level. The terminator stays fixed as the whole globe rotates.
  vec3 lighting=textureLod(source,sampleAt,5.).rgb;
  return max(vec3(0.),(clouds+.095)*(incident+.095)/(lighting+.095)-.095);
}
vec3 storm(vec2 p,float depth,vec2 east,float spin) {
  float start=dot(p,east),c=cos(spin),s=sin(spin);
  float x=start*c-depth*s,z=start*s+depth*c;
  vec2 ref=center+vec2(627.,0.)+radius*(p-start*east);
  vec2 face=(ref+east*radius*x)/vec2(2508.,1254.);
  vec2 flank=(ref+east*radius*(.86*z-.071))/vec2(2508.,1254.);
  float side=smoothstep(.235,.875,x*x/(x*x+z*z+.0001));
  vec3 daylight=textureLod(source,uv,5.).rgb;
  return mix(material(face,daylight),material(flank,daylight),side);
}

void main() {
  vec2 p=uv*vec2(2508.,1254.)-center-vec2(627.,0.);
  vec2 q=p-vec2(6.,-1.);
  vec2 disk=vec2(q.x,(q.y+.231*q.x)/.178);
  float R=length(disk);
  vec2 globe=p/radius;
  float d2=dot(globe,globe);
  float front=step(0.,disk.y);
  if(d2>=1.){
    color=ringLight(disk,R,front);
    return;
  }
  // Light from the far side is eclipsed by the body. The near side
  // passes in front, with an exclusion band around the thin shadow.
  float inside=front*smoothstep(423.,520.,R)*(1.-smoothstep(1155.,1235.,R));
  if(inside>.996){color=ringLight(disk,R,1.);return;}
  const vec2 east=vec2(.97434,-.22507);
  float lat=dot(globe,vec2(-east.y,east.x));
  float day=1.-smoothstep(.15,.83,globe.x*.83+globe.y*.57);
  float depth=sqrt(max(0.,1.-d2));
  float mask=day*smoothstep(.036,.389,depth)*(1.-inside)*(1.-smoothstep(.72,.93,abs(lat)));
  if(mask<.002){color=vec4(0.);return;}

  // Jets carry the clouds at different angular velocities. All material
  // stays on the sphere and the terminator stays locked to incident light.
  float spin=.036*clock-.13*lat*lat*sin(clock*.081)
             +.024*sin(lat*31.)*sin(.22*clock)+.011*sin(lat*59.)*sin(.41*clock);
  vec3 clouds=storm(globe,depth,east,spin);
  float d=dot(globe,east);
  vec2 lane=vec2((atan(d,max(depth,.0001))-spin)/TAU,lat);
  vec2 turbulence=texture(field,lane*vec2(5.,.66)).rg-.5;
  vec2 fine=texture(field,lane*vec2(11.,1.73)+.0017*turbulence).ba-.5;
  clouds+=vec3(1.,.84,.62)*(.073*turbulence.x+.041*fine.y)*min(1.,clouds.r*3.);
  vec4 dust=inside>.01?ringLight(disk,R,1.):vec4(0.);
  float coverage=smoothstep(.0,.84,mask);
  color=mix(dust,vec4(clouds,1.),coverage);
}
`;

  function texture(slot,wrap) {
    gl.activeTexture(gl.TEXTURE0+slot);
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,wrap);
    for(const key of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
    return tex;
  }
  const noise=new Uint8Array(256*256*4);
  let seed=4273943;
  for(let i=0;i<noise.length;i++){
    seed=Math.imul(seed,1664525)+1013904223>>>0;
    noise[i]=seed>>>24;
  }
  texture(1,gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
  const materials=new Map();
  let active,geometry,particles;
  // Batched subpixel sparks follow real trajectories. Each ice grain has
  // a Kepler period. Each blue filament rises and falls between two feet.
  function makeParticles(){
    const program=gl.createProgram();
    function attach(type,src){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
layout(location=0) in vec4 randoms;
uniform vec4 crop;
uniform vec2 center;
uniform float time;
uniform float density;
uniform int kind;
out vec3 hue;
out float brightness;
const float TAU=6.28318530718;
void main(){
  vec4 a=randoms;
  vec2 p;
  float opacity;
  if(kind==2) {
    float r=605.+a.x*595.;
    float theta=a.y*TAU+time*.123*pow(830./r,1.5);
    float x=cos(theta)*r;
    float z=sin(theta)*r;
    p=vec2(x,.178*z-.231*x)+vec2(6.,-1.);
    float shadow=1.-.78*smoothstep(210.,680.,x-.7*z);
    float visible=z<0.?smoothstep(464.,472.,length(p)):1.;
    if(r>962. && r<995. || r>1135. && r<1162.)visible=0.;
    float specular=pow(max(0.,cos(theta*3.+a.w*TAU+time*(.8+1.6*a.z))),14.);
    opacity=shadow*visible*(.06+.29*a.z*a.z+.55*specular);
    hue=vec3(1.,.876,.69);
    p=(p+center+vec2(627.,0.))/vec2(2508.,1254.);
  } else {
    float base=a.x<.42?-.666:(a.x<.81?2.45:(a.x<.925?-1.41:.72));
    float reach=a.x<.42?154.:(a.x<.81?102.:38.);
    float phase=fract(a.y+time*(.134+.169*a.w))*3.14159265;
    float height=reach*(.27+.73*a.z)*sin(phase);
    float angle=base+.062*(a.z-.5)-(.062+.05*a.w)*cos(phase)+.036*sin(.83*time+.021*height);
    p=(center+(467.+height)*vec2(cos(angle),sin(angle)))/1254.;
    opacity=(.078+.42*a.z*a.z)*sin(phase)*(.83+.17*sin(a.y*TAU+time*3.1));
    hue=vec3(.39,.8,1.);
  }
  gl_Position=vec4(((p-crop.xy)/crop.zw*2.-1.)*vec2(1.,-1.),0.,1.);
  gl_PointSize=clamp((1.28+3.9*a.w*a.w)*density,1.6,10.);
  brightness=opacity*min(1.,density+.32);
}`);
    attach(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;
in vec3 hue;
in float brightness;
out vec4 color;
void main(){
  vec2 off=gl_PointCoord*2.-1.;
  float strength=brightness*exp(-dot(off,off)*4.7);
  color=vec4(hue*strength,strength);
}`);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
    const uniform=k=>gl.getUniformLocation(program,k);
    const time=uniform('time'),rect=uniform('crop'),center=uniform('center'),rate=uniform('density'),kind=uniform('kind');
    const samples=new Float32Array(3200*4);
    for(let i=0;i<samples.length;i++){
      seed=Math.imul(seed,1664525)+1013904223>>>0;
      samples[i]=seed/4294967296;
    }
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,samples,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);
    gl.bindVertexArray(null);
    return (t,spec,crop,size)=>{
      gl.useProgram(program);
      gl.uniform1i(kind,spec.kind);
      gl.uniform2f(center,spec.cx,spec.cy);
      gl.uniform1f(time,t);
      gl.uniform1f(rate,size/1254);
      gl.uniform4fv(rect,crop);
      gl.bindVertexArray(vao);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE,gl.ONE);
      gl.drawArrays(gl.POINTS,0,spec.kind===2?3200:1210);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    };
  }

  function bind(material) {
    gl.useProgram(material.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,material.tex);
  }
  function prepare(spec) {
    if(materials.has(spec))return materials.get(spec);
    if(gl.isContextLost())throw Error('Missing graphics context');
    if(particles===undefined)particles=makeParticles();
    const program=gl.createProgram();
    function attach(type,code) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,header+(spec.kind===1?star:planet));
    gl.linkProgram(program);
    const tex=texture(0,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,spec.texture);
    if(spec.kind===2) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_NEAREST);
    }
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) {
      if(active)bind(active);
      throw Error(gl.getProgramInfoLog(program));
    }
    gl.useProgram(program);
    const uniform=k=>gl.getUniformLocation(program,k);
    gl.uniform1i(uniform('source'),0);
    gl.uniform1i(uniform('field'),1);
    gl.uniform2f(uniform('center'),spec.cx,spec.cy);
    gl.uniform1f(uniform('radius'),spec.r);
    const material={program,tex,clock:uniform('clock'),crop:uniform('crop')};
    materials.set(spec,material);
    if(active)bind(active);
    return material;
  }
  return {
    prepare,
    set(spec,size,rect){
      active=prepare(spec);
      bind(active);
      geometry={spec,rect,size};
      const width=Math.max(1,Math.round(size*rect[2]*(spec.kind===2?2:1)));
      const height=Math.max(1,Math.round(size*rect[3]));
      if(canvas.width!==width)canvas.width=width;
      if(canvas.height!==height)canvas.height=height;
      gl.viewport(0,0,width,height);
      gl.uniform4fv(active.crop,rect);
      canvas.hidden=false;
    },
    draw(seconds){
      if(!active)return;
      gl.useProgram(active.program);
      gl.uniform1f(active.clock,seconds);
      gl.drawArrays(gl.TRIANGLES,0,3);
      particles?.(seconds,geometry.spec,geometry.rect,geometry.size);
    }
  };
};
