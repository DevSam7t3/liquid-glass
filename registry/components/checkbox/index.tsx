'use client';

import * as React from 'react';
import { LiquidCheckbox as Base, type LiquidCheckboxProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidCheckboxProps };

/** Checkbox with an optional label. Set your project's defaults before {...props}. */
export const LiquidCheckbox = React.forwardRef<HTMLElement, LiquidCheckboxProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidCheckbox.displayName = 'LiquidCheckbox';
