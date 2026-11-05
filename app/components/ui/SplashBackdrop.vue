<script setup lang="ts">
// Match the loading splash's palette, particle positions and quiet light movement.
const points: readonly [number, number][] = [
  [67.5, 6.8],
  [76.5, 16.8],
  [81, 15.8],
  [88, 21.9],
  [40, 20.9],
  [48.3, 24.4],
  [60.8, 28.8],
  [13.3, 34.5],
  [84.2, 37.7],
  [10.2, 59.9],
  [75.2, 65.3],
  [52.2, 81.8],
  [12.2, 85.7],
];
function particleStyle([x, y]: [number, number], index: number) {
  return {
    left: `${x}%`,
    top: `${y}%`,
    "--size": `${index % 3 === 0 ? 3 : 2}px`,
    "--delay": `-${index * 0.7}s`,
    "--drift": `${18 + (index % 7)}s`,
    "--dx": `${8 + (index % 5) * 4}px`,
    "--dy": `${-12 - (index % 4) * 5}px`,
    "--beam-delay": `-${(x / 100) * 8}s`,
  };
}
</script>

<template>
  <div class="splash-backdrop" aria-hidden="true">
    <div class="splash-backdrop-ray" />
    <i
      v-for="(point, index) in points"
      :key="index"
      class="splash-backdrop-star"
      :style="particleStyle(point, index)"
    />
  </div>
</template>

<style scoped>
.splash-backdrop {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 95% 5%, #0c2180aa, transparent 65%),
    radial-gradient(ellipse at 100% 80%, #111b663b, transparent 65%), #030616;
}
.splash-backdrop-ray {
  position: absolute;
  inset: -40%;
  background: conic-gradient(
    from 185deg at 70% 0%,
    transparent 0deg,
    #658cff08 11deg,
    #8bb2ff1a 17deg,
    #658cff06 24deg,
    transparent 32deg
  );
  filter: blur(20px);
  transform-origin: 70% 0%;
  animation: splash-ray 16s ease-in-out infinite alternate;
}
.splash-backdrop-star {
  position: absolute;
  width: var(--size);
  height: var(--size);
  border-radius: 50%;
  background: #7f9bff;
  opacity: 0.4;
  animation: splash-drift var(--drift) ease-in-out var(--delay) infinite
    alternate;
}
.splash-backdrop-star::after {
  content: "";
  position: absolute;
  inset: -1px;
  border-radius: 50%;
  background: #d5e5ff;
  box-shadow: 0 0 9px 2px #779eff;
  animation: splash-flash 16s ease-in-out var(--beam-delay) infinite;
}
@keyframes splash-ray {
  from {
    transform: rotate(-18deg);
    opacity: 0.35;
  }
  to {
    transform: rotate(24deg);
    opacity: 0.8;
  }
}
@keyframes splash-drift {
  from {
    transform: translate(-5px, 6px);
    opacity: 0.25;
  }
  to {
    transform: translate(var(--dx), var(--dy));
    opacity: 0.65;
  }
}
@keyframes splash-flash {
  0%,
  35%,
  65%,
  100% {
    opacity: 0;
    transform: scale(0.6);
  }
  48% {
    opacity: 0.9;
    transform: scale(1.4);
  }
  54% {
    opacity: 0.25;
    transform: scale(0.9);
  }
}
@media (prefers-reduced-motion: reduce) {
  .splash-backdrop-ray,
  .splash-backdrop-star,
  .splash-backdrop-star::after {
    animation: none;
    transform: none;
  }
  .splash-backdrop-ray {
    opacity: 0.25;
  }
  .splash-backdrop-star::after {
    opacity: 0;
  }
}
</style>
