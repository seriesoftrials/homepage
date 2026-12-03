import { mountNavRibbon } from './nav-ribbon.js';
import { applySupportLanguage } from './support-i18n.js';
import { mountTheme } from './theme.js';
import { LANGUAGE_STORAGE_KEY, preferredLanguage } from './ver2-i18n.js';

const header = document.querySelector('[data-page-nav]');
const progress = header.querySelector('.nav-progress');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
const theme = mountTheme();
const languageSwitcher = header.querySelector('.language-switcher');
const languageToggle = languageSwitcher.querySelector('.language-toggle');
const languageMenu = languageSwitcher.querySelector('.language-menu');
let frame = 0;
let ribbon;

function refreshNavigation() {
  frame = 0;
  const y = Math.max(0, scrollY);
  header.classList.toggle('is-compact', y > (header.classList.contains('is-compact') ? 32 : 80));
  const distance = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = `scaleX(${distance > 0 ? Math.min(1, y / distance) : 0})`;
}

function scheduleNavigation() {
  if (!frame) frame = requestAnimationFrame(refreshNavigation);
}

function setLanguageMenu(open, instant = false) {
  languageSwitcher.dataset.instant = String(instant);
  languageSwitcher.dataset.open = String(open);
  languageToggle.setAttribute('aria-expanded', String(open));
  languageMenu.setAttribute('aria-hidden', String(!open));
  languageMenu.inert = !open;
}

function changeLanguage(value, save = false) {
  const language = applySupportLanguage(document, value);
  theme?.syncLanguage();
  if (save) {
    try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch {}
  }
  scheduleNavigation();
}

function mountNavigation() {
  ribbon ??= mountNavRibbon(header.querySelector('.brand'), preference);
  header.classList.add('nav-ready');
  scheduleNavigation();
}

function mountPeerTicker(ticker) {
  if (!ticker || !window.IntersectionObserver) return;
  const schools = ticker.querySelector('.support-peer-schools');
  const repeated = schools.cloneNode(true);
  repeated.setAttribute('aria-hidden', 'true');
  schools.after(repeated);
  ticker.classList.add('is-ready');
  const syncFocus = () => { ticker.tabIndex = preference.matches ? -1 : 0; };
  syncFocus();
  preference.addEventListener('change', syncFocus);

  const observer = new IntersectionObserver(([entry]) => {
    ticker.classList.toggle('is-visible', entry.isIntersecting);
  });
  observer.observe(ticker);
}

languageToggle.addEventListener('click', event => {
  setLanguageMenu(languageSwitcher.dataset.open !== 'true', event.detail === 0);
});
languageSwitcher.addEventListener('focusout', event => {
  if (!languageSwitcher.contains(event.relatedTarget)) setLanguageMenu(false);
});

languageMenu.addEventListener('click', event => {
  const choice = event.target.closest('[data-language-choice]');
  if (!choice) return;
  changeLanguage(choice.dataset.languageChoice, true);
  setLanguageMenu(false, event.detail === 0);
  languageToggle.focus({ preventScroll: true });
});

document.addEventListener('pointerdown', event => {
  if (languageSwitcher.dataset.open === 'true' && !languageSwitcher.contains(event.target)) {
    setLanguageMenu(false);
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && languageSwitcher.dataset.open === 'true') {
    event.preventDefault();
    setLanguageMenu(false, true);
    languageToggle.focus({ preventScroll: true });
  }
});
window.addEventListener('storage', event => {
  if (event.key === LANGUAGE_STORAGE_KEY || event.key === null) changeLanguage(preferredLanguage());
});
window.addEventListener('scroll', scheduleNavigation, { passive: true });
window.addEventListener('resize', scheduleNavigation, { passive: true });
window.addEventListener('pagehide', () => {
  ribbon?.dispose();
  ribbon = undefined;
  cancelAnimationFrame(frame);
  frame = 0;
});
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    changeLanguage(preferredLanguage());
    mountNavigation();
  }
});
document.fonts.ready.then(scheduleNavigation);
mountPeerTicker(document.querySelector('[data-support-peer-ticker]'));
changeLanguage(preferredLanguage());
mountNavigation();
