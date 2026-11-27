// Surface and optics use the same capsule coordinates in the dock.
export function mountGlassNav(
  dock: HTMLElement,
  lens: HTMLElement,
  initialTab: number,
  navigate: (index: number) => void,
) {
  const buttons = [
    ...dock.querySelectorAll<HTMLAnchorElement>(".glass-links > a"),
  ];
  const inks = buttons.map(
    (button) => button.querySelector<HTMLElement>(".glass-ink")!,
  );
  const zones = [...dock.getElementsByTagName("feImage")].filter((image) =>
    image.getAttribute("result")?.startsWith("zone"),
  );
  const displacement = dock.getElementsByTagName("feDisplacementMap").item(0);
  const blur = dock.getElementsByTagName("feGaussianBlur").item(0);
  const supportsBend =
    zones.length === 3 &&
    !!displacement?.scale &&
    typeof blur?.setStdDeviation === "function";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const transparency = matchMedia("(prefers-reduced-transparency: reduce)");
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

  const glyphs = inks.map((ink) => [
    ...ink.querySelectorAll<SVGAnimationElement>('[begin="indefinite"]'),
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
  let inkBounds: {
    centre: number;
    halfWidth: number;
    halfHeight: number;
    scale: number;
  }[] = [];
  let optical = false,
    gestureOrigin = 0;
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
    if (!active) {
      for (const [i, bounds] of inkBounds.entries()) {
        inks[i]!.style.removeProperty("--ink-scale");
        bounds.scale = 1;
      }
    }
  }

  function refract(
    left: number,
    top: number,
    w: number,
    h: number,
    leftRadius: number,
    rightRadius: number,
    volume: number,
  ) {
    if (!displacement || !blur) return;
    // Filter coordinates are relative to the link row inside the dock padding.
    const edges = [left, left + leftRadius, left + w - rightRadius, left + w];
    const y = top - inset;
    for (const [i, zone] of zones.entries()) {
      zone.setAttribute("x", String(edges[i]! - inset));
      zone.setAttribute("y", String(y));
      zone.setAttribute("width", String(edges[i + 1]! - edges[i]!));
      zone.setAttribute("height", String(h));
    }
    // Keep the centre vector-sharp. Only the curved bevel displaces ink.
    displacement.scale.baseVal = height * 0.1 * volume;
    for (const [i, box] of inkBounds.entries()) {
      // Scale actual strokes only once they fit inside the elliptical caps.
      const chord = Math.sqrt(Math.max(0, 1 - ((2 * box.halfHeight) / h) ** 2));
      const clearance =
        Math.min(
          box.centre - left - leftRadius * (1 - chord),
          left + w - rightRadius * (1 - chord) - box.centre,
        ) - box.halfWidth;
      const t = clamp(clearance / 10, 0, 1);
      const scale = 1 + 0.2 * volume * t * t * (3 - 2 * t);
      if (scale !== box.scale) {
        inks[i]!.style.setProperty("--ink-scale", String(scale));
        box.scale = scale;
      }
    }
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
    setOptical(animated && lift > 0.025);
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
    const scaleX = w / step;
    lens.style.transform = `translate3d(${left}px,${top}px,0) scale(${scaleX},${h / height})`;
    lens.style.setProperty("--glass-lift", String(strength));
    // The material and displacement map share the same asymmetric caps.
    const bend = volume * direction;
    const cap = Math.min(w / 2, h * (0.5 + 0.055 * volume));
    const shift = bend * Math.min(h * 0.075, w / 2 - cap);
    const leftRadius = cap - shift,
      rightRadius = cap + shift;
    if (optical) {
      const l = leftRadius / scaleX,
        r = rightRadius / scaleX;
      lens.style.borderRadius = `${l}px ${r}px ${r}px ${l}px / 50%`;
    } else {
      lens.style.removeProperty("border-radius");
    }
    const refracting = optical && supportsBend && !transparency.matches;
    lens.classList.toggle("refracting", refracting);
    if (optical) {
      lens.style.setProperty("--prism-strength", String(volume));
      lens.style.setProperty("--prism-angle", 22 + bend * 43 + "deg");
      if (refracting) refract(left, top, w, h, leftRadius, rightRadius, volume);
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
    lens.style.width = step + "px";
    lens.style.height = height + "px";
    // Measure the unscaled layout when the viewport changes.
    dock.classList.remove("dock-compressing");
    const origin = dock.getBoundingClientRect().left + dock.clientLeft;
    gestureOrigin = origin;
    inkBounds = buttons.map((button, i) => {
      const label = inks[i]!.querySelector("span")!;
      const icon = inks[i]!.querySelector("svg")!;
      // Use layout sizes, independent of the current animated transforms.
      const iconSize = icon.clientWidth;
      return {
        centre: button.getBoundingClientRect().left - origin + step / 2,
        halfWidth: 0.6 * Math.max(iconSize, label.offsetWidth),
        halfHeight: (iconSize + label.offsetHeight + 5) / 2 + 2,
        scale: -1,
      };
    });
    buttons.forEach((button, i) => {
      button.style.setProperty(
        "--dock-pivot",
        width / 2 - inkBounds[i]!.centre + step / 2 + "px",
      );
    });
    select(selected, true);
  }
  function position(event: PointerEvent) {
    return clamp(event.clientX - gestureOrigin - inset - step / 2, 0, maxX());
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
    const bounds = dock.getBoundingClientRect();
    gestureOrigin =
      bounds.left + (bounds.width - dock.offsetWidth) / 2 + dock.clientLeft;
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
    } else {
      target = selected * step;
      animate();
    }
    navigate(index);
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
  transparency.addEventListener("change", paint);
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
      transparency.removeEventListener("change", paint);
      dock.removeEventListener("dragstart", nativeDrag);
      dock.removeEventListener("pointerdown", down);
      dock.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      dock.removeEventListener("pointercancel", cancel);
      dock.removeEventListener("lostpointercapture", cancel);
      dock.removeEventListener("click", click, true);
    },
  };
}
