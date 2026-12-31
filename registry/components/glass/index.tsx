'use client';

import * as React from 'react';
import { LiquidGlass as Base, type LiquidGlassProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidGlassProps };

/** Glass surface for any content. Set your project's defaults before {...props}. */
export const LiquidGlass = React.forwardRef<HTMLElement, LiquidGlassProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidGlass.displayName = 'LiquidGlass';
