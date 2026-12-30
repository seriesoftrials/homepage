import { mountRibbon } from '../assets/serial-ribbon-sequence/landing.js';
import { ROTATION_DURATION, ROTATION_START, SEQUENCE_DURATION } from '../assets/serial-ribbon-sequence/sequence.js';
import { applyLanguage, LANGUAGE_STORAGE_KEY, preferredLanguage } from './ver2-i18n.js';
import { mountSpiritLoop } from './spirit-loop.js';
import { mountCardDialogs } from './card-dialogs.js';
import { mountIntro } from './ver2-intro.js';
import { mountGrainMotion } from './grain-motion.js';
import { mountEventMotion } from './event-motion.js';
import { mountPreregistration } from './preregistration.js';
import { mountTheme } from './theme.js';
import { mountNavRibbon } from './nav-ribbon.js';
import { applicationCopy } from './application-copy.mjs';
import { mountRecruitmentCountdown } from './recruitment-countdown.mjs';
import { mountRecruitmentVideo } from './recruitment-video.js';

const holder = document.querySelector('[data-ver2-ribbon]');
const header = document.querySelector('[data-page-nav]');
const recruitment = document.querySelector('.application-recruitment');
const recruitmentArt = recruitment?.querySelector('.recruitment-art');
const recruitmentFrameElement = recruitment?.querySelector('.recruitment-frame');
const recruitmentCopy = recruitment ? applicationCopy(recruitment.dataset.cohort) : undefined;
const countdown = mountRecruitmentCountdown(recruitment);
const progressBar = header.querySelector('.nav-progress');
const menu = header.querySelector('.mobile-menu');
const menuToggle = menu.querySelector('.mobile-menu-toggle');
const languageMenu = header.querySelector('.language-switcher');
const languageToggle = languageMenu.querySelector('.language-toggle');
const dropdowns = [
  { root: menu, trigger: menuToggle, panel: menu.querySelector('nav') },
  { root: languageMenu, trigger: languageToggle, panel: languageMenu.querySelector('.language-menu') },
];
const navLinks = [...header.querySelectorAll('[data-section-link]')];
const sections = [...document.querySelectorAll('main > .event-section, .site-sections > section[id]')];
const statement = document.querySelector('[data-scroll-statement]');
const phrases = [...(statement?.querySelectorAll('span') || [])];
const scrollScenes = CSS.supports('animation-timeline: view()') && CSS.supports('animation-range: 10% 50%')
  ? []
  : [...document.querySelectorAll('.origin-preview, .curriculum-diagram, .curriculum-transition, .curriculum-finish')];
