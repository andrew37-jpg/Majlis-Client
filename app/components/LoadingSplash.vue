<script setup lang="ts">
const points: [number,number][] = [[67.5,6.8],[76.5,16.8],[81,15.8],[88,21.9],[40,20.9],[48.3,24.4],[60.8,28.8],[13.3,34.5],[84.2,37.7],[10.2,59.9],[75.2,65.3],[52.2,81.8],[12.2,85.7]];
function particleStyle([x,y]: [number,number], i: number) {
 return { left: `${x}%`, top: `${y}%`, '--size': `${i%3===0?3:2}px`, '--duration': `${3+i%4}s`, '--delay': `-${i*.7}s`, '--drift': `${18+i%7}s`, '--dx': `${8+(i%5)*4}px`, '--dy': `${-12-(i%4)*5}px`, '--beam-delay': `-${x/100*8}s` };
}
</script>
<template><Teleport to="body"><div class="splash-overlay"><main class="splash" role="status" aria-label="Загружаем Majlis" aria-busy="true"><div class="backdrop" aria-hidden="true"></div><div class="ray" aria-hidden="true"></div><div class="splash-center"><div class="brand" role="img" aria-label="MAJLIS"><div class="mark-shadow"></div><div class="mark"><svg viewBox="0 0 150 160" aria-hidden="true"><path fill="#293bff" fill-rule="evenodd" d="M75 8a67 67 0 1 0 40 121l27 15V75A67 67 0 0 0 75 8Zm0 25a42 42 0 1 1 0 84 42 42 0 0 1 0-84Z"/><circle cx="99" cy="72" r="14" fill="#293bff"/></svg></div><svg class="wordmark" viewBox="292 742 441 174" aria-hidden="true"><defs><filter id="wordmark-alpha" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0.3333 0.3333 0.3333 0 -0.42"/><feComponentTransfer><feFuncA type="linear" slope="1.85"/></feComponentTransfer></filter></defs><image href="/design/splash/reference.png" width="852" height="1846" filter="url(#wordmark-alpha)"/></svg></div><div class="loading-label">Загружаем Majlis</div><div class="glow" aria-hidden="true"></div><div class="track" aria-hidden="true"></div></div><span class="sr">Входим в аккаунт. Пожалуйста, подождите.</span><i v-for="(point, i) in points" :key="i" class="star" aria-hidden="true" :style="particleStyle(point, i)" /></main></div></Teleport></template>
<style scoped>

.splash{position:relative;height:100dvh;width:min(100vw,46.15dvh);overflow:hidden;isolation:isolate}.art{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;animation:reveal 1000ms ease-out both}.glow{position:absolute;inset:0;background:radial-gradient(ellipse at 74% 15%,#193eff28,transparent 48%);mix-blend-mode:screen;animation:breathe 6s ease-in-out infinite alternate;pointer-events:none}.star{position:absolute;width:var(--size);height:var(--size);border-radius:50%;background:#9aaeff;box-shadow:0 0 8px #647dff;animation:twinkle var(--duration) ease-in-out var(--delay) infinite alternate;pointer-events:none}.logo-light{position:absolute;left:12%;top:40%;width:75%;height:10%;background:radial-gradient(ellipse,#9caaff1c,transparent 70%);mix-blend-mode:screen;animation:breathe 4.5s ease-in-out infinite alternate;pointer-events:none}.track{position:absolute;left:33.7%;top:60.24%;width:32.6%;height:.6%;border-radius:10px;background:#171a31;overflow:hidden;box-shadow:0 0 4px 2px #070b23}.track:after{content:'';position:absolute;inset:0;width:65%;border-radius:inherit;background:linear-gradient(90deg,transparent,#576dce88,#c4cfff);transform:translateX(-110%);animation:loading 1.9s cubic-bezier(.4,0,.3,1) infinite}.controls{position:fixed;right:14px;bottom:14px;z-index:3;display:flex;gap:8px}button{border:1px solid #ffffff30;background:#11162de0;border-radius:18px;padding:9px 13px;color:#c9cfe8;font:12px system-ui;cursor:pointer}button:focus-visible{outline:2px solid #b0bcff}.paused *,.paused .track:after{animation-play-state:paused!important}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}@keyframes reveal{from{opacity:0}to{opacity:1}}@keyframes breathe{from{opacity:.25}to{opacity:.9}}@keyframes twinkle{from{opacity:.1;scale:.7}to{opacity:.8;scale:1.15}}@keyframes loading{to{transform:translateX(170%)}}@media(prefers-reduced-motion:reduce){*,*:after{animation:none!important}.track:after{transform:translateX(55%)}.star{opacity:.25}.glow,.logo-light{opacity:.3}}

.splash{background:#030616}
.backdrop{position:absolute;inset:0;background:radial-gradient(ellipse at 95% 5%,#0c2180aa,transparent 65%),radial-gradient(ellipse at 100% 80%,#111b663b,transparent 65%),#030616}
.ray{position:absolute;inset:-40%;background:conic-gradient(from 185deg at 70% 0%,transparent 0deg,#658cff08 11deg,#8bb2ff1a 17deg,#658cff06 24deg,transparent 32deg);filter:blur(12px);transform-origin:70% 0%;animation:ray-sweep 16s ease-in-out infinite alternate;pointer-events:none}
.brand{position:absolute;left:14%;top:40.5%;width:72%;height:8.7%;display:flex;align-items:center;gap:3%;z-index:2}
.mark{width:24%;height:100%;transform-origin:50% 90%;animation:logo-jump 5.6s cubic-bezier(.3,.05,.3,1) infinite}
.mark svg{display:block;width:100%;height:100%;overflow:visible}
.wordmark{position:relative;width:73%;height:100%;background:url(/design/splash/reference.png) 69.65% 44.48% / 189.33% auto no-repeat;mix-blend-mode:screen}
.mark-shadow{position:absolute;left:2%;bottom:-5%;width:21%;height:7%;background:#304dff60;border-radius:50%;filter:blur(5px);animation:shadow-jump 5.6s ease-in-out infinite}
.loading-label{position:absolute;top:54.6%;left:0;width:100%;text-align:center;color:#adbce9;font:clamp(12px,2.8dvh,22px) system-ui;letter-spacing:.07em}
.star{animation:particle-drift var(--drift,20s) ease-in-out var(--delay) infinite alternate;background:#7f9bff;box-shadow:none;opacity:.4}
.star:after{content:'';position:absolute;inset:-1px;border-radius:50%;background:#d5e5ff;box-shadow:0 0 9px 2px #779eff;animation:beam-flash 16s ease-in-out var(--beam-delay,0s) infinite}
@keyframes particle-drift{from{transform:translate(-5px,6px);opacity:.25}to{transform:translate(var(--dx,12px),var(--dy,-18px));opacity:.65}}
@keyframes beam-flash{0%,35%,65%,100%{opacity:0;scale:.6}48%{opacity:.9;scale:1.4}54%{opacity:.25;scale:.9}}
@keyframes ray-sweep{from{rotate:-18deg;opacity:.35}to{rotate:24deg;opacity:.8}}
@keyframes logo-jump{0%,12%,62%,100%{transform:translateY(0) rotate(0deg) scale(1)}18%{transform:translateY(3px) rotate(0deg) scale(1.07,.91)}28%{transform:translateY(-27px) rotate(-35deg) scale(.97,1.03)}38%{transform:translateY(-40px) rotate(150deg) scale(1)}49%{transform:translateY(0) rotate(360deg) scale(1.09,.88)}54%{transform:translateY(-6px) rotate(360deg) scale(.98,1.03)}62%,100%{transform:translateY(0) rotate(360deg) scale(1)}}
@keyframes shadow-jump{0%,18%,62%,100%{opacity:.45;scale:1}38%{opacity:.1;scale:.55}49%{opacity:.65;scale:1.15}}
@media(prefers-reduced-motion:reduce){.mark,.mark-shadow,.ray,.star,.star:after{animation:none!important;transform:none}.ray{opacity:.25}.star:after{opacity:0}}

/* Isolate white lettering from the raster background; no dark rectangle or duplicate mark. */
.wordmark{background:none;mix-blend-mode:normal;overflow:hidden;display:block}
.mark{animation:logo-flight-refined 6.4s linear infinite;transform-origin:50% 55%;will-change:transform}
.mark-shadow{animation:shadow-refined 6.4s linear infinite}
@keyframes logo-flight-refined{
 0%,16%{transform:translateY(0) rotate(0deg) scale(1);animation-timing-function:ease-in}
 21%{transform:translateY(2px) rotate(0deg) scale(1.025,.96);animation-timing-function:cubic-bezier(.16,.6,.3,1)}
 35%{transform:translateY(-32px) rotate(180deg) scale(1);animation-timing-function:cubic-bezier(.7,0,.84,.4)}
 49%{transform:translateY(0) rotate(360deg) scale(1);animation-timing-function:ease-out}
 51%{transform:translateY(1px) rotate(360deg) scale(1.035,.95);animation-timing-function:cubic-bezier(.2,.7,.3,1)}
 56%,100%{transform:translateY(0) rotate(360deg) scale(1)}
}
@keyframes shadow-refined{0%,21%,56%,100%{opacity:.25;transform:scaleX(1)}35%{opacity:.08;transform:scaleX(.65)}49%,51%{opacity:.35;transform:scaleX(1.07)}}
.ray{opacity:.35;filter:blur(20px)}
@media(prefers-reduced-motion:reduce){.mark,.mark-shadow{animation:none!important;transform:none;will-change:auto}}

.loading-label {
  left: 50%;
  width: max-content;
  max-width: calc(100% - 32px);
  transform: translateX(-50%);
  text-align: center;
  font-size: clamp(12px, 1.8dvh, 16px);
  line-height: 1.4;
  letter-spacing: .035em;
}

.splash-overlay { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; background: #030616; padding-top: max(var(--safe-top, 0px), env(safe-area-inset-top, 0px)); padding-bottom: env(safe-area-inset-bottom, 0px); }
.splash-overlay, .splash-overlay * { box-sizing: border-box; }
.splash { height: 100%; max-height: var(--viewport-height, 100dvh); width: min(100%, 46.15dvh); }


/* Full-bleed WebView surface. Do not constrain width by viewport height. */
.splash-overlay { display: block; width: 100%; height: 100%; overflow: hidden; padding: 0; }
.splash-overlay .splash { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; max-height: none; margin: 0; padding: 0; }
.splash-center { position: absolute; left: 50%; top: 48%; transform: translate(-50%, -50%); width: min(78%, 350px); display: flex; flex-direction: column; align-items: center; z-index: 2; }
.splash-center .brand { position: relative; inset: auto; width: 100%; height: auto; aspect-ratio: 4.35; display: flex; align-items: center; gap: 3%; }
.splash-center .mark { flex: 0 0 24%; width: 24%; height: auto; aspect-ratio: 150 / 160; }
.splash-center .wordmark { flex: 1; width: 73%; height: auto; aspect-ratio: 441 / 174; background: none; }
.splash-center .loading-label { position: static; transform: none; width: 100%; max-width: none; margin: 38px 0 0; text-align: center; font-size: 14px; line-height: 1.4; }
.splash-center .track { position: relative; inset: auto; width: 112px; height: 3px; margin-top: 26px; flex-shrink: 0; }
@media(max-height: 500px){.splash-center{width:min(60%,280px)}.splash-center .loading-label{margin-top:20px}.splash-center .track{margin-top:16px}}
</style>
