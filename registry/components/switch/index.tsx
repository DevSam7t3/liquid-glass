'use client';

import * as React from 'react';
import { LiquidSwitch as Base, type LiquidSwitchProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidSwitchProps };

/** On/off switch. Set your project's defaults before {...props}. */
export const LiquidSwitch = React.forwardRef<HTMLElement, LiquidSwitchProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidSwitch.displayName = 'LiquidSwitch';
