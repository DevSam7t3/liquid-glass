'use client';

import * as React from 'react';
import { LiquidDial as Base, type LiquidDialProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidDialProps };

/** Rotary knob for an angle. Set your project's defaults before {...props}. */
export const LiquidDial = React.forwardRef<HTMLElement, LiquidDialProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidDial.displayName = 'LiquidDial';
