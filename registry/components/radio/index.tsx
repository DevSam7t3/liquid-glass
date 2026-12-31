'use client';

import * as React from 'react';
import { LiquidRadio as Base, type LiquidRadioProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidRadioProps };

/** Radio group. Set your project's defaults before {...props}. */
export const LiquidRadio = React.forwardRef<HTMLElement, LiquidRadioProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidRadio.displayName = 'LiquidRadio';
