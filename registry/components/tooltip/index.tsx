'use client';

import * as React from 'react';
import { LiquidTooltip as Base, type LiquidTooltipProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidTooltipProps };

/** Hint on hover and focus. Set your project's defaults before {...props}. */
export const LiquidTooltip = React.forwardRef<HTMLElement, LiquidTooltipProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidTooltip.displayName = 'LiquidTooltip';
