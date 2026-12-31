import { useEffect, useLayoutEffect, useReducer, useRef, type RefObject } from 'react';

/** useLayoutEffect warns during server rendering, where effects never run anyway. */
export const useIsoLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export interface AnyLiquidHandle {
  destroy(): void;
}

let lastIdentity = 0;
const identities = new WeakMap<object, number>();

/** Stable key for an options object. Functions, elements and refs compare by identity. */
function keyOf(options: object): string {
  return JSON.stringify(options, (_k, v) => {
    const byIdentity =
      typeof v === 'function' ||
      (typeof Element !== 'undefined' && v instanceof Element) ||
      (v !== null && typeof v === 'object' && 'current' in v);
    if (!byIdentity) return v;
    if (!identities.has(v)) identities.set(v, ++lastIdentity);
    return `id:${identities.get(v)}`;
  });
}

/** `backdrop` may be a ref. Refs are attached by the time effects run. */
function withBackdrop<O extends object>(options: O): O {
  const { backdrop } = options as { backdrop?: unknown };
  if (!backdrop || typeof backdrop !== 'object' || !('current' in backdrop)) return options;
  return { ...options, backdrop: backdrop.current };
}

export interface UseLiquidConfig<H extends AnyLiquidHandle, O extends object, V> {
  create: (el: HTMLElement, options: O) => H;
  /** Options that rebuild the component when they change. */
  options: O;
  /** Subscribe to the handle. `notify` must be called after every user-driven change. */
  bind?: (handle: H, notify: () => void) => void;
  /** How to read and write the live value, for components that have one. */
  value?: {
    controlled: V | undefined;
    initial: V;
    get: (handle: H) => V;
    set: (handle: H, v: V) => void;
    /** Adds the starting value to the options. */
    option: (v: V) => Partial<O>;
  };
  disabled?: boolean;
  handleRef?: RefObject<H | null> | ((handle: H | null) => void);
}

/**
 * Creates the vanilla component after mount, keeps it in sync with props and destroys it on
 * unmount. When structural options change it is rebuilt with its current value.
 */
export function useLiquid<H extends AnyLiquidHandle, O extends object, V = never>(
  cfg: UseLiquidConfig<H, O, V>,
): RefObject<HTMLElement | null> {
  const host = useRef<HTMLElement | null>(null);
  const handle = useRef<H | null>(null);
  const kept = useRef<{ value: V } | null>(null);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const latest = useRef(cfg);
  latest.current = cfg;

  useIsoLayoutEffect(() => {
    if (!host.current) return;
    const { create, options, bind, value, handleRef, disabled } = latest.current;
    const start = value && (value.controlled ?? kept.current?.value ?? value.initial);
    const h = create(host.current, {
      ...withBackdrop(options),
      ...(value ? value.option(start as V) : null),
      ...(disabled ? { disabled } : null),
    });
    handle.current = h;
    // Re-render after user input, so a controlled value the parent did not accept is put back.
    bind?.(h, () => {
      if (latest.current.value?.controlled !== undefined) rerender();
    });
    if (typeof handleRef === 'function') handleRef(h);
    else if (handleRef) (handleRef as { current: H | null }).current = h;
    return () => {
      if (value) kept.current = { value: value.get(h) };
      if (typeof handleRef === 'function') handleRef(null);
      else if (handleRef) (handleRef as { current: H | null }).current = null;
      handle.current = null;
      h.destroy();
    };
  }, [keyOf(cfg.options)]);

  // Runs after every render on purpose: cheap comparisons, and it covers rejected changes.
  useIsoLayoutEffect(() => {
    const h = handle.current as (H & { disabled?: boolean }) | null;
    if (!h) return;
    const { value, disabled } = latest.current;
    if (value && value.controlled !== undefined && value.get(h) !== value.controlled)
      value.set(h, value.controlled);
    if ('disabled' in h && h.disabled !== !!disabled) h.disabled = !!disabled;
  });

  return host;
}
