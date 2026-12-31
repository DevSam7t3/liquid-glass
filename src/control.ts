import { EventEmitter } from './emitter.js';

/** Base for handles of components that can be disabled. */
export class ControlHandle<T> extends EventEmitter<T> {
  private _isDisabled = false;
  private _applyDisabled: ((v: boolean) => void) | null = null;

  get disabled(): boolean {
    return this._isDisabled;
  }
  set disabled(v: boolean) {
    this._isDisabled = !!v;
    this._applyDisabled?.(this._isDisabled);
  }
  /** @internal */ _bindDisabled(apply: (v: boolean) => void, initial: boolean): void {
    this._applyDisabled = apply;
    if (initial) this.disabled = true;
  }
}

/** Set attributes and return a function that puts the previous values back. */
export function setAttrs(
  el: Element,
  attrs: Record<string, string | null | undefined>,
): () => void {
  const previous = Object.keys(attrs).map((k) => [k, el.getAttribute(k)] as const);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  return () =>
    previous.forEach(([k, v]) => (v === null ? el.removeAttribute(k) : el.setAttribute(k, v)));
}

/** Reflect the disabled state on a component's host element. */
export function markDisabled(el: Element, focusable: Element | null, v: boolean): void {
  el.classList.toggle('lg-disabled', v);
  const target = focusable ?? el;
  if (v) target.setAttribute('aria-disabled', 'true');
  else target.removeAttribute('aria-disabled');
  if (focusable) focusable.setAttribute('tabindex', v ? '-1' : '0');
}

/** Run `fn` after the form that owns `field` has been reset. */
export function onFormReset(
  field: { readonly form: HTMLFormElement | null },
  fn: () => void,
): () => void {
  let active = true;
  const listener = (e: Event) => {
    if (e.target !== field.form) return;
    // The browser resets its own fields after this event has been dispatched.
    setTimeout(() => {
      if (active && !e.defaultPrevented) fn();
    });
  };
  document.addEventListener('reset', listener);
  return () => {
    active = false;
    document.removeEventListener('reset', listener);
  };
}

export interface FormProxy {
  sync(value: string, checked?: boolean): void;
  setDisabled(v: boolean): void;
  destroy(): void;
}

/**
 * An invisible native input that lets a custom control take part in form submission,
 * `required` validation and form reset. Returns null when none of that was asked for.
 */
export function createFormProxy(cfg: {
  host: Element;
  type: 'checkbox' | 'text';
  name?: string;
  required?: boolean;
  /** Receives focus when the browser reports a validation error. */
  focus: () => void;
  onReset: () => void;
}): FormProxy | null {
  if (!cfg.name && !cfg.required) return null;
  const input = document.createElement('input');
  input.type = cfg.type;
  input.className = 'lg-form-proxy';
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  if (cfg.name) input.name = cfg.name;
  input.required = !!cfg.required;
  input.autocomplete = 'off';
  input.addEventListener('focus', cfg.focus);
  // A sibling, because focusable elements inside a switch or slider confuse screen readers.
  if (cfg.host.parentNode) cfg.host.after(input);
  else cfg.host.appendChild(input);
  const offReset = onFormReset(input, cfg.onReset);
  return {
    sync(value, checked) {
      input.value = value;
      if (checked !== undefined) input.checked = checked;
    },
    setDisabled(v) {
      input.disabled = v;
    },
    destroy() {
      offReset();
      input.remove();
    },
  };
}
