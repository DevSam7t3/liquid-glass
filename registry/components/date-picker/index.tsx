'use client';

import * as React from 'react';
import { LiquidDatePicker as Base, type LiquidDatePickerProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidDatePickerProps };

/** Date field with a calendar. Set your project's defaults before {...props}. */
export const LiquidDatePicker = React.forwardRef<HTMLElement, LiquidDatePickerProps>(
  (props, ref) => <Base ref={ref} {...props} />,
);

LiquidDatePicker.displayName = 'LiquidDatePicker';
