// Star positions are generated in the observer's sky. Luminous cores and thin
// substructure are rasterized onto the device pixel grid, not the backdrop.
window.drawStarfield = function drawStarfield(canvas, lensImage) {
  'use strict';
  const bounds = canvas.getBoundingClientRect();
  const sky = lensImage.getBoundingClientRect();
  if (!bounds.width || !sky.width) return;
  const density = Math.min(window.devicePixelRatio || 1, 5120/bounds.width, 5120/bounds.height);
  const W = canvas.width = Math.round(density*bounds.width);
  const H = canvas.height = Math.round(density*bounds.height);
  const scale = sky.width*density/1672;
  const x0 = (sky.left - bounds.left)*density, y0 = (sky.top - bounds.top)*density;
  const cx = x0+1162*scale, cy = y0+462*scale;
  const g = canvas.getContext('2d',{alpha:true});
  if (!g) return;
  let state = 0x71e43269;
  function random() {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  }
  const tau = 2*Math.PI;
  const clamp = n => Math.min(1,Math.max(0,n));
  const size = Math.max(.96,Math.min(1.9,Math.pow(density,.48) * Math.pow(bounds.width/1440,.16)));
  const N = Math.round(Math.min(14000,1350*Math.pow(W*H/1000000,.85)));
  const spectrum = ['#d3defb','#f2f4ff','#fdf7ed','#fff7f2','#fff1e0','#ffd8ad'];
  g.save();
  for(let i=0;i<N;i++){
    const sx = random()*W, sy = random()*H;
    const u = (sx-cx)/scale, v = (sy-cy)/scale;
    const r = Math.hypot(u,v);
    const value = random(), l = value**6, tint = Math.floor(random()*spectrum.length);
    const skew = random(), offset = random();
    // Occlusion by the shadow and by the dense, forward part of the disk.
    const attenuation = clamp((r-311)/175) * clamp((Math.abs(.31503*u+.94909*v-56)-80)/126);
    if(attenuation<=.01) continue;
    const x = Math.floor(sx)+.5, y = Math.floor(sy)+.5;
    const strength = (.16+.82*value**2.5)*attenuation;
    const radius = (.28+.44*l+skew*.22)*size;
    g.globalAlpha = strength;
    g.fillStyle = spectrum[tint];
    if(radius<=.52) {
      g.fillRect(x-.5,y-.5,1,1);
    } else {
      g.beginPath();
      g.arc(x,y,radius,0,tau);
      g.fill();
      g.fillRect(x-.5,y-.5,1,1);
    }
    if (value>.979) {
      const glow = (2.1 + 3.3*skew)*size;
      const light = g.createRadialGradient(x,y,.5,x,y,glow);
      light.addColorStop(0,spectrum[tint]);
      light.addColorStop(.24,spectrum[tint]+'51');
      light.addColorStop(1,spectrum[tint]+'00');
      g.globalAlpha = strength*(.09+.33*offset);
      g.fillStyle = light;
      g.fillRect(x-glow,y-glow,glow*2,glow*2);
      if (value>.994) {
        g.globalAlpha = strength*.60;
        g.fillStyle=spectrum[tint];
        g.fillRect(x-1.5*size,y-.5,3*size,1);
        g.fillRect(x-.5,y-1.5*size,1,3*size);
      }
    }
  }
  g.restore();

};
