'use client';

import * as React from 'react';
import { LiquidCard as Base, type LiquidCardProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidCardProps };

/** Padded glass panel. Set your project's defaults before {...props}. */
export const LiquidCard = React.forwardRef<HTMLElement, LiquidCardProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidCard.displayName = 'LiquidCard';
