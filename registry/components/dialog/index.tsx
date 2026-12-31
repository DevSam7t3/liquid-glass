'use client';

import * as React from 'react';
import { LiquidDialog as Base, type LiquidDialogProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidDialogProps };

/** Modal dialog. Set your project's defaults before {...props}. */
export const LiquidDialog = React.forwardRef<HTMLElement, LiquidDialogProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidDialog.displayName = 'LiquidDialog';