const footer = document.querySelector('.site-footer');
const themeColor = document.querySelector('meta[name="theme-color"]');
const peopleGrid = document.querySelector('.people-grid');
if (peopleGrid) {
  const cards = [...peopleGrid.querySelectorAll('.person-card')];
  // Shuffle complete cards once per page load so portraits and captions stay together.
  for (let index = cards.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [cards[index], cards[randomIndex]] = [cards[randomIndex], cards[index]];
  }
  peopleGrid.append(...cards);
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const benefitCards = [...document.querySelectorAll('.benefit-list > li')];
const touchInput = matchMedia('(pointer: coarse)');
const theme = mountTheme();
const preregistration = mountPreregistration();
mountGrainMotion(reducedMotion);
drawReflection(document.querySelector('.horizon canvas'));
mountCourseContours(document.querySelector('.course-terrain'), reducedMotion);
mountMemberReveal(peopleGrid, reducedMotion);
benefitCards.forEach((card, index) => {
  mountViewportReveal(card, reducedMotion, () => {
    const stagger = parseFloat(getComputedStyle(card).getPropertyValue('--benefit-reveal-stagger'));
    return [animateReveal(card, 'translateY(20px)', 480, index * stagger)];
  });
});
for (const card of document.querySelectorAll('.past-event')) {
  const copy = card.querySelector('.past-event-copy');
  mountViewportReveal(card, reducedMotion, () => [
    animateReveal(card, 'translateY(18px)', 550),
    animateReveal(copy, 'translateY(8px)', 360, 150),
  ]);
}
const eventMotion = mountEventMotion(document.querySelector('main > .event-section'), reducedMotion);
const spiritLoops = [...document.querySelectorAll('[data-spirit-art]')].map(artwork => mountSpiritLoop(artwork, reducedMotion));
let ribbon;
let intro;
let navRibbon;
let disposeCycle;
let elapsed = SEQUENCE_DURATION;
let scheduledFrame = 0;
let activeSection;
let navigationLayout;
let progressTransform;
let statementProgress;
let recruitmentFrame;

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

if (footer) {
  // Match Safari's under-page / safe-area color to the visible page end.
  // Only update when the footer enters or leaves view, never on every scroll frame.
  const footerObserver = new IntersectionObserver(([entry]) => {
    document.documentElement.classList.toggle('at-page-footer', entry.isIntersecting);
    const edgeColor = getComputedStyle(document.documentElement).getPropertyValue('--page-edge').trim();
    themeColor?.setAttribute('content', edgeColor);
  });
  footerObserver.observe(footer);
}

function animateReveal(element, transform, duration, delay = 0) {
  return element.animate([
    { transform, opacity: 0 },
    { transform: 'none', opacity: 1 },
  ], { duration, delay, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
}

// Draw once. The narrow, closely spaced glints at the horizon become wider
// ripples in the foreground. The scroll timeline moves the finished texture.
function drawReflection(canvas) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  let seed = 42;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let y = 0; y < height; y++) {
    const depth = y / height;
    const spread = width * (.022 + .047 * depth);
    const center = width / 2 + (random() - .5) * spread * .6;
    const brightness = (1 - depth) ** 1.6 * random();
    for (let i = 0; i < 9; i++) {
      const drift = random() + random() - 1;
      const x = center + drift * spread * 2.4;
      const length = (4 + random() * 25) * (.5 + depth * 2);
      ctx.fillStyle = i % 3 ? '#fff8df' : '#ff934e';
      ctx.globalAlpha = brightness * (1 - Math.abs(drift));
      ctx.fillRect(x - length / 2, y, length, 1 + depth * 3);
    }
  }
}

// The valleys move with their control points. The three summit markers
// stay fixed while the fine lines carry the wave into the foreground.
function courseContours(phase) {
  const lines = [];
  for (let i = 0; i <= 46; i++) {
    const t = i / 46;
    const bend = Math.sin(Math.PI * t);
    const point = (x, y, dx = 0, dy = 0, valleyX) => {
      // Delay the swell by a quarter cycle between adjacent summits.
      const angle = phase - (valleyX ?? x) * Math.PI / 800;
      const ripple = angle + t * 1.4;
      const valley = valleyX ? (1 - t) ** 2 : 0;
      const wave = x === 0 || x === 1200 ? 0 : bend;
      const left = x + dx * bend + 46 * wave * Math.sin(ripple) + 14 * valley * Math.sin(angle);
      const top = y + (246 - y) * (t - .155 * wave * Math.cos(ripple))
        + dy * bend - 10 * valley * Math.cos(angle);
      return `${left.toFixed(1)} ${top.toFixed(1)}`;
    };
    lines.push(`M${point(0, 230)}
      C${point(72, 222, 0, -26)} ${point(112, 150, 64, -12)} ${point(200, 150, 67, -10)}
      S${point(312, 201, 64, -22, 384)} ${point(384, 196, 0, -26, 384)}
      S${point(528, 105, -76, 6)} ${point(600, 105, -40, 10)}
      S${point(722, 180, 52, -28, 786)} ${point(786, 168, 78, -25, 786)}
      S${point(935, 60, 54, 14)} ${point(1000, 60, 48, 14)}
      S${point(1130, 175, 0, 20)} ${point(1200, 190)}`);
  }
  return { crest: lines[0], contours: lines.slice(1).join(' ') };
}

function mountCourseContours(svg, preference) {
  if (!svg) return;
  const paths = {
    crest: svg.querySelector('.course-crest'),
    contours: svg.querySelector('.course-contours'),
  };
  const firstFrame = courseContours(0);
  for (const [key, path] of Object.entries(paths)) path.setAttribute('d', firstFrame[key]);
  let visible = false;
  let initialized = false;
  function syncMotion() {
    if (!visible || document.hidden || preference.matches || document.querySelector('dialog[open]')) {
      if (initialized) svg.pauseAnimations();
      return;
    }
    if (!initialized) {
      // Precompute one loop on first view and let SVG interpolate between poses.
      const frames = [firstFrame];
      const steps = 16;
      for (let i = 1; i < steps; i++) frames.push(courseContours(2 * Math.PI * i / steps));
      frames.push(firstFrame);
      for (const [key, path] of Object.entries(paths)) {
        const wave = document.createElementNS(svg.namespaceURI, 'animate');
        wave.setAttribute('attributeName', 'd');
        wave.setAttribute('values', frames.map(frame => frame[key]).join(';'));
        wave.setAttribute('begin', 'indefinite');
        wave.setAttribute('dur', '6.4s');
        wave.setAttribute('repeatCount', 'indefinite');
        path.append(wave);
        wave.beginElement();
      }
      initialized = true;
    }
    svg.unpauseAnimations();
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncMotion();
  });
  observer.observe(svg);
  preference.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  document.addEventListener('toggle', syncMotion, true);
}

