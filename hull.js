// Shade the small rotating hull in local coordinates. Estimate bevel normals
// from the silhouette once, then rotate the light into the ship's frame.
window.createHullLight = function createHullLight(ship, texture) {
  'use strict';
  const face = document.createElement('canvas');
  const g = face.getContext('2d',{willReadFrequently:true});
  if (!g) return;
  let source, frame, nx, ny, last = -Infinity, direction;
  function resize() {
    const n = Math.min(512,Math.ceil(ship.offsetWidth*(devicePixelRatio||1)*1.5));
    // The bright band lies above the vessel, closer to vertical on phones.
    direction = innerWidth/innerHeight < .8 ? -1.30 : -.94;
    last = -Infinity;
    if (frame && n === face.width) return;
    if (!n) return;
    face.width = face.height = n;
    g.imageSmoothingQuality = 'high';
    g.drawImage(texture,0,0,n,n);
    source = g.getImageData(0,0,n,n).data;
    frame = new ImageData(source.slice(),n,n);
    nx = new Float32Array(n*n);
    ny = new Float32Array(n*n);
    // Balance the baked key light before applying the live one. Without
    // this correction the gold panels drag the highlight around the ring.
    for (let i=0;i<n*n;i++) {
      const k=i*4;
      if (!source[k+3]) continue;
      const u=(i%n)/n-.5, v=Math.floor(i/n)/n-.5;
      const gain=1-.92*(.69*u-.72*v);
      for(let j=k;j<k+3;j++) source[j]*=gain;
    }
    const reach = Math.max(2,Math.round(n*.012));
    for (let y=reach;y<n-reach;y++) {
      for (let x=reach;x<n-reach;x++) {
        const i=y*n+x, a=i*4+3;
        if (!source[a]) continue;
        for (let r=1;r<=reach;r++) {
          const step=r*4;
          nx[i] += (source[a-step]-source[a+step])/(255*reach);
          ny[i] += (source[a-step*n]-source[a+step*n])/(255*reach);
        }
      }
    }
  }
  function draw(t,spin,rock) {
    // At 0.58 degrees/s the light moves less than one pixel per update.
    if (!frame || t-last<.24) return;
    last=t;
    const theta=direction-spin*Math.PI/180;
    const lx=Math.cos(theta), ly=Math.sin(theta);
    const flux=1+.046*Math.sin(t*.73)+.028*Math.sin(t*1.41)+.04*rock;
    const pixels=frame.data, n=face.width;
    for (let y=0;y<n;y++) {
      const row=(y/n-.5)*ly;
      for (let x=0;x<n;x++) {
        const i=y*n+x, k=i*4;
        if (!source[k+3]) continue;
        const side=Math.max(0,.42+row+(x/n-.5)*lx);
        const facing=Math.max(0,nx[i]*lx+ny[i]*ly);
        const rim=facing*facing*(.38+.62*side)*flux;
        const shade=.35+.83*side*side*flux;
        pixels[k]=source[k]*shade+rim*232;
        pixels[k+1]=source[k+1]*shade+rim*165;
        pixels[k+2]=source[k+2]*(shade+.065)+rim*100;
      }
    }
    g.putImageData(frame,0,0);
  }
  resize();
  ship.append(face);
  ship.querySelector('img').hidden=true;
  return {resize,draw};
};
