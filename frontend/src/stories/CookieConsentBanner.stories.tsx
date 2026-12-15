import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { CookieConsentBanner } from '../components/CookieConsentBanner';

const meta: Meta<typeof CookieConsentBanner> = {
  title: 'Components/CookieConsentBanner',
  component: CookieConsentBanner,
  tags: ['autodocs'],
  decorators: [
    (Story) => {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('convertxai_cookie_consent');
      }
      return (
        <MemoryRouter>
          <div className="min-h-[260px] w-full relative">
            <Story />
          </div>
        </MemoryRouter>
      );
    },
  ],
  parameters: {
    docs: {
      description: {
        component:
          'GDPR/CCPA compliant cookie consent banner with accept/decline actions and granular analytics toggle persisted in localStorage.',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof CookieConsentBanner>;

/** Default cookie consent banner (clears prior consent so banner appears). */
export const Default: Story = {};
