import { normalizeLanguage, translations } from './ver2-i18n.js';
import { mountReadingPanelResize } from './reading-panel-resize.js';

export function mountCardDialogs(preference) {
  if (typeof HTMLDialogElement === 'undefined') return;
  const root = document.documentElement;
  const wideScreen = matchMedia('(min-width: 1280px)');
  const syncReadingPanelSize = mountReadingPanelResize(root);
  // The full schedule and its individual projects share one dialog.
  const details = new Map();
  for (const trigger of document.querySelectorAll('[data-open-card-detail]')) {
    const id = trigger.getAttribute('aria-controls');
    if (!details.has(id)) details.set(id, { id, trigger, triggers: [], rest: '' });
    details.get(id).triggers.push(trigger);
  }
  // `rest` is each surface's own resting transform; both rise into it.
  const entries = [
    { id: 'origin-story', trigger: document.querySelector('[data-open-story]'), rest: '', url: '/intro' },
    { id: 'preregistration-dialog', trigger: document.querySelector('[data-open-preregistration]'), triggers: [...document.querySelectorAll('[data-open-preregistration]')], rest: 'translate(-50%, -50%)' },
    ...details.values(),
  ].map(entry => ({ ...entry, dialog: document.getElementById(entry.id) }))
    .filter(entry => entry.trigger && entry.dialog);
  const isReadingPanel = entry => entry.dialog.dataset.presentation === 'panel';
  const hiddenTransform = entry => isReadingPanel(entry)
    ? 'translateX(100%)'
    : `${entry.rest} translateY(18px) scale(.98)`;
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  let active;
  let animation;
  let closing;
  let instantDismiss = false;
  let dismissPending = false;
  let savedScroll;
  let savedBody;
  let savedRestoration;
  let restoreFrame;

  function lockPage() {
    savedScroll = { x: window.scrollX, y: window.scrollY };
    savedBody = ['position', 'top', 'left', 'width'].map(name => [name, document.body.style.getPropertyValue(name)]);
    const width = document.documentElement.clientWidth;
    root.classList.add('has-card-dialog');
    Object.assign(document.body.style, { position: 'fixed', top: `${-savedScroll.y}px`, left: `${-savedScroll.x}px`, width: `${width}px` });
  }

  function unlockPage() {
    for (const [name, value] of savedBody) {
      if (value) document.body.style.setProperty(name, value);
      else document.body.style.removeProperty(name);
    }
    const previousBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = 'auto';
    root.classList.remove('has-card-dialog');
    window.scrollTo(savedScroll.x, savedScroll.y);
    root.style.scrollBehavior = previousBehavior;
  }

  function show(entry, panel) {
    if (panel) {
      entry.dialog.dataset.presentation = 'panel';
      root.classList.add('has-reading-panel');
      entry.dialog.show();
      syncReadingPanelSize(entry.dialog);
    } else {
      delete entry.dialog.dataset.presentation;
      lockPage();
      entry.dialog.showModal();
    }
  }

  function finishClose(entry, { restoreFocus = true, keepPanel = false } = {}) {
    if (active !== entry) return;
    animation?.cancel();
    clearTimeout(entry.revealTimer);
    animation = undefined;
    const panel = isReadingPanel(entry);
    const focusTrigger = restoreFocus && (!panel || entry.dialog.contains(document.activeElement));
    const returnTarget = entry.trigger;
    entry.dialog.close();
    if (entry.id === 'origin-story') document.title = translations[normalizeLanguage(root.lang)].pageTitle;
    returnTarget.setAttribute('aria-expanded', 'false');
    if (panel) {
      delete entry.dialog.dataset.presentation;
      if (!keepPanel) root.classList.remove('has-reading-panel');
    } else unlockPage();
    active = undefined;
    closing = undefined;
    dismissPending = false;
    if (!restoreFocus) return;
    // Fragment restoration happens after popstate. Return focus on the next frame.
    restoreFrame = requestAnimationFrame(() => {
      if (active) return;
      history.scrollRestoration = savedRestoration;
      savedRestoration = undefined;
      if (focusTrigger) {
        const { top, bottom } = returnTarget.getBoundingClientRect();
        if (!panel && entry.resized && (top < 0 || bottom > window.innerHeight)) {
          returnTarget.scrollIntoView({ block: 'center', behavior: 'instant' });
        }
        returnTarget.focus({ preventScroll: true });
      }
    });
  }

  function open(entry, instant = false, historyMethod = 'pushState') {
    if (active) return;
    if (!historyMethod && details.has(entry.id)) {
      entry.trigger = entry.triggers.find(button => button.dataset.openCardDetail === history.state?.serialDialogPart) ?? entry.triggers[0];
    }
    const part = entry.trigger.dataset.openCardDetail;
    for (const section of entry.dialog.querySelectorAll('[data-detail-part]')) {
      section.hidden = Boolean(part) && section.dataset.detailPart !== part;
    }
    cancelAnimationFrame(restoreFrame);
    savedRestoration ??= history.state?.serialDialogRestoration ?? history.scrollRestoration;
    history.scrollRestoration = 'manual';
    active = entry;
    entry.resized = false;
    const panel = entry.dialog.classList.contains('reading-dialog') && wideScreen.matches;
    if (entry.id === 'origin-story') document.title = `${translations[normalizeLanguage(root.lang)].originLink} · SERIAL`;
    entry.dialog.dataset.state = 'opening';
    show(entry, panel);
    entry.surface = entry.dialog.querySelector('[data-dialog-surface]');
    entry.scroll = entry.dialog.querySelector('.dialog-scroll');
    entry.scroll.scrollTop = 0;
    entry.trigger.setAttribute('aria-expanded', 'true');
    if (historyMethod) {
      const homeUrl = historyMethod === 'replaceState' ? history.state?.serialDialogHome ?? location.href : location.href;
      history[historyMethod]({ ...history.state, serialDialog: entry.id, serialDialogPart: part, serialDialogRestoration: savedRestoration, serialDialogHome: homeUrl }, '', entry.url ?? homeUrl);
    }
    if (instant || preference.matches || !entry.surface.animate) {
      entry.dialog.dataset.state = 'open';
      return;
    }
    entry.revealTimer = setTimeout(() => {
      if (active === entry && entry.dialog.dataset.state === 'opening') entry.dialog.dataset.state = 'revealing';
    }, 120);
    animation = entry.surface.animate([
      { transform: hiddenTransform(entry), opacity: panel ? 1 : 0 },
      { transform: entry.rest || 'none', opacity: 1 },
    ], { duration: 380, easing: 'cubic-bezier(.32,.72,0,1)' });
    animation.finished.then(() => {
      clearTimeout(entry.revealTimer);
      if (active === entry && entry.dialog.dataset.state !== 'closing') entry.dialog.dataset.state = 'open';
    }).catch(() => {});
  }

  function close(entry, instant = false) {
    if (closing) return closing;
    if (active !== entry) return Promise.resolve();
    entry.dialog.dataset.state = 'closing';
    const panel = isReadingPanel(entry);
    if (panel) root.classList.remove('has-reading-panel');
    clearTimeout(entry.revealTimer);
    const { transform: from, opacity } = getComputedStyle(entry.surface);
    animation?.cancel();
    if (instant || preference.matches || !entry.surface.animate) {
      finishClose(entry);
      return Promise.resolve();
    }
    animation = entry.surface.animate([
      { transform: from, opacity },
      { transform: hiddenTransform(entry), opacity: panel ? opacity : 0 },
    ], { duration: panel ? 260 : 200, easing: panel ? 'cubic-bezier(.32,.72,0,1)' : 'cubic-bezier(.23,1,.32,1)', fill: 'forwards' });
    closing = animation.finished.catch(() => {}).then(() => finishClose(entry));
    return closing;
  }

  function dismiss(entry, instant) {
    if (active !== entry || closing || dismissPending) return;
    const state = history.state;
    if (state?.serialDialog === entry.id && history.length > 1 && window.navigation?.canGoBack !== false) {
      dismissPending = true;
      instantDismiss = instant;
      history.back();
      return;
    }
    if (state?.serialDialog === entry.id) {
      // A direct visit can start with a single history entry.
      const { serialDialogHome, ...homeState } = state;
      delete homeState.serialDialog;
      delete homeState.serialDialogPart;
      delete homeState.serialDialogRestoration;
      history.replaceState(homeState, '', serialDialogHome ?? location.href);
    }
    void close(entry, instant);
  }

  async function syncHistory() {
    dismissPending = false;
    const target = byId.get(history.state?.serialDialog);
    const instant = instantDismiss;
    instantDismiss = false;
    if (active && active !== target) await close(active, instant);
    const current = byId.get(history.state?.serialDialog);
    if (!active && current) open(current, true, null);
  }

  const plainClick = event => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  for (const entry of entries) {
    for (const trigger of entry.triggers || [entry.trigger]) {
      trigger.addEventListener('click', event => {
        if (!plainClick(event)) return;
        event.preventDefault();
        if (closing || dismissPending || (active && !isReadingPanel(active))) return;
        if (active === entry && entry.trigger === trigger) return dismiss(entry, false);
        const replacing = Boolean(active);
        const keepPanel = replacing && entry.dialog.classList.contains('reading-dialog') && wideScreen.matches;
        if (active) finishClose(active, { restoreFocus: false, keepPanel });
        entry.trigger = trigger;
        open(entry, keepPanel || event.detail === 0, replacing ? 'replaceState' : 'pushState');
      });
    }
    for (const closeButton of entry.dialog.querySelectorAll('[data-dialog-close]')) {
      closeButton.addEventListener('click', event => dismiss(entry, event.detail === 0));
    }
    entry.dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(entry, true); });
    entry.dialog.addEventListener('click', event => { if (event.target === entry.dialog) dismiss(entry, false); });
  }
  document.addEventListener('click', event => {
    if (!active || !isReadingPanel(active) || event.defaultPrevented || !plainClick(event)) return;
    const link = event.target.closest('a[href^="#"]');
    const target = link?.hash && document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    const homeUrl = new URL(history.state?.serialDialogHome ?? '/', location.href);
    const url = new URL(location.href);
    homeUrl.hash = url.hash = link.hash;
    history.replaceState({ ...history.state, serialDialogHome: homeUrl.href }, '', url);
    target.scrollIntoView();
  });
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.key !== 'Escape' || !active || !isReadingPanel(active)) return;
    event.preventDefault();
    dismiss(active, false);
  });
  wideScreen.addEventListener('change', () => {
    if (!active?.dialog.classList.contains('reading-dialog') || closing) return;
    const { dialog, scroll } = active;
    active.resized = true;
    const scrollTop = scroll.scrollTop;
    const focus = dialog.contains(document.activeElement) ? document.activeElement : null;
    animation?.cancel();
    clearTimeout(active.revealTimer);
    dialog.close();
    if (isReadingPanel(active)) root.classList.remove('has-reading-panel');
    else unlockPage();
    dialog.dataset.state = 'open';
    show(active, wideScreen.matches);
    focus?.focus({ preventScroll: true });
    scroll.scrollTop = scrollTop;
  });
  window.addEventListener('popstate', syncHistory);
  window.addEventListener('resize', () => {
    if (!active) return;
    if (isReadingPanel(active)) {
      if (wideScreen.matches) syncReadingPanelSize(active.dialog);
    } else document.body.style.width = `${root.clientWidth}px`;
  }, { passive: true });
  window.addEventListener('pagehide', () => { if (active) finishClose(active); });
  window.addEventListener('pageshow', () => { void syncHistory(); });
  preference.addEventListener('change', () => {
    if (preference.matches) animation?.finish();
  });
  const initial = byId.get(root.dataset.initialDialog);
  if (initial && !byId.has(history.state?.serialDialog)) {
    // Give a direct visit a home entry to dismiss into, without leaving the site.
    // Reloads retain the existing dialog entry instead of growing the history stack.
    const storyUrl = window.location.href;
    const homeUrl = new URL('/', storyUrl);
    homeUrl.search = window.location.search;
    homeUrl.hash = window.location.hash || 'about';
    history.replaceState(history.state, '', homeUrl);
    history.pushState({ ...history.state, serialDialog: initial.id, serialDialogHome: homeUrl.href }, '', storyUrl);
  }
  void syncHistory();
}
