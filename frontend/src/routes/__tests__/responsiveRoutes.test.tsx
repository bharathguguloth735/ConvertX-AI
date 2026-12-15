import { describe, it, expect, beforeEach } from 'vitest';
import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { routesConfig } from '../routesConfig';
import { ResponsiveBottomNav } from '@/components/ResponsiveBottomNav';
import { useAuthStore } from '@/store/authStore';

const getRedirectTarget = (element: unknown) => {
  return (element as ReactElement<{ to?: string }>)?.props?.to;
};

describe('Consolidated Mobile Routes & Responsive Navigation', () => {
  beforeEach(() => {
    useAuthStore.getState().logout();
  });

  it('consolidates /m to home page /', () => {
    const route = routesConfig.find((r) => r.path === '/m');
    expect(route).toBeDefined();
    expect(getRedirectTarget(route?.element)).toBe('/');
  });

  it('consolidates /m/files to /dashboard/files', () => {
    const route = routesConfig.find((r) => r.path === '/m/files');
    expect(route).toBeDefined();
    expect(getRedirectTarget(route?.element)).toBe('/dashboard/files');
  });

  it('consolidates /m/profile to /dashboard/settings', () => {
    const route = routesConfig.find((r) => r.path === '/m/profile');
    expect(route).toBeDefined();
    expect(getRedirectTarget(route?.element)).toBe('/dashboard/settings');
  });

  it('consolidates /m/subscription to /pricing', () => {
    const route = routesConfig.find((r) => r.path === '/m/subscription');
    expect(route).toBeDefined();
    expect(getRedirectTarget(route?.element)).toBe('/pricing');
  });

  it('consolidates /m/ai-chat to /tools/ai/ask', () => {
    const route = routesConfig.find((r) => r.path === '/m/ai-chat');
    expect(route).toBeDefined();
    expect(getRedirectTarget(route?.element)).toBe('/tools/ai/ask');
  });

  it('consolidates /m/tools to /tools', () => {
    const route = routesConfig.find((r) => r.path === '/m/tools');
    expect(route).toBeDefined();
    expect(getRedirectTarget(route?.element)).toBe('/tools');
  });

  it('consolidates /m/audio to /tools/audio/merge', () => {
    const route = routesConfig.find((r) => r.path === '/m/audio');
    expect(route).toBeDefined();
    expect(getRedirectTarget(route?.element)).toBe('/tools/audio/merge');
  });

  it('provides a direct canonical route for /tools/ai/ask used by mobile AI Chat nav', () => {
    const route = routesConfig.find((r) => r.path === '/tools/ai/ask');
    expect(route).toBeDefined();
  });

  it('renders ResponsiveBottomNav with canonical tabs and center upload button', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );

    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Tools')).toBeInTheDocument();
    expect(screen.getByLabelText('Upload and Scan Files')).toBeInTheDocument();
    expect(screen.getByText('Profile')).toBeInTheDocument();
    expect(screen.getByText('Profile').closest('a')).toHaveAttribute('href', '/dashboard/settings');
    expect(screen.getByText('AI Chat')).toBeInTheDocument();
  });

  it('highlights the active tab based on current pathname', () => {
    render(
      <MemoryRouter initialEntries={['/tools']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );

    const toolsLink = screen.getByText('Tools').closest('a');
    expect(toolsLink).toHaveClass('text-slate-900');
  });

  it('does not render ResponsiveBottomNav on admin routes', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/admin/users']}>
        <ResponsiveBottomNav />
      </MemoryRouter>
    );

    expect(container.querySelector('#responsive-bottom-nav')).toBeNull();
  });
});
