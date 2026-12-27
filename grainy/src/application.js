import { applicationCopy } from './application-copy.mjs';
import { mountApplication } from './application-form.js';
import { mountTheme } from './theme.js';
import { LANGUAGE_STORAGE_KEY, preferredLanguage, translations } from './ver2-i18n.js';

const root = document.documentElement;
const labels = applicationCopy(root.dataset.cohort);
const header = document.querySelector('.application-nav');
const progress = header.querySelector('.nav-progress');
const pageHeading = document.querySelector('.application-content h1');

const switcher = document.querySelector('.language-switcher');
const toggle = switcher.querySelector('.language-toggle');
const menu = switcher.querySelector('.language-menu');
const theme = mountTheme();
let application;
let copy;
let navFrame;

function refreshNavigation() {
  navFrame = undefined;
  const y = Math.max(0, window.scrollY);
  const max = root.scrollHeight - window.innerHeight;
  header.classList.toggle('is-compact', y > (header.classList.contains('is-compact') ? 32 : 80));
  progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
}

function scheduleNavigation() {
  if (navFrame === undefined) navFrame = requestAnimationFrame(refreshNavigation);
}

function setLanguage(language) {
  copy = { ...translations[language], ...labels[language] };
  for (const button of menu.querySelectorAll('[data-language-choice]')) {
    button.setAttribute('aria-pressed', String(button.dataset.languageChoice === language));
  }
  root.lang = copy.htmlLanguage;
  document.title = `${copy[pageHeading.dataset.i18n]} · SERIAL`;
  for (const node of document.querySelectorAll('[data-i18n]')) {
    node.textContent = copy[node.dataset.i18n];
  }
  for (const node of document.querySelectorAll('[data-i18n-aria]')) {
    node.setAttribute('aria-label', copy[node.dataset.i18nAria]);
  }
  for (const node of document.querySelectorAll('[data-i18n-alt]')) {
    node.alt = copy[node.dataset.i18nAlt];
  }
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    node.placeholder = copy[node.dataset.i18nPlaceholder];
  }
  application?.syncLanguage();
  theme.syncLanguage();
}

function setMenu(open, instant = false) {
  switcher.dataset.instant = String(instant);
  switcher.dataset.open = String(open);
  toggle.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-hidden', String(!open));
  menu.inert = !open;
}

toggle.addEventListener('click', event => setMenu(menu.inert, event.detail === 0));
menu.addEventListener('click', event => {
  const choice = event.target.closest('[data-language-choice]');
  if (!choice) return;
  const language = choice.dataset.languageChoice;
  setLanguage(language);
  try { localStorage.setItem(LANGUAGE_STORAGE_KEY, language); } catch {}
  toggle.focus({ preventScroll: true });
  setMenu(false, event.detail === 0);
});
switcher.addEventListener('focusout', event => {
  if (!switcher.contains(event.relatedTarget)) setMenu(false);
});
document.addEventListener('pointerdown', event => {
  if (!menu.inert && !switcher.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (menu.inert || event.key !== 'Escape') return;
  event.preventDefault();
  toggle.focus({ preventScroll: true });
  setMenu(false, true);
});
window.addEventListener('storage', event => {
  if (event.key === LANGUAGE_STORAGE_KEY || event.key === null) setLanguage(preferredLanguage());
});
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    setMenu(false, true);
    setLanguage(preferredLanguage());
  }
  scheduleNavigation();
});
window.addEventListener('scroll', scheduleNavigation, { passive: true });
window.addEventListener('resize', scheduleNavigation, { passive: true });
new ResizeObserver(scheduleNavigation).observe(document.querySelector('main'));
refreshNavigation();
header.classList.add('nav-ready');
setLanguage(preferredLanguage());
application = mountApplication(root.dataset.cohort, () => copy, labels.ko);
