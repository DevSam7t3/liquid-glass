'use client';

import * as React from 'react';
import { LiquidInput as Base, type LiquidInputProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidInputProps };

/** Single-line text field. Set your project's defaults before {...props}. */
export const LiquidInput = React.forwardRef<HTMLElement, LiquidInputProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidInput.displayName = 'LiquidInput';
