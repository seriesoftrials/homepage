export function mountReadingPanelResize(root) {
  let drag;

  function updateWidth(handle, preferredWidth) {
    const min = Number(handle.getAttribute('aria-valuemin'));
    const max = Number(handle.getAttribute('aria-valuemax'));
    const width = Math.round(Math.min(max, Math.max(min, preferredWidth)));
    root.style.setProperty('--reading-preferred-width', `${width}px`);
    handle.setAttribute('aria-valuenow', width);
  }

  for (const handle of document.querySelectorAll('[data-reading-resize]')) {
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || !event.isPrimary || drag) return;
      event.preventDefault();
      drag = { pointerId: event.pointerId, x: event.clientX, width: handle.parentElement.offsetWidth };
      handle.setPointerCapture(event.pointerId);
      root.classList.add('is-resizing-reading-panel');
    });
    handle.addEventListener('pointermove', event => {
      if (drag?.pointerId !== event.pointerId) return;
      updateWidth(handle, drag.width + drag.x - event.clientX);
    });
    handle.addEventListener('lostpointercapture', event => {
      if (drag?.pointerId !== event.pointerId) return;
      drag = undefined;
      root.classList.remove('is-resizing-reading-panel');
    });
    handle.addEventListener('keydown', event => {
      const width = Number(handle.getAttribute('aria-valuenow'));
      let nextWidth;
      switch (event.key) {
        case 'ArrowLeft': nextWidth = width + 16; break;
        case 'ArrowRight': nextWidth = width - 16; break;
        case 'Home': nextWidth = Number(handle.getAttribute('aria-valuemin')); break;
        case 'End': nextWidth = Number(handle.getAttribute('aria-valuemax')); break;
        default: return;
      }
      event.preventDefault();
      updateWidth(handle, nextWidth);
    });
  }

  return function syncReadingPanelSize(dialog) {
    const handle = dialog.querySelector('[data-reading-resize]');
    const styles = getComputedStyle(root);
    const min = parseFloat(styles.getPropertyValue('--reading-min-width'));
    const max = parseFloat(styles.getPropertyValue('--reading-max-width'));
    const pageMin = parseFloat(styles.getPropertyValue('--reading-page-min-width'));
    const available = Math.min(max, root.clientWidth - pageMin);
    root.style.setProperty('--reading-available-width', `${available}px`);
    handle.setAttribute('aria-valuemin', min);
    handle.setAttribute('aria-valuemax', available);
    handle.setAttribute('aria-valuenow', dialog.offsetWidth);
  };
}
