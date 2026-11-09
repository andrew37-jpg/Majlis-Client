// The two caps and the straight middle sample one radial field. R/G encode the surface normal.
// Blue is a separate focus mask: zero in the centre, strongest just inside the rim.
function normalMap(viewBox: string) {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" preserveAspectRatio="none">
    <defs>
      <linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#ff0000"/></linearGradient>
      <linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#00ff00"/></linearGradient>
      <radialGradient id="rim">
        <stop offset=".18" stop-color="#000"/><stop offset=".53" stop-color="#888"/>
        <stop offset=".75" stop-color="#ddd"/><stop offset=".86" stop-color="#aaa"/>
        <stop offset=".97" stop-color="#181818"/><stop offset="1" stop-color="#000"/>
      </radialGradient>
      <radialGradient id="focus">
        <stop offset=".75" stop-color="#000"/><stop offset=".84" stop-color="#000035"/>
        <stop offset=".94" stop-color="#0000ff"/><stop offset="1" stop-color="#0000bf"/>
      </radialGradient>
      <mask id="slope"><rect width="100" height="100" fill="url(#rim)"/></mask>
    </defs>
    <rect width="100" height="100" fill="#808000"/>
    <g mask="url(#slope)">
      <rect width="100" height="100" fill="url(#x)"/>
      <rect width="100" height="100" fill="url(#y)" style="mix-blend-mode:screen"/>
    </g>
    <rect width="100" height="100" fill="url(#focus)" style="mix-blend-mode:screen"/>
  </svg>`;
  return "data:image/svg+xml," + encodeURIComponent(xml);
}

export const lensMaps = [
  normalMap("0 0 50 100"),
  normalMap("49.95 0 .1 100"),
  normalMap("50 0 50 100"),
];
