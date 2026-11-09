// Local optical approximation approved in the standalone MAJLIS demonstration.
// No timers, routes or application data are owned by the animation engine.
export function mountGlassNav(dock: HTMLElement, lens: HTMLElement, navigate: (index:number) => void) {
 const buttons=[...dock.querySelectorAll<HTMLAnchorElement>(':scope > a')],optics=lens.querySelector<HTMLElement>('.glass-optics')!;
 const cfg={stiffness:320,damping:32,magnification:1.24,lift:22,refraction:.38};
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
 let selected=0,x=0,v=0,target=0,energy=0,held=false,frame=0,last=0,width=0,step=0,release=0,inset=5,baseHeight=50,startX=0,dragged=false,suppressClick=false,pointerId: number | null=null,offsets: number[]=[];
 const bands=Array.from({length:24},()=>{const band=document.createElement('div');band.className='glass-band';const content=document.createElement('div');content.className='glass-samples';for(const b of buttons){const c=document.createElement('div');c.className='glass-sample';c.innerHTML=b.innerHTML;content.append(c)}band.append(content);optics.append(band);return {band,content,icons:[...content.children] as HTMLElement[]}});
// Taps and keyboard navigation slide a single pill underneath stationary labels.
 // Refraction is only needed while lifting/dragging the glass and as it settles.
 let optical=false, paintedOptics=false;
 // The dock tint thins behind the real lens. Only the existing spring moves this window.
 function positionGlassWindow(centerX: number, lensWidth: number, lensHeight: number) {
   const fromDockCenter = centerX + inset - width / 2;
   const ellipse = `${lensWidth * .48}px ${lensHeight * .46}px`;
   dock.style.setProperty('--glass-window', `${ellipse} at calc(50% + ${fromDockCenter}px) 50%`);
 }
 function paint(){
 dock.classList.toggle('glass-glide', !reduced.matches);
 if (!optical || energy <= .08 || reduced.matches) {
   if (paintedOptics) {
     for (const b of buttons) { b.style.removeProperty('mask-image'); b.style.removeProperty('-webkit-mask-image'); }
     paintedOptics=false;
   }
   dock.classList.remove('glass-moving');
   lens.classList.remove('moving');
   lens.style.visibility=reduced.matches?'hidden':'visible';
   lens.style.width=step+'px';lens.style.height=baseHeight+'px';lens.style.top=inset+'px';lens.style.borderRadius='999px';
   // Stretch only the pill, tapering to zero at either edge of the dock.
   const sideRoom = Math.max(0, Math.min(x, 3 * step - x));
   const stretch = reduced.matches || !step ? 0 : Math.min(.075, Math.abs(v) / step * .012, 2 * sideRoom / step);
   const w = step * (1 + stretch), h = baseHeight * (1 - stretch * .45);
   positionGlassWindow(x + step / 2, w, h);
   lens.style.transform = `translate3d(${x}px,0,0) scale(${1 + stretch},${1 - stretch * .45})`;
   return;
 }
 paintedOptics=true;
 const e=reduced.matches||energy<.005?0:energy,speed=clamp(v/1000,-1,1),stretch=Math.abs(speed)*.28*e,w=step*(1+stretch),left=clamp(x-(w-step)/2,0,Math.max(0,width-2*inset-w)),h=baseHeight+cfg.lift*e-8*stretch;
 lens.style.setProperty("--rim-opacity",String(e*(.45+Math.abs(speed)*.5)));
 lens.style.setProperty("--rim-angle",(18+speed*35)+"deg");
 const lean=speed*5*e,leading=50-12*speed*e,trailing=50+12*speed*e;
 lens.style.width=w+'px';lens.style.height=h+'px';lens.style.top=(inset-(h-baseHeight)/2)+'px';lens.style.transform=`translate3d(${left}px,0,0) skewX(${lean}deg)`;lens.classList.toggle('moving',e>.08);
 const front=28+(w*leading/100-28)*e,back=28+(w*trailing/100-28)*e;
 lens.style.borderRadius=`${front}px ${back}px ${front}px ${back}px / ${h/2}px`;
 // A curved lens samples the menu at different magnifications across its height.
 // Edge bands compress and bend; the centre enlarges. This is a local approximation.
 const bh=h/bands.length, sampleHeight=baseHeight+2*inset;
 if (e > .08) {
 bands.forEach(({band,content,icons},i)=>{
  const y=(i+.5)*bh,ny=(y-h/2)/(h/2),curve=Math.sqrt(Math.max(0,1-ny*ny));
  const rim=Math.pow(Math.abs(ny),5);
  const zoom=1+e*((cfg.magnification-1)*curve-cfg.refraction*(1-curve)-.18*rim);
  const bend=speed*e*11*ny*ny,center=left+inset+w/2;
  band.style.top=i*bh+'px';band.style.height=(bh+.3)+'px';
  const edgePull=Math.sign(ny)*e*rim*12;
  content.style.top=(h/2-sampleHeight/2-i*bh+edgePull)+'px';
  content.style.transform=`translateX(${w/2-center*zoom+bend}px) scale(${zoom},${1+e*.2*curve}) skewX(${-lean*.6}deg)`;
  // Stronger curvature near the side walls, changing across the lens height.
  // Each sampled band bends the icon as it passes the glass rim.
  icons.forEach((icon,j)=>{
   const local=((inset+(j+.5)*step)-center)/(w/2);
   const edge=Math.exp(-Math.pow((Math.abs(local)-.86)/.25,2))*e;
   const shift=-Math.sign(local)*edge*(5+6*ny*ny);
   icon.style.transform=`translateX(${shift}px) scaleX(${1-edge*.38}) skewY(${Math.sign(local)*edge*ny*20}deg)`;

  });
 });
 }
 // Mask the original ink under the lens to avoid doubled icons and labels.
 const edgeInset=6,a=left+inset+edgeInset,b=left+inset+w-edgeInset;
 buttons.forEach((button)=>{const offset=offsets[buttons.indexOf(button)] || 0; const localMask=e>.08?`linear-gradient(to right,#000 ${a-offset}px,transparent ${a+2-offset}px,transparent ${b-2-offset}px,#000 ${b-offset}px)`:'none';button.style.maskImage=localMask;button.style.webkitMaskImage=localMask;});
 dock.classList.toggle('glass-moving',e>.08); lens.style.visibility=e>.08?'visible':'hidden';
}
 // A settled, held lens stays visible without scheduling more frames. Pointer movement
 // and release wake the spring through animate(); geometry is measured only on resize.
 function tick(t: number){const dt=clamp((t-last)/1000,0,.032);last=t;const steps=Math.max(1,Math.ceil(dt/.008)),delta=dt/steps;for(let i=0;i<steps;i++){v+=(cfg.stiffness*(target-x)-cfg.damping*v)*delta;x+=v*delta;}const desired=optical&&(held||t<release||Math.abs(v)>75)?1:0;energy+=(desired-energy)*(1-Math.exp(-dt*(desired?20:12)));paint();if(Math.abs(target-x)>.04||Math.abs(v)>.1||Math.abs(desired-energy)>.005||(optical&&!held&&t<release))frame=requestAnimationFrame(tick);else{frame=0;last=0;x=target;v=0;energy=desired;if(!held)optical=false;paint()}}
 function animate(){if(reduced.matches){cancelAnimationFrame(frame);frame=0;last=0;x=target;v=0;energy=0;paint();return}if(!frame){last=performance.now();frame=requestAnimationFrame(tick)}}
 function select(i: number,immediate=false){selected=clamp(i,0,3);target=selected*step;if(immediate){optical=false;cancelAnimationFrame(frame);frame=0;last=0;held=false;release=0;x=target;v=0;energy=0;paint()}else{release=performance.now()+170;animate()}}
 function size(){const nextWidth=dock.clientWidth,nextInset=parseFloat(getComputedStyle(dock).paddingLeft)||5,nextHeight=dock.clientHeight-2*nextInset;if(nextWidth===width&&nextInset===inset&&nextHeight===baseHeight)return;width=nextWidth;inset=nextInset;step=(width-2*inset)/4;baseHeight=nextHeight;offsets=buttons.map(button=>button.offsetLeft);lens.style.left=inset+'px';const sampleHeight=baseHeight+2*inset;for(const {content} of bands){content.style.width=width+'px';content.style.height=sampleHeight+'px';content.style.padding=inset+'px';content.style.transformOrigin=`0 ${sampleHeight/2}px`}select(selected,true)}
 function position(e: PointerEvent){return clamp(e.clientX-dock.getBoundingClientRect().left-inset-step/2,0,3*step)}
 function down(e: PointerEvent) {
   if (pointerId !== null || !e.isPrimary || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
   suppressClick = false;
   pointerId = e.pointerId;
   held = true;
   dragged = false;
   startX = e.clientX;
   const index = Math.round(position(e) / step);
   optical = index === selected;
   dock.setPointerCapture(e.pointerId);
   // A tap heads straight to the tab centre. Dragging follows the finger in move().
   target = index * step;
   release = performance.now() + 180;
   animate();
 }
 function move(e: PointerEvent){if(!held||e.pointerId!==pointerId)return;if(Math.abs(e.clientX-startX)>6)dragged=true;if(dragged){optical=true;e.preventDefault();target=position(e);animate()}}
 function up(e: PointerEvent){if(!held||e.pointerId!==pointerId)return;held=false;pointerId=null;const index=Math.round(position(e)/step);suppressClick=true;select(index);navigate(index);if(dock.hasPointerCapture(e.pointerId))dock.releasePointerCapture(e.pointerId)}
 function cancel(e?: PointerEvent){if(!held||(e&&e.pointerId!==pointerId))return;held=false;pointerId=null;select(selected)}
 function nativeDrag(e: DragEvent){e.preventDefault()}
 function click(e: MouseEvent){if(suppressClick){e.preventDefault();e.stopImmediatePropagation();suppressClick=false}}
 dock.addEventListener('dragstart',nativeDrag);dock.addEventListener('pointerdown',down);dock.addEventListener('pointermove',move);window.addEventListener('pointerup',up);dock.addEventListener('pointercancel',cancel);dock.addEventListener('lostpointercapture',cancel);dock.addEventListener('click',click,true);
 const observer=new ResizeObserver(size);observer.observe(dock);size();
 const motion=()=>select(selected,true);reduced.addEventListener('change',motion);
 return {select,sync(i:number){if(i!==selected)select(i)},destroy(){dock.removeEventListener('dragstart',nativeDrag);cancelAnimationFrame(frame);observer.disconnect();reduced.removeEventListener('change',motion);for(const [name,fn] of [['pointerdown',down],['pointermove',move],['pointercancel',cancel],['lostpointercapture',cancel]] as const)dock.removeEventListener(name,fn);window.removeEventListener('pointerup',up);dock.removeEventListener('click',click,true);optics.replaceChildren()}};
}