function mountViewportReveal(element, preference, animate) {
  if (!element || preference.matches || !Element.prototype.animate || !window.IntersectionObserver) return;
  const visibleRatio = .12;
  let animations = [];

  function showWithoutMotion() {
    observer.disconnect();
    element.classList.remove('is-reveal-pending');
    animations.forEach(animation => animation.cancel());
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < visibleRatio) return;
    observer.disconnect();
    element.classList.remove('is-reveal-pending');
    if (preference.matches) return;

    animations = animate();
    Promise.allSettled(animations.map(animation => animation.finished))
      .then(() => preference.removeEventListener('change', showWithoutMotion));
  }, { threshold: visibleRatio });

  element.classList.add('is-reveal-pending');
  preference.addEventListener('change', showWithoutMotion, { once: true });
  observer.observe(element);
}

function mountHeroScramble(title) {
  if (!title || reducedMotion.matches || !window.IntersectionObserver) return;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    const lead = title.querySelector('.hero-lead-text') ?? title.querySelector('[data-i18n="heroLead"]');
    const brand = title.querySelector('.hero-brand');
    const leadText = lead.textContent;
    const first = scrambleLine(lead, leadText, leadText);
    // Keep the "Seri" from Series and the "al" from Trials on screen as
    // the remaining letters disappear.
    const leadDuration = 1250;
    const phraseReveal = 400;
    const phraseHold = 800;
    const morphDuration = 1050;
    const phrase = 'Series of trials';
    const second = scrambleLine(brand, phrase, 'Seri'.padEnd(phrase.length - 3) + 'al ');
    const pool = '02816493579' + leadText.replace(/[ ,、，]/g, '');
    const glyph = chars => chars[Math.floor(Math.random() * chars.length)];
    const alphabet = '02816493579BSR';
    let start;
    let previousTick;
    let previousBrandTick;

    function frame(now) {
      const elapsed = start === undefined ? 0 : now - start;
      const progress = elapsed / leadDuration;
      const phraseProgress = elapsed / phraseReveal;
      const morphProgress = (elapsed - phraseReveal - phraseHold) / morphDuration;
      if (morphProgress >= 1 || reducedMotion.matches || !first.layer.isConnected) {
        first.layer.remove();
        second.layer.remove();
        return;
      }
      // Start with the turn, even when the WebGL surface takes a moment to load.
      if (start === undefined) {
        if (getComputedStyle(title).visibility === 'visible') start = now;
        else if (previousTick !== undefined) {
          requestAnimationFrame(frame);
          return;
        }
      }

      const tick = Math.floor(progress * 17);
      const refresh = tick !== previousTick;
      previousTick = tick;
      if (refresh) {
        first.slots.forEach(({ node, target, width }, index) => {
          if (/[ ,、，]/.test(target)) return;
          const settled = progress >= .15 + .42 * index / (first.slots.length - 1);
          node.textContent = settled || width < .44 ? target : glyph(pool);
          node.style.opacity = settled ? '1' : '.72';
        });
      }

      const brandTick = Math.floor(elapsed / 55);
      const refreshBrand = brandTick !== previousBrandTick;
      previousBrandTick = brandTick;
      if (morphProgress < 0) {
        second.slots.forEach(({ node, source }, index) => {
          if (source === ' ') return;
          const settled = phraseProgress >= .15 + .85 * index / (second.slots.length - 1);
          if (settled) {
            if (node.textContent !== source) node.textContent = source;
          } else if (refreshBrand) node.textContent = glyph(alphabet);
        });
        requestAnimationFrame(frame);
        return;
      }

      second.slots.forEach(({ node, source, target, sourceWidth, width }, index) => {
        const disappears = target === ' ';
        const delay = disappears ? .21 + Math.abs(index - 8) * .05 : .225 + index * .04;
        const t = clamp((morphProgress - delay) / (disappears ? .37 : .175));
        const ease = t * t * (3 - 2 * t);
        const final = disappears ? 0 : width;
        node.style.width = (sourceWidth + (final - sourceWidth) * ease) + 'em';
        if (disappears) node.style.scale = 1 - ease;
        if (disappears) node.style.opacity = (1 - ease) ** 2;
        if (source === ' ' || (t === 1 && disappears)) return;
        if (!disappears && morphProgress >= delay) {
          if (node.textContent !== target) node.textContent = target;
        } else if (refreshBrand && t > 0) {
          const showSource = (brandTick + index) % 3 !== 1 && index !== second.slots.length - 1;
          node.textContent = showSource ? source : glyph(alphabet);
        }
      });
      requestAnimationFrame(frame);
    }
    frame(performance.now());
  });
  observer.observe(title);
}

