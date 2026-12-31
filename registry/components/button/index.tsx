'use client';

import * as React from 'react';
import { LiquidButton as Base, type LiquidButtonProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidButtonProps };

/** Button with press and hover springs. Set your project's defaults before {...props}. */
export const LiquidButton = React.forwardRef<HTMLButtonElement, LiquidButtonProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidButton.displayName = 'LiquidButton';
