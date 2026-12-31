'use client';

import * as React from 'react';
import { LiquidProgress as Base, type LiquidProgressProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidProgressProps };

/** Progress bar. Set your project's defaults before {...props}. */
export const LiquidProgress = React.forwardRef<HTMLElement, LiquidProgressProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidProgress.displayName = 'LiquidProgress';
