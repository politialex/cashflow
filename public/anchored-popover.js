const OFFSET = 8;
const MARGIN = 8;
export const DOCK_BELOW = 600;

const clamp = (value, min, max) => Math.max(min, Math.min(value, Math.max(min, max)));

export function placePopover(anchor, size, viewport, placement = 'bottom-start') {
  if (viewport.width < DOCK_BELOW) return { docked: true };
  let left;
  let top;
  if (placement === 'right-start') {
    left = anchor.right + OFFSET;
    if (left + size.width > viewport.width - MARGIN) left = anchor.left - OFFSET - size.width;
    top = anchor.top;
  } else {
    left = anchor.left;
    top = anchor.bottom + OFFSET;
    if (top + size.height > viewport.height - MARGIN) top = anchor.top - OFFSET - size.height;
  }
  return {
    left: clamp(left, MARGIN, viewport.width - size.width - MARGIN),
    top: clamp(top, MARGIN, viewport.height - size.height - MARGIN),
    docked: false,
  };
}

export function shouldCloseOnOutside({ dirty, locked }) {
  return !dirty && !locked;
}

export function validateScenarioName(value) {
  return String(value).trim() ? '' : 'Inserisci il nome dello scenario.';
}

export function describeRestore(fileName, nodeCount) {
  const nodes = nodeCount === 1 ? '1 nodo' : nodeCount + ' nodi';
  return `La board corrente sarà sostituita da «${fileName}» (${nodes}). Le modifiche non salvate in un backup andranno perse.`;
}

export function isCurrencyDirty(initial, current) {
  return initial.code !== current.code || (current.code !== 'EUR' && initial.rate !== current.rate);
}

// DOM controller: one anchored popover open at a time, manual light dismiss.
export function createPopoverController(doc = document, win = window) {
  let current = null;

  function position() {
    if (!current) return;
    const { popover, anchor, placement } = current;
    const anchorEl = typeof anchor === 'function' ? anchor() : anchor;
    const rect = anchorEl.getBoundingClientRect();
    popover.classList.remove('is-docked');
    const place = placePopover(rect, { width: popover.offsetWidth, height: popover.offsetHeight },
      { width: win.innerWidth, height: win.innerHeight }, placement);
    if (place.docked) {
      popover.classList.add('is-docked');
      popover.style.left = '';
      popover.style.top = '';
    } else {
      popover.style.left = place.left + 'px';
      popover.style.top = place.top + 'px';
    }
  }

  function close({ restoreFocus = true, force = false } = {}) {
    if (!current) return false;
    const entry = current;
    if (!force && entry.canClose && !entry.canClose()) return false;
    current = null;
    if (entry.popover.matches(':popover-open')) entry.popover.hidePopover();
    entry.trigger.setAttribute('aria-expanded', 'false');
    entry.onClose?.();
    if (restoreFocus) (entry.focusReturn ?? entry.trigger).focus({ preventScroll: true });
    return true;
  }

  function open(popover, options) {
    if (current) close({ restoreFocus: false, force: true });
    for (const other of doc.querySelectorAll('[popover]')) {
      if (other === popover || !other.matches(':popover-open')) continue;
      // Manual popovers own cleanup state: close them through their own close button.
      const closer = other.querySelector('[data-popover-close]');
      if (closer) closer.click();
      else other.hidePopover();
    }
    current = { popover, placement: 'bottom-start', ...options };
    current.trigger.setAttribute('aria-expanded', 'true');
    popover.showPopover();
    position();
    const first = options.focus ?? popover.querySelector('input:not([hidden]), select, textarea, button:not(.icon-button)');
    first?.focus({ preventScroll: true });
  }

  doc.addEventListener('pointerdown', (event) => {
    if (!current) return;
    const { popover, trigger } = current;
    if (popover.contains(event.target) || trigger.contains(event.target)) return;
    if (shouldCloseOnOutside({ dirty: current.isDirty?.() ?? false, locked: current.isLocked?.() ?? false })) {
      close({ restoreFocus: false });
    }
  }, true);
  doc.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !current) return;
    const active = doc.activeElement;
    const elsewhere = active?.closest?.('dialog[open], [popover]:popover-open');
    if (elsewhere && elsewhere !== current.popover) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  }, true);
  win.addEventListener('resize', position);

  return {
    open,
    close,
    position,
    isOpen: (popover) => current?.popover === popover,
    get current() { return current?.popover ?? null; },
  };
}
