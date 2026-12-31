'use client';

import * as React from 'react';
import { LiquidTabs as Base, type LiquidTabsProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidTabsProps };

/** Tabs or a segmented control. Set your project's defaults before {...props}. */
export const LiquidTabs = React.forwardRef<HTMLElement, LiquidTabsProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidTabs.displayName = 'LiquidTabs';
