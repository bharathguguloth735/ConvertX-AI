import type { Meta, StoryObj } from '@storybook/react';
import { CameraScannerOverlay } from '../components/common/CameraScannerOverlay';
import type { QuadCorners } from '../utils/documentScanner';

const meta: Meta<typeof CameraScannerOverlay> = {
  title: 'Components/CameraScannerOverlay',
  component: CameraScannerOverlay,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <div className="relative w-[360px] h-[480px] bg-slate-900 rounded-2xl overflow-hidden">
        <Story />
      </div>
    ),
  ],
  parameters: {
    docs: {
      description: {
        component:
          'Live SVG quadrilateral boundary overlay and steadiness guidance ring rendered over camera capture video.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CameraScannerOverlay>;

const ALIGNED_CORNERS: QuadCorners = [
  { x: 0.14, y: 0.16 },
  { x: 0.86, y: 0.15 },
  { x: 0.88, y: 0.85 },
  { x: 0.12, y: 0.84 },
];

export const AlignedAndAutoLocking: Story = {
  args: {
    detection: {
      detected: true,
      confidence: 0.96,
      corners: ALIGNED_CORNERS,
      bounds: { x: 0.12, y: 0.15, width: 0.76, height: 0.7 },
      areaRatio: 0.53,
      skewDeg: 1.2,
      alignmentIssue: 'none',
      guidanceText: 'Hold steady',
    },
    corners: ALIGNED_CORNERS,
    videoSize: { width: 360, height: 480 },
    isSteady: true,
    stabilityProgress: 0.72,
    autoCaptureEnabled: true,
    autoAlignEnabled: true,
  },
};

export const SearchingForDocument: Story = {
  args: {
    detection: {
      detected: false,
      confidence: 0.1,
      corners: null,
      bounds: null,
      areaRatio: 0,
      skewDeg: 0,
      alignmentIssue: 'not_found',
      guidanceText: 'Place document inside frame',
    },
    corners: null,
    videoSize: { width: 360, height: 480 },
    isSteady: false,
    stabilityProgress: 0,
    autoCaptureEnabled: true,
    autoAlignEnabled: true,
  },
};
