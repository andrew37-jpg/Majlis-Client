// The capsule, the cutout in the original ink and the refracted ink share one position.
export function mountGlassNav(
  dock: HTMLElement,
  lens: HTMLElement,
  initialTab: number,
  navigate: (index: number) => void,
) {
  const buttons = [...dock.querySelectorAll<HTMLAnchorElement>(":scope > a")];
  const inks = buttons.map(
    (button) => button.querySelector<HTMLElement>(".glass-ink")!,
  );
  const optics = lens.querySelector<HTMLElement>(".glass-optics")!;
  const zones = [...dock.querySelectorAll<SVGFEImageElement>("feImage")];
  const displacement = dock.querySelector<SVGFEDisplacementMapElement>(
    'feDisplacementMap[result="bent"]',
  );
  const dispersion = dock.querySelector<SVGFEDisplacementMapElement>(
    'feDisplacementMap[result="dispersed"]',
  );
  const blur = dock.querySelector<SVGFEGaussianBlurElement>(
    'feGaussianBlur[result="soft"]',
  );
  const supportsBend =
    zones.length === 3 &&
    !!displacement?.scale &&
    !!dispersion?.scale &&
    typeof blur?.setStdDeviation === "function";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const canClipInk = CSS.supports("clip-path", "path(evenodd, 'M0 0H1V1Z')");
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

  // Paint the stationary row once inside the lens. The complementary cutout
  // below removes precisely the same area from the interactive links.
  const row = document.createElement("div");
  row.className = "glass-samples";
  if (canClipInk) {
    for (const ink of inks) {
      const copy = ink.cloneNode(true) as HTMLElement;
      copy.querySelector("defs")?.remove();
      row.append(copy);
    }
    optics.append(row);
  }

  const glyphs = inks.map((ink) => [
    ...ink.querySelectorAll<SVGAnimationElement>("animate, animateTransform"),
  ]);
  let confirmed = initialTab;
  let pendingGlyph: number | null = null;
  let playing: SVGAnimationElement[] = [];

  function stopGlyph() {
    for (const part of playing) part.endElement();
    playing = [];
    pendingGlyph = null;
  }

  function playArrivingGlyph() {
    if (
      pendingGlyph === null ||
      pointer !== null ||
      pendingGlyph !== selected ||
      Math.abs(target - x) > step * 0.27
    )
      return;
    playing = (glyphs[pendingGlyph] ?? []).filter(
      (part) =>
        typeof part.beginElement === "function" &&
        typeof part.endElement === "function",
    );
    pendingGlyph = null;
    for (const part of playing) part.beginElement();
  }

  let selected = initialTab,
    x = 0,
    velocity = 0,
    tail = 0,
    tailVelocity = 0,
    target = 0,
    lift = 0,
    dragAmount = 0;
  let dockPress = 0,
    dockPressSpeed = 0,
    dockPressUntil = 0;
  let width = 0,
    inset = 0,
    dockHeight = 0,
    step = 0,
    height = 0,
    frame = 0,
    last = 0,
    release = 0;
  let offsets: number[] = [],
    optical = false;
  let pointer: number | null = null,
    startX = 0,
    dragged = false,
    suppressClick = false;
  const maxX = () => (buttons.length - 1) * step;

  function setOptical(active: boolean) {
    if (optical === active) return;
    optical = active;
    dock.classList.toggle("glass-moving", active);
    lens.classList.toggle("moving", active);
    if (!active) for (const ink of inks) ink.style.removeProperty("clip-path");
  }

  // Invert the capsule over each ink wrapper. Focus outlines and touch targets remain whole.
  function cutout(
    left: number,
    top: number,
    w: number,
    h: number,
    leftRadius: number,
    rightRadius: number,
  ) {
    const radius = h / 2;
    for (const [index, ink] of inks.entries()) {
      const l = left - offsets[index]!,
        r = l + w;
      if (r <= 0 || l >= step) {
        ink.style.removeProperty("clip-path");
        continue;
      }
      const y = top - inset,
        cy = y + radius;
      const hole = `M${l + leftRadius} ${y}H${r - rightRadius}a${rightRadius} ${radius} 0 0 1 0 ${h}H${l + leftRadius}A${leftRadius} ${radius} 0 0 1 ${l} ${cy}A${leftRadius} ${radius} 0 0 1 ${l + leftRadius} ${y}Z`;
      ink.style.clipPath = `path(evenodd, "M0 0H${step}V${height}H0Z ${hole}")`;
    }
  }

  function refract(
    left: number,
    w: number,
    h: number,
    leftRadius: number,
    rightRadius: number,
    volume: number,
  ) {
    // Enlarge the glyph and caption together around the tab, with a smaller
    // shift about the optical axis so details stay visible as the bevel crosses them.
    row.style.setProperty("--ink-zoom", String(1 + 0.205 * volume));
    const zoom = 1 + 0.045 * volume;
    const dx = (inset - left) * zoom + (w * (1 - zoom)) / 2;
    row.style.transform = `matrix(${zoom},0,0,${zoom},${dx},${(h - height * zoom) / 2})`;
    if (!supportsBend || !displacement || !dispersion || !blur) return;
    // Each map follows its own cap, including when the leading edge reverses.
    const edges = [0, leftRadius, w - rightRadius, w];
    for (const [i, zone] of zones.entries()) {
      zone.setAttribute("x", String(edges[i]));
      zone.setAttribute("width", String(edges[i + 1]! - edges[i]!));
      zone.setAttribute("height", String(h));
    }
    displacement.scale.baseVal = height * 0.2 * volume;
    dispersion.scale.baseVal = 4.5 * volume;
    blur.setStdDeviation(0.85 * volume, 0.85 * volume);
  }

  function paintDockPress() {
    dock.classList.toggle("dock-compressing", dockPress > 0);
    if (dockPress > 0)
      dock.style.setProperty("--dock-press", String(dockPress));
    else dock.style.removeProperty("--dock-press");
  }

  function paint() {
    if (!step) return;
    paintDockPress();
    const animated = !motion.matches;
    dock.classList.toggle("glass-glide", animated);
    setOptical(animated && canClipInk && lift > 0.025);
    const strength = optical ? lift : 0;
    // The front takes off first; the trailing edge catches up at the destination.
    // The signed lag changes continuously even when a tap reverses the motion.
    const maxStretch = step * 0.235;
    const lag = animated ? maxStretch * Math.tanh((x - tail) / maxStretch) : 0;
    const direction = lag / maxStretch;
    const speed = Math.tanh(Math.abs(velocity) / (step * 3));
    const drive = Math.max(speed, Math.abs(direction), dragAmount);
    const pressure = clamp((strength * (0.45 + 0.55 * drive)) / 0.74, 0, 1);
    const volume = pressure * pressure * (3 - 2 * pressure);
    const w = step * (1 + 0.06 * volume) + Math.abs(lag);
    // The dock and lens share the dock transform. Each edge overhangs by 7.5% at peak.
    const fullHeight = dockHeight * 1.15;
    const h = height + (fullHeight - height) * volume;
    const left =
      inset + clamp(x - lag / 2 + (step - w) / 2, 0, width - 2 * inset - w);
    if (animated) playArrivingGlyph();
    const top = inset + (height - h) / 2;
    lens.style.width = w + "px";
    lens.style.height = h + "px";
    lens.style.transform = `translate3d(${left}px,${top}px,0)`;
    lens.style.setProperty("--glass-lift", String(strength));
    // The rim and ink cutout must follow the same asymmetric outline.
    const bend = volume * direction;
    const cap = Math.min(w / 2, h * (0.5 + 0.055 * volume));
    const shift = bend * Math.min(h * 0.075, w / 2 - cap);
    const leftRadius = cap - shift,
      rightRadius = cap + shift;
    if (optical) {
      lens.style.borderRadius = `${leftRadius}px ${rightRadius}px ${rightRadius}px ${leftRadius}px / 50%`;
    } else {
      lens.style.removeProperty("border-radius");
    }
    lens.classList.toggle("refracting", optical && supportsBend);
    if (optical) {
      lens.style.setProperty("--prism-strength", String(volume));
      lens.style.setProperty("--prism-angle", 22 + bend * 43 + "deg");
      cutout(left, top, w, h, leftRadius, rightRadius);
      refract(left, w, h, leftRadius, rightRadius, volume);
    } else {
      dock.style.setProperty(
        "--glass-window",
        `${w * 0.48}px ${h * 0.46}px at calc(50% + ${left + w / 2 - width / 2}px) 50%`,
      );
    }
  }

  function settle() {
    cancelAnimationFrame(frame);
    frame = 0;
    x = tail = target;
    velocity = tailVelocity = 0;
    lift = dragAmount = 0;
    dockPress = dockPressSpeed = dockPressUntil = 0;
    release = 0;
    paint();
  }

  // Exact critically damped response; a new target preserves position and velocity.
  function spring(
    position: number,
    speed: number,
    omega: number,
    dt: number,
    goal: number,
  ) {
    const distance = position - goal;
    const drift = speed + omega * distance;
    const decay = Math.exp(-omega * dt);
    return {
      position: goal + (distance + drift * dt) * decay,
      speed: (speed - omega * drift * dt) * decay,
    };
  }

  function tick(time: number) {
    const dt = clamp((time - last) / 1000, 0, 0.05);
    last = time;
    const front = spring(x, velocity, 33, dt, target);
    const back = spring(tail, tailVelocity, 18, dt, target);
    x = front.position;
    velocity = front.speed;
    tail = back.position;
    tailVelocity = back.speed;
    // A new route extends the press from its current scale and velocity.
    const pressing = time < dockPressUntil;
    const pulse = spring(
      dockPress,
      dockPressSpeed,
      pressing ? 43 : 23,
      dt,
      pressing ? 1 : 0,
    );
    dockPress = pulse.position;
    dockPressSpeed = pulse.speed;
    const lifting =
      (pointer !== null && (dragged || target !== selected * step)) ||
      time < release ||
      Math.abs(velocity) > step * 0.9;
    const dragTarget = dragged && pointer !== null ? 1 : 0;
    dragAmount +=
      (dragTarget - dragAmount) * (1 - Math.exp(-dt * (dragTarget ? 24 : 15)));
    const desired = lifting ? 1 : 0;
    lift += (desired - lift) * (1 - Math.exp(-dt * (lifting ? 30 : 17)));
    if (
      Math.abs(target - x) > 0.04 ||
      Math.abs(velocity) > 0.2 ||
      Math.abs(target - tail) > 0.04 ||
      Math.abs(tailVelocity) > 0.2 ||
      pressing ||
      dockPress > 0.001 ||
      Math.abs(dockPressSpeed) > 0.02 ||
      Math.abs(desired - lift) > 0.004 ||
      Math.abs(dragTarget - dragAmount) > 0.004 ||
      (pointer === null && time < release)
    ) {
      paint();
      frame = requestAnimationFrame(tick);
    } else {
      frame = 0;
      x = tail = target;
      velocity = tailVelocity = 0;
      dockPress = dockPressSpeed = 0;
      lift = desired;
      dragAmount = dragTarget;
      paint();
    }
  }

  function animate() {
    if (motion.matches) return settle();
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }
  function select(index: number, immediate = false) {
    selected = clamp(index, 0, buttons.length - 1);
    target = selected * step;
    if (immediate) return settle();
    release = performance.now() + 90;
    animate();
  }
  function size() {
    const nextWidth = dock.clientWidth,
      nextInset = parseFloat(getComputedStyle(dock).paddingLeft);
    const nextHeight = dock.clientHeight - 2 * nextInset;
    if (width === nextWidth && inset === nextInset && height === nextHeight)
      return;
    width = nextWidth;
    inset = nextInset;
    height = nextHeight;
    dockHeight = dock.offsetHeight;
    step = (width - 2 * inset) / buttons.length;
    // Measure the unscaled layout when the viewport changes.
    dock.classList.remove("dock-compressing");
    const origin = dock.getBoundingClientRect().left + dock.clientLeft;
    offsets = buttons.map(
      (button) => button.getBoundingClientRect().left - origin,
    );
    buttons.forEach((button, index) => {
      button.style.setProperty(
        "--dock-pivot",
        width / 2 - offsets[index]! + "px",
      );
    });
    row.style.width = width - 2 * inset + "px";
    row.style.height = height + "px";
    select(selected, true);
  }
  function position(event: PointerEvent) {
    const bounds = dock.getBoundingClientRect();
    // The links keep their resting hit areas even while the visible dock contracts.
    const layoutLeft = bounds.left + (bounds.width - dock.offsetWidth) / 2;
    return clamp(
      event.clientX - layoutLeft - dock.clientLeft - inset - step / 2,
      0,
      maxX(),
    );
  }
  function down(event: PointerEvent) {
    if (
      pointer !== null ||
      !event.isPrimary ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      !step
    )
      return;
    pointer = event.pointerId;
    suppressClick = false;
    dragged = false;
    startX = event.clientX;
    dock.setPointerCapture(pointer);
    target = Math.round(position(event) / step) * step;
    animate();
  }
  function move(event: PointerEvent) {
    if (pointer !== event.pointerId) return;
    if (Math.abs(event.clientX - startX) > 6) dragged = true;
    if (dragged) {
      event.preventDefault();
      target = position(event);
      animate();
    }
  }
  function up(event: PointerEvent) {
    if (pointer !== event.pointerId) return;
    pointer = null;
    suppressClick = true;
    const index = Math.round(position(event) / step);
    if (index !== selected) {
      select(index);
      navigate(index);
    } else {
      target = selected * step;
      animate();
    }
    if (dock.hasPointerCapture(event.pointerId))
      dock.releasePointerCapture(event.pointerId);
  }
  function cancel(event: PointerEvent) {
    if (pointer !== event.pointerId) return;
    pointer = null;
    select(selected);
  }
  function click(event: MouseEvent) {
    if (!suppressClick || event.detail === 0) return;
    suppressClick = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  const nativeDrag = (event: DragEvent) => event.preventDefault();
  const observer = new ResizeObserver(size);
  observer.observe(dock);
  size();
  function motionChanged() {
    stopGlyph();
    settle();
  }
  motion.addEventListener("change", motionChanged);
  dock.addEventListener("dragstart", nativeDrag);
  dock.addEventListener("pointerdown", down);
  dock.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  dock.addEventListener("pointercancel", cancel);
  dock.addEventListener("lostpointercapture", cancel);
  dock.addEventListener("click", click, true);

  return {
    sync(index: number) {
      if (confirmed !== index) {
        confirmed = index;
        stopGlyph();
        if (!motion.matches) {
          pendingGlyph = index;
          dockPressUntil = performance.now() + 96;
          animate();
        }
      }
      if (pointer !== null) selected = index;
      else if (index !== selected) select(index);
      playArrivingGlyph();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      stopGlyph();
      motion.removeEventListener("change", motionChanged);
      dock.removeEventListener("dragstart", nativeDrag);
      dock.removeEventListener("pointerdown", down);
      dock.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      dock.removeEventListener("pointercancel", cancel);
      dock.removeEventListener("lostpointercapture", cancel);
      dock.removeEventListener("click", click, true);
      optics.replaceChildren();
    },
  };
}
