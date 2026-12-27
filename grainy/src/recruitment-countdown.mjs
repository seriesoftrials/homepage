export function remainingTime(opensAt, now) {
  if (!Number.isFinite(opensAt) || now >= opensAt) return null;
  const seconds = Math.ceil((opensAt - now) / 1000);
  return [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ].map(value => String(value).padStart(2, '0'));
}

function rollDigits(group, value, previous, groupIndex) {
  const readable = document.createElement('span');
  readable.className = 'countdown-value';
  readable.textContent = value;
  const slots = Array.from(value, (digit, index) => {
    const slot = document.createElement('span');
    slot.className = 'countdown-slot';
    slot.setAttribute('aria-hidden', 'true');
    const incoming = document.createElement('span');
    incoming.className = 'countdown-digit countdown-digit-in';
    incoming.textContent = digit;
    if (!previous) {
      const reel = document.createElement('span');
      reel.className = 'countdown-reel';
      reel.style.setProperty('--reel-delay', `${(groupIndex * 2 + index) * 22}ms`);
      reel.append(incoming);
      for (let step = 1; step <= 3; step++) {
        const passing = document.createElement('span');
        passing.className = 'countdown-digit';
        passing.textContent = String((Number(digit) + step) % 10);
        reel.append(passing);
      }
      const settle = () => slot.replaceChildren(incoming);
      reel.addEventListener('animationend', settle, { once: true });
      reel.addEventListener('animationcancel', settle, { once: true });
      slot.append(reel);
      return slot;
    }
    slot.append(incoming);
    if (digit !== previous[index]) {
      slot.classList.add('is-rolling');
      const outgoing = document.createElement('span');
      outgoing.className = 'countdown-digit countdown-digit-out';
      outgoing.textContent = previous[index];
      outgoing.addEventListener('animationend', () => outgoing.remove(), { once: true });
      slot.append(outgoing);
    }
    return slot;
  });
  group.replaceChildren(readable, ...slots);
}

function updateEntranceValue(group, value) {
  if (!group.querySelector('.countdown-reel')) return false;
  const incoming = group.querySelectorAll('.countdown-digit-in');
  if (incoming.length !== value.length) return false;
  group.querySelector('.countdown-value').textContent = value;
  incoming.forEach((digit, index) => { digit.textContent = value[index]; });
  return true;
}

export function mountRecruitmentCountdown(section) {
  if (!section) return;
  const panel = section.querySelector('.recruitment-countdown');
  const menu = section.querySelector('.application-menu');
  const time = panel.querySelector('time');
  const digits = panel.querySelectorAll('.countdown-digits b');
  const opensAt = Date.parse(time.dateTime);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  let previousParts;
  let previousTick;
  let shown = false;
  let digitsInView = !window.IntersectionObserver;
  const observer = window.IntersectionObserver && new IntersectionObserver(([entry]) => {
    digitsInView = entry.intersectionRatio >= .5;
    if (digitsInView) update();
  }, { threshold: .5 });

  function update() {
    clearTimeout(timer);
    const now = Date.now();
    const parts = remainingTime(opensAt, now);
    panel.hidden = !parts;
    menu.hidden = Boolean(parts);
    if (!parts) {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('pageshow', update);
      return;
    }
    const visible = !document.hidden;
    const canRoll = visible && !reduceMotion.matches;
    const firstView = visible && digitsInView && !shown;
    const entering = canRoll && firstView;
    const rolling = canRoll && shown && parts[3] !== previousParts?.[3]
      && now - previousTick < 1500;
    parts.forEach((part, index) => {
      const group = digits[index];
      const previous = previousParts?.[index];
      if (entering) rollDigits(group, part, undefined, index);
      else if (previous === part || updateEntranceValue(group, part)) return;
      else if (rolling && previous?.length === part.length) rollDigits(group, part, previous);
      else group.textContent = part;
    });
    previousParts = parts;
    previousTick = now;
    if (firstView) {
      shown = true;
      observer?.disconnect();
    }
    // Recompute from the opening instant after a sleeping tab resumes.
    if (visible) {
      timer = setTimeout(update, (opensAt - now) % 1000 || 1000);
    }
  }

  document.addEventListener('visibilitychange', update);
  window.addEventListener('pageshow', update);
  observer?.observe(panel.querySelector('.countdown-digits'));
  update();
  return {
    syncLanguage() {
      if (panel.hidden) return;
      const format = new Intl.DateTimeFormat(document.documentElement.lang, {
        timeZone: 'Asia/Seoul', month: 'short', day: 'numeric', weekday: 'short',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
      });
      time.textContent = format.format(opensAt) + ' KST';
    },
  };
}