// An aria-hidden overlay leaves the final heading in place for layout and screen readers.
function scrambleLine(parent, source, target) {
  const layer = document.createElement('span');
  layer.className = 'hero-scramble';
  layer.setAttribute('aria-hidden', 'true');
  const slots = Array.from(source, (letter, i) => {
    const node = document.createElement('span');
    node.textContent = letter;
    layer.append(node);
    return { node, source: letter, target: target[i] };
  });
  parent.append(layer);
  const size = parseFloat(getComputedStyle(layer).fontSize);
  // Measure layout widths independently of the title's animated scale.
  for (const slot of slots) slot.sourceWidth = parseFloat(getComputedStyle(slot.node).width) / size;
  for (const slot of slots) slot.node.textContent = slot.target;
  for (const slot of slots) slot.width = parseFloat(getComputedStyle(slot.node).width) / size;
  for (const slot of slots) {
    slot.node.textContent = slot.source;
    slot.node.style.width = slot.sourceWidth + 'em';
  }
  return { layer, slots };
}

function mountMemberReveal(grid, preference) {
  mountViewportReveal(grid, preference, () => {
    const bounds = grid.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const portraits = [...grid.querySelectorAll('.person-portrait')].map(portrait => {
      const { left, top, width, height } = portrait.getBoundingClientRect();
      const x = (centerX - left - width / 2) * .82;
      const y = clamp((centerY - top - height / 2) * .16, -48, 48);
      return { portrait, x, y, delay: Math.min(90, Math.abs(x) * .3) };
    });

    return portraits.flatMap(({ portrait, x, y, delay }) => [
      animateReveal(portrait, `translate(${x}px, ${y}px) scale(.88)`, 640, delay),
      animateReveal(portrait.nextElementSibling, 'translateY(8px)', 360, delay + 260),
    ]);
  });
}

function mountSpiritCycle(cycle) {
  if (!cycle) return;
  const mark = cycle.querySelector('.cycle-mark');
  const pulse = cycle.querySelector('.cycle-pulse');
  let visible = false;
  let logo;
  let frame;
  let setupTimer;
  let lap;
  let arcs;

  // The SVG owns the clock. Each arc drives exactly one turn of the ribbon.
  function followPulse() {
    const progress = lap.effect.getComputedTiming().progress;
    if (progress == null) return;
    const arc = arcs.find(({ start, end }) => progress >= start && progress < end);
    const elapsed = arc
      ? ROTATION_START + ROTATION_DURATION * (progress - arc.start) / (arc.end - arc.start)
      : SEQUENCE_DURATION;
    if (logo.state.elapsed !== elapsed) logo.seek(elapsed);
    frame = requestAnimationFrame(followPulse);
  }

  function startLogo() {
    window.removeEventListener('scroll', scheduleSetup);
    if (!visible || document.hidden || reducedMotion.matches) return;
    try {
      logo ??= mountRibbon(mark, {
        initialElapsed: SEQUENCE_DURATION, autoplay: false, interactive: false, cameraZoom: 1.28, maxPixelRatio: 2,
        // This small solid mark only needs the scene's direct lighting.
        createEnvironment: null,
        createMaterial: THREE => new THREE.MeshStandardMaterial({ color: 0x171715, metalness: .25, roughness: .4 }),
      });
    } catch {
      // The poster remains visible if WebGL is unavailable.
      return;
    }
    lap = pulse.getAnimations().find(animation => animation.animationName === 'cycle-lap');
    if (!lap || !logo.seek) return;
    const stops = lap.effect.getKeyframes();
    // Each pair of identical angles is a hold. Only the gaps between holds move.
    arcs = [];
    for (let i = 1; i < stops.length - 1; i += 2) {
      arcs.push({ start: stops[i].computedOffset, end: stops[i + 1].computedOffset });
    }
    followPulse();
  }

  // Keep the still S during a scroll. If the visitor passes straight through
  // the diagram, there is no need to create another WebGL context at all.
  function scheduleSetup() {
    clearTimeout(setupTimer);
    setupTimer = setTimeout(startLogo, 120);
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    clearTimeout(setupTimer);
    window.removeEventListener('scroll', scheduleSetup);
    const running = visible && !document.hidden && !reducedMotion.matches;
    cycle.dataset.motion = running ? 'running' : 'paused';
    if (!running) return;
    if (logo) return startLogo();
    window.addEventListener('scroll', scheduleSetup, { passive: true });
    scheduleSetup();
  }

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .35;
    syncMotion();
  }, { threshold: .35 });
  observer.observe(cycle);
  reducedMotion.addEventListener('change', syncMotion);
  document.addEventListener('visibilitychange', syncMotion);
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(setupTimer);
    window.removeEventListener('scroll', scheduleSetup);
    observer.disconnect();
    reducedMotion.removeEventListener('change', syncMotion);
    document.removeEventListener('visibilitychange', syncMotion);
    logo?.dispose();
  };
}

