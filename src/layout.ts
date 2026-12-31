/** Surfaces and navigation: card, dialog, tabs and navbar. */
import { createAnimator } from './animate.js';
import { makeCleanupTracker } from './components.js';
import { ControlHandle, markDisabled, setAttrs } from './control.js';
import { createLiquidGlass, resolveEl } from './core.js';
import { EventEmitter } from './emitter.js';
import { nextFilterId } from './filter.js';
import { Spring } from './spring.js';
import type {
  LiquidCardOptions,
  LiquidDialogEventMap,
  LiquidDialogHandle,
  LiquidDialogOptions,
  LiquidGlassHandle,
  LiquidNavbarEventMap,
  LiquidNavbarHandle,
  LiquidNavbarOptions,
  LiquidTabItem,
  LiquidTabsEventMap,
  LiquidTabsHandle,
  LiquidTabsOptions,
} from './types.js';

// ─── Card ────────────────────────────────────────────────────────────────────

/** Padded, rounded glass panel around existing content. */
export function createLiquidCard(
  target: string | Element,
  options: LiquidCardOptions = {},
): LiquidGlassHandle {
  const el = resolveEl(target);
  el.classList.add('lg-card');
  const handle = createLiquidGlass(el, { bezelWidth: 24, glassThickness: 90, ...options });
  handle.on('destroy', () => el.classList.remove('lg-card'));
  return handle;
}

// ─── Dialog ──────────────────────────────────────────────────────────────────

