// Edges that bend what passes behind them, in Chrome and Edge. Elsewhere the
// glass stays frosted. Returns a function that takes the filter away.
export function bend(el: HTMLElement, edge: number, power: number) {
  if (!("userAgentData" in navigator) || innerWidth <= 900) return () => {};
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const r = parseFloat(getComputedStyle(el).borderRadius);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const paint = canvas.getContext("2d");
  if (!paint || !w || !h) return () => {};
  const image = paint.createImageData(w, h);
  // One number for each pixel. All but the edge is the grey that bends nothing.
  const pixels = new Uint32Array(image.data.buffer).fill(0xff808080);
  const border = Math.max(edge, r);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (i > border && i < w - border && j > border && j < h - border) i = Math.floor(w - border);
      const px = i - w / 2;
      const py = j - h / 2;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      let far: number;
      let nx = 0;
      let ny = 0;
      if (qx > 0 && qy > 0) {
        const l = Math.hypot(qx, qy);
        far = r - l;
        nx = (Math.sign(px) * qx) / l;
        ny = (Math.sign(py) * qy) / l;
      } else if (qx > qy) {
        far = w / 2 - Math.abs(px);
        nx = Math.sign(px);
      } else {
        far = h / 2 - Math.abs(py);
        ny = Math.sign(py);
      }
      if (far >= edge) continue;
      const t = Math.pow(1 - Math.max(far, 0) / edge, 2.2);
      pixels[j * w + i] = 0xff800000 | (Math.round(128 - ny * t * 127) << 8) | Math.round(128 - nx * t * 127);
    }
  }
  paint.putImageData(image, 0, 0);
  const id = `bend-${Math.random().toString(36).slice(2, 7)}`;
  const holder = document.createElement("div");
  holder.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${canvas.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="m"/><feDisplacementMap in="SourceGraphic" in2="m" scale="${power}" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
  document.body.append(holder);
  el.style.backdropFilter = `blur(7px) url(#${id}) saturate(1.7)`;
  return () => {
    holder.remove();
    el.style.backdropFilter = "";
  };
}
