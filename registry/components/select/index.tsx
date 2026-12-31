'use client';

import * as React from 'react';
import { LiquidSelect as Base, type LiquidSelectProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidSelectProps };

/** Dropdown. Set your project's defaults before {...props}. */
export const LiquidSelect = React.forwardRef<HTMLElement, LiquidSelectProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidSelect.displayName = 'LiquidSelect';