class LiquidDialogHandleImpl
  extends EventEmitter<LiquidDialogEventMap>
  implements LiquidDialogHandle
{
  constructor(
    readonly element: HTMLDialogElement,
    private readonly _open: () => void,
    private readonly _close: (value?: string) => void,
    private readonly _cleanup: () => void,
  ) {
    super();
  }
  get isOpen(): boolean {
    return this.element.open;
  }
  open(): this {
    this._open();
    return this;
  }
  close(returnValue?: string): this {
    this._close(returnValue);
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Modal glass dialog on a native `<dialog>`, so the browser handles the focus trap, Escape,
 * the inert page and returning focus.
 */
export function createLiquidDialog(
  target: string | Element,
  options: LiquidDialogOptions = {},
): LiquidDialogHandle {
  const el = resolveEl(target);
  if (!(el instanceof HTMLDialogElement))
    throw new Error('Liquid Glass: createLiquidDialog needs a <dialog> element');
  const { closeOnBackdrop = true, ariaLabel, ...glassOpts } = options;

  const position = el.style.position;
  el.classList.add('lg-dialog');
  const restoreAttrs = setAttrs(el, { 'aria-label': ariaLabel });
  const glass = createLiquidGlass(el, { bezelWidth: 26, glassThickness: 100, ...glassOpts });
  // A closed dialog computes to static in some browsers, and the core would pin it to relative.
  el.style.position = position;

  const sp = new Spring(1, 420, 30);
  const anim = createAnimator([sp], (dt) => {
    const v = sp.update(dt);
    el.style.transform = `scale(${0.92 + 0.08 * v})`;
  });

  const ev = makeCleanupTracker();
  const handle = new LiquidDialogHandleImpl(
    el,
    () => {
      if (el.open) return;
      el.showModal();
      glass.refresh(); // it had no size while closed
      sp.value = 0;
      sp.setTarget(1);
      anim.kick();
      handle._emit('open');
    },
    (value) => {
      if (el.open) el.close(value);
    },
    () => {
      anim.stop();
      ev.runAll();
      if (el.open) el.close();
      glass.destroy();
      el.classList.remove('lg-dialog');
      el.style.transform = '';
      restoreAttrs();
    },
  );

  // Covers every way to close: Escape, close(), and <form method="dialog">.
  ev.add(el, 'close', () => handle._emit('close', { returnValue: el.returnValue }));
  let pressedOutside = false;
  const isOutside = (e: Event) => {
    const { clientX: x, clientY: y } = e as MouseEvent;
    const r = el.getBoundingClientRect();
    return e.target === el && (x < r.left || x > r.right || y < r.top || y > r.bottom);
  };
  ev.add(el, 'pointerdown', (e) => {
    pressedOutside = isOutside(e);
  });
  // Both ends must be outside, so selecting text and letting go outside keeps it open.
  ev.add(el, 'click', (e) => {
    if (closeOnBackdrop && pressedOutside && isOutside(e)) el.close();
    pressedOutside = false;
  });
  return handle;
}

// ─── Sliding indicator (tabs, navbar) ────────────────────────────────────────

/** Glass pill that springs to whichever child it is told to follow. */
function createIndicator(host: HTMLElement, glassOptions: object) {
  const pill = document.createElement('div');
  pill.className = 'lg-indicator';
  pill.setAttribute('aria-hidden', 'true');
  host.insertBefore(pill, host.firstChild);
  const glass = createLiquidGlass(pill, {
    bezelWidth: 12,
    glassThickness: 40,
    blur: 0.2,
    ...glassOptions,
    backdrop: null, // it sits on the bar, which a backdrop would hide
  });
  const sp = { x: new Spring(0, 420, 32), w: new Spring(0, 420, 36) };
  let current: HTMLElement | null = null;
  const anim = createAnimator(Object.values(sp), (dt) => {
    pill.style.transform = `translateX(${sp.x.update(dt)}px)`;
    pill.style.width = `${Math.max(0, sp.w.update(dt))}px`;
  });

  function moveTo(target: HTMLElement | null, jump = false) {
    const first = current === null;
    current = target;
    pill.style.opacity = target ? '1' : '0';
    if (!target) return;
    pill.style.top = `${target.offsetTop}px`;
    pill.style.height = `${target.offsetHeight}px`;
    sp.x.setTarget(target.offsetLeft);
    sp.w.setTarget(target.offsetWidth);
    if (first || jump) {
      sp.x.value = sp.x.target;
      sp.w.value = sp.w.target;
    }
    anim.kick();
  }

  // Fonts and layout change the size of items after the first measurement.
  const ro =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => current && moveTo(current, true));
  ro?.observe(host);

  return {
    moveTo,
    destroy() {
      ro?.disconnect();
      anim.stop();
      glass.destroy();
      pill.remove();
    },
  };
}

// ─── Tabs ────────────────────────────────────────────────────────────────────

class LiquidTabsHandleImpl extends ControlHandle<LiquidTabsEventMap> implements LiquidTabsHandle {
  constructor(
    readonly element: Element,
    private readonly _get: () => string,
    private readonly _set: (v: string) => void,
    private readonly _cleanup: () => void,
  ) {
    super();
  }
  get value(): string {
    return this._get();
  }
  set value(v: string) {
    this._set(v);
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/** Tabs, or a segmented control when the items have no panels. */
export function createLiquidTabs(
  target: string | Element,
  options: LiquidTabsOptions,
): LiquidTabsHandle {
  const el = resolveEl(target) as HTMLElement;
  const { items, value: initial, disabled = false, ariaLabel, ...glassOpts } = options;
  if (!items?.length) throw new Error('Liquid Glass: createLiquidTabs needs at least one item');

  el.classList.add('lg-tabs');
  const restoreAttrs = setAttrs(el, { role: 'tablist', 'aria-label': ariaLabel });
  const id = nextFilterId('lg-tabs');
  const restorePanels: Array<() => void> = [];
  const ev = makeCleanupTracker();

  const entries = items.map((item: LiquidTabItem, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = `${id}-tab-${i}`;
    tab.className = 'lg-tab';
    tab.setAttribute('role', 'tab');
    tab.textContent = item.label;
    el.appendChild(tab);
    const panel = item.panel ? (resolveEl(item.panel) as HTMLElement) : null;
    if (panel) {
      const wasHidden = panel.hidden;
      const panelId = panel.id || `${id}-panel-${i}`;
      const restore = setAttrs(panel, {
        id: panelId,
        role: 'tabpanel',
        'aria-labelledby': tab.id,
        tabindex: '0',
      });
      restorePanels.push(() => {
        restore();
        panel.hidden = wasHidden;
      });
      tab.setAttribute('aria-controls', panelId);
    }
    ev.add(tab, 'click', () => select(i, true));
    return { tab, panel, value: item.value };
  });

  const indexOf = (v: string | undefined) => entries.findIndex((e) => e.value === v);
  let active = Math.max(0, indexOf(initial));

  const glass = createLiquidGlass(el, { bezelWidth: 14, glassThickness: 50, ...glassOpts });
  const indicator = createIndicator(el, {});

  function sync(jump: boolean) {
    entries.forEach(({ tab, panel }, i) => {
      tab.setAttribute('aria-selected', String(i === active));
      tab.tabIndex = i === active ? 0 : -1;
      if (panel) panel.hidden = i !== active;
    });
    indicator.moveTo(entries[active].tab, jump);
  }

  function select(i: number, emit: boolean) {
    if (i < 0 || i === active) return;
    active = i;
    sync(false);
    if (emit) handle._emit('change', { value: entries[i].value, element: el });
  }

  const handle = new LiquidTabsHandleImpl(
    el,
    () => entries[active].value,
    (v) => select(indexOf(v), false),
    () => {
      ev.runAll();
      indicator.destroy();
      glass.destroy();
      entries.forEach(({ tab }) => tab.remove());
      restorePanels.forEach((fn) => fn());
      el.classList.remove('lg-tabs', 'lg-disabled');
      restoreAttrs();
    },
  );

  ev.add(el, 'keydown', (e) => {
    const last = entries.length - 1;
    const targets: Record<string, number> = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    };
    const next = targets[(e as KeyboardEvent).key];
    if (next === undefined || handle.disabled) return;
    e.preventDefault();
    select(next, true);
    entries[next].tab.focus();
  });

  handle._bindDisabled((v) => {
    markDisabled(el, null, v);
    entries.forEach(({ tab }) => (tab.disabled = v));
  }, disabled);

  sync(true);
  return handle;
}

// ─── Navbar ──────────────────────────────────────────────────────────────────

class LiquidNavbarHandleImpl
  extends EventEmitter<LiquidNavbarEventMap>
  implements LiquidNavbarHandle
{
  constructor(
    readonly element: Element,
    private readonly _setActive: (link: string | Element | null) => void,
    private readonly _cleanup: () => void,
  ) {
    super();
  }
  setActive(link: string | Element | null): this {
    this._setActive(link);
    return this;
  }
  destroy(): void {
    this._cleanup();
    this._emit('destroy');
  }
}

/**
 * Glass bar around existing links. A pill marks the link with `aria-current` and follows the
 * pointer and keyboard focus.
 */
export function createLiquidNavbar(
  target: string | Element,
  options: LiquidNavbarOptions = {},
): LiquidNavbarHandle {
  const el = resolveEl(target) as HTMLElement;
  const { links = 'a, button', sticky = false, ariaLabel, ...glassOpts } = options;

  el.classList.add('lg-navbar');
  el.classList.toggle('lg-navbar-sticky', sticky);
  const restoreAttrs = setAttrs(el, {
    role: el.tagName === 'NAV' ? null : 'navigation',
    'aria-label': ariaLabel,
  });
  const glass = createLiquidGlass(el, { bezelWidth: 16, glassThickness: 60, ...glassOpts });
  const indicator = createIndicator(el, {});

  const linkOf = (node: EventTarget | null) => {
    const link = node instanceof Element ? node.closest<HTMLElement>(links) : null;
    return link && el.contains(link) && link !== el ? link : null;
  };
  const currentLink = () =>
    Array.from(el.querySelectorAll<HTMLElement>(links)).find((l) => {
      const v = l.getAttribute('aria-current');
      return v !== null && v !== 'false';
    }) ?? null;
  const rest = () => indicator.moveTo(currentLink());

  const ev = makeCleanupTracker();
  ev.add(el, 'pointerover', (e) => {
    const link = linkOf(e.target);
    if (link) indicator.moveTo(link);
  });
  ev.add(el, 'pointerleave', rest);
  ev.add(el, 'focusin', (e) => {
    const link = linkOf(e.target);
    if (link) indicator.moveTo(link);
  });
  ev.add(el, 'focusout', rest);
  ev.add(el, 'click', (e) => {
    const link = linkOf(e.target);
    if (link) handle._emit('navigate', { link, event: e as MouseEvent });
  });

  // Routers move aria-current themselves.
  const observer = new MutationObserver(rest);
  observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });

  const handle = new LiquidNavbarHandleImpl(
    el,
    (link) => {
      const next = link === null ? null : resolveEl(link);
      currentLink()?.removeAttribute('aria-current');
      next?.setAttribute('aria-current', 'page');
      rest();
    },
    () => {
      observer.disconnect();
      ev.runAll();
      indicator.destroy();
      glass.destroy();
      el.classList.remove('lg-navbar', 'lg-navbar-sticky');
      restoreAttrs();
    },
  );

  indicator.moveTo(currentLink(), true);
  return handle;
}
