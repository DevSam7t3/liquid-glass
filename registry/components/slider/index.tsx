'use client';

import * as React from 'react';
import { LiquidSlider as Base, type LiquidSliderProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidSliderProps };

/** Range slider. Set your project's defaults before {...props}. */
export const LiquidSlider = React.forwardRef<HTMLElement, LiquidSliderProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidSlider.displayName = 'LiquidSlider';