function updateNavigation() {
  scheduledFrame = 0;
  if (document.documentElement.classList.contains('has-card-dialog')) return;

  const scrollY = window.scrollY;
  const scrollTop = Math.max(0, scrollY);
  const viewportHeight = window.innerHeight;
  // Section geometry only changes when the document reflows, even as the fixed
  // header and the mobile browser bars move during a scroll.
  const layout = navigationLayout ??= {
    sectionTops: sections.map(section => section.getBoundingClientRect().top + scrollY),
    statementTop: statement ? statement.getBoundingClientRect().top + scrollY : undefined,
    scenes: scrollScenes.map(element => {
      const { top, height } = element.getBoundingClientRect();
      return { element, top: top + scrollY, height };
    }),
    documentHeight: document.documentElement.scrollHeight,
  };
  eventMotion?.refresh();
  spiritLoops.forEach(loop => loop?.refresh());

  // Mirror the CSS view timeline on browsers without scroll-driven animations.
  if (!reducedMotion.matches) {
    if (recruitmentFrameElement) {
      const progress = clamp(scrollTop / Math.min(210, viewportHeight * .25));
      if (progress !== recruitmentFrame) {
        recruitmentFrame = progress;
        recruitmentFrameElement.style.setProperty('--recruitment-frame', 1 - (1 - progress) ** 2);
      }
    }
    for (const scene of layout.scenes) {
      const progress = clamp((viewportHeight + scrollY - scene.top) / (viewportHeight + scene.height));
      if (scene.progress === progress) continue;
      scene.progress = progress;
      scene.element.style.setProperty('--view-progress', progress);
    }
  }

  const compact = scrollTop > (header.classList.contains('is-compact') ? 32 : 80);
  header.classList.toggle('is-compact', compact);

  const distance = layout.documentHeight - viewportHeight;
  const transform = `scaleX(${distance > 0 ? clamp(scrollTop / distance) : 0})`;
  if (transform !== progressTransform) {
    progressTransform = transform;
    progressBar.style.transform = transform;
  }

  let current = '';
  for (const [index, section] of sections.entries()) {
    if (layout.sectionTops[index] - scrollY <= viewportHeight * .38) {
      current = section.dataset.navSection || section.id;
    }
  }
  if (current !== activeSection) {
    activeSection = current;
    for (const link of navLinks) {
      if (link.dataset.sectionLink === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }

  if (layout.statementTop !== undefined) {
    const readingProgress = reducedMotion.matches ? 1 : clamp(
      (viewportHeight * .84 - layout.statementTop + scrollY) / (viewportHeight * .5),
    );
    if (readingProgress !== statementProgress) {
      statementProgress = readingProgress;
      const phraseOffset = .8;
      const readingRange = 1 + (phrases.length - 1) * phraseOffset;
      phrases.forEach((phrase, index) => {
        const progress = clamp(readingProgress * readingRange - index * phraseOffset);
        const easedProgress = progress * progress * (3 - 2 * progress);
        phrase.style.setProperty('--statement-progress', `${easedProgress * 100}%`);
      });
    }
  }
}

function scheduleNavigation() {
  if (!scheduledFrame) scheduledFrame = requestAnimationFrame(updateNavigation);
}

function invalidateNavigationLayout() {
  navigationLayout = undefined;
  scheduleNavigation();
}

function mountPage() {
  navRibbon ??= mountNavRibbon(header.querySelector('.brand'), reducedMotion);
  disposeCycle ??= mountSpiritCycle(document.querySelector('.spirit-cycle'));
  try {
    if (holder && !ribbon) {
      ribbon = mountRibbon(holder, { initialElapsed: elapsed, maxPixelRatio: touchInput.matches ? 2 : 3 });
      intro = mountIntro({ holder, header, hero: holder.closest('.hero'), preference: reducedMotion, ribbon });
    }
  } catch (error) {
    document.documentElement.classList.remove('intro-pending');
    throw error;
  }
  scheduleNavigation();
  header.classList.add('nav-ready');
}

function changeLanguage(value, save = false) {
  const language = applyLanguage(document, value, recruitmentCopy);
  theme?.syncLanguage();
  countdown?.syncLanguage();
  preregistration?.syncLanguage();
  spiritLoops.forEach(loop => loop?.refresh());
  if (save) {
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch {}
  }
  invalidateNavigationLayout();
}

function setDropdown(root, open, instant = false) {
  for (const dropdown of dropdowns) {
    if (dropdown.root !== root && !open) continue;
    const expanded = dropdown.root === root && open;
    dropdown.root.dataset.instant = String(instant);
    dropdown.root.dataset.open = String(expanded);
    dropdown.trigger.setAttribute('aria-expanded', String(expanded));
    dropdown.panel.setAttribute('aria-hidden', String(!expanded));
    dropdown.panel.inert = !expanded;
  }
}

for (const { root, trigger } of dropdowns) {
  trigger.addEventListener('click', event => {
    setDropdown(root, root.dataset.open !== 'true', event.detail === 0);
  });
  root.addEventListener('focusout', event => {
    if (!root.contains(event.relatedTarget)) setDropdown(root, false);
  });
}

languageMenu.addEventListener('click', event => {
  const button = event.target.closest('[data-language-choice]');
  if (!button) return;
  changeLanguage(button.dataset.languageChoice, true);
  setDropdown(languageMenu, false, event.detail === 0);
  languageToggle.focus({ preventScroll: true });
});

header.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (event.target.closest('a[href^="#"]')) {
    for (const { root } of dropdowns) setDropdown(root, false, event.detail === 0);
  }
});
document.addEventListener('pointerdown', event => {
  for (const { root } of dropdowns) {
    if (root.dataset.open === 'true' && !root.contains(event.target)) setDropdown(root, false);
  }
});
document.addEventListener('keydown', event => {
  const dropdown = dropdowns.find(({ root }) => root.dataset.open === 'true');
  if (event.key === 'Escape' && dropdown) {
    event.preventDefault();
    setDropdown(dropdown.root, false, true);
    dropdown.trigger.focus({ preventScroll: true });
  }
});
window.addEventListener('storage', event => {
  if (event.key === LANGUAGE_STORAGE_KEY || event.key === null) changeLanguage(preferredLanguage());
});
window.addEventListener('scroll', scheduleNavigation, { passive: true });
window.addEventListener('resize', scheduleNavigation, { passive: true });
window.addEventListener('hashchange', scheduleNavigation);
reducedMotion.addEventListener('change', scheduleNavigation);
window.addEventListener('pagehide', () => {
  disposeCycle?.();
  disposeCycle = undefined;
  navRibbon?.dispose();
  navRibbon = undefined;
  intro?.dispose();
  cancelAnimationFrame(scheduledFrame);
  scheduledFrame = 0;
  if (!ribbon) return;
  elapsed = ribbon.state.elapsed;
  ribbon.dispose();
  ribbon = undefined;
});
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    changeLanguage(preferredLanguage());
    mountPage();
  }
});
const navigationResize = new ResizeObserver(invalidateNavigationLayout);
for (const element of [document.body, holder?.closest('.hero'), statement, ...scrollScenes, ...sections]) {
  if (element) navigationResize.observe(element, { box: 'border-box' });
}
document.fonts.ready.then(invalidateNavigationLayout);
changeLanguage(preferredLanguage());
mountRecruitmentVideo(recruitmentArt, header.querySelector('.nav-actions'));
mountCardDialogs(reducedMotion);
mountPage();
mountHeroScramble(document.querySelector('#hero-title'));
