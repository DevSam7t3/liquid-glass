'use client';

import * as React from 'react';
import { LiquidFileUpload as Base, type LiquidFileUploadProps } from '@avenra/liquid-glass/react';
import '@avenra/liquid-glass/styles';

export type { LiquidFileUploadProps };

/** Drop zone for files. Set your project's defaults before {...props}. */
export const LiquidFileUpload = React.forwardRef<HTMLElement, LiquidFileUploadProps>(
  (props, ref) => <Base ref={ref} {...props} />,
);

LiquidFileUpload.displayName = 'LiquidFileUpload';
