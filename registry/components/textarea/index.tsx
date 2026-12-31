'use client';

import * as React from 'react';
import { LiquidTextarea as Base, type LiquidTextareaProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidTextareaProps };

/** Multi-line text field that grows. Set your project's defaults before {...props}. */
export const LiquidTextarea = React.forwardRef<HTMLElement, LiquidTextareaProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidTextarea.displayName = 'LiquidTextarea';
