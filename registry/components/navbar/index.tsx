'use client';

import * as React from 'react';
import { LiquidNavbar as Base, type LiquidNavbarProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidNavbarProps };

/** Navigation bar with a moving pill. Set your project's defaults before {...props}. */
export const LiquidNavbar = React.forwardRef<HTMLElement, LiquidNavbarProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidNavbar.displayName = 'LiquidNavbar';
