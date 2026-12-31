'use client';

import * as React from 'react';
import { LiquidCursor as Base, type LiquidCursorProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidCursorProps };

/** Glass orb that replaces the mouse cursor. Set your project's defaults before {...props}. */
export const LiquidCursor = React.forwardRef<HTMLElement, LiquidCursorProps>((props, ref) => (
  <Base ref={ref} {...props} />
));

LiquidCursor.displayName = 'LiquidCursor';
