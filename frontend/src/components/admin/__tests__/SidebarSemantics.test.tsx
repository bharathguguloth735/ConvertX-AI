import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AdminSidebar } from '../AdminSidebar';
import AdminPage from '@/pages/AdminPage';
import { DashboardSidebar } from '@/pages/dashboard/DashboardSidebar';
import { DashboardLayout } from '@/pages/dashboard/DashboardLayout';
import { useAuthStore } from '@/store/authStore';

vi.mock('@/api/client', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: { items: [], unread_count: 0 } }),
    post: vi.fn().mockResolvedValue({ data: {} }),
  },
}));

describe('Semantic & Correlated Sidebar Navigation Architecture', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: {
        id: 'u_adm',
        email: 'admin@convertxai.local',
        username: 'Bharath',
        full_name: 'Guguloth Bharath',
        role: 'admin',
        plan: 'enterprise',
      } as any,
      isAuthenticated: true,
    });
  });

  it('renders AdminSidebar with semantic nav, grouped sections, list semantics, aria-current, and User Dashboard switcher', () => {
    const onSelectTab = vi.fn();
    const onExit = vi.fn();
    const { container } = render(
      <MemoryRouter>
        <AdminSidebar
          activeTab="credits"
          onSelectTab={onSelectTab}
          userName="Guguloth Bharath"
          onExit={onExit}
        />
      </MemoryRouter>
    );

    expect((container.firstElementChild as HTMLElement).className).toContain('w-72');
    expect(container.querySelector('.h-\\[68px\\]')).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Admin management navigation/i });
    expect(nav).toBeInTheDocument();

    for (const group of ['Analytics & Core', 'Users & Operations', 'Platform & AI', 'Security & Health']) {
      expect(screen.getByRole('heading', { name: group })).toBeInTheDocument();
    }

    expect(screen.getAllByRole('list').length).toBe(4);
    const activeBtn = screen.getByRole('button', { name: /Credit System/i });
    expect(activeBtn).toHaveAttribute('aria-current', 'page');
    expect(activeBtn.className).toContain('text-sm');
    expect(activeBtn.querySelector('.rounded-full')).toBeNull();

    const employeesFolderBtn = screen.getByRole('button', { name: /^Employees$/i });
    expect(employeesFolderBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /Employee Directory/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Create Employee/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Validate Employee ID/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ID Docs & Valid Dates/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Career Applications/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Recruitment/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /ID Docs & Valid Dates/i }));
    expect(onSelectTab).toHaveBeenCalledWith('employees-documents');
    fireEvent.click(screen.getByRole('button', { name: /Create Recruitment/i }));
    expect(onSelectTab).toHaveBeenCalledWith('employees-recruitments');

    fireEvent.click(employeesFolderBtn);
    expect(employeesFolderBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: /ID Docs & Valid Dates/i })).not.toBeInTheDocument();
    fireEvent.click(employeesFolderBtn);
    expect(employeesFolderBtn).toHaveAttribute('aria-expanded', 'true');

    const userDashLink = screen.getByRole('link', { name: /User Dashboard/i });
    expect(userDashLink).toHaveAttribute('href', '/dashboard');

    expect(screen.queryByText('Platform Admin')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Logout/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Security Center/i }));
    expect(onSelectTab).toHaveBeenCalledWith('security');
  });

  it('renders DashboardSidebar with clean grouped semantic sections, aria-current, and no footer profile strip', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/dashboard/workspace']}>
        <DashboardSidebar />
      </MemoryRouter>
    );

    expect((container.firstElementChild as HTMLElement).className).toContain('w-72');
    expect(container.querySelector('.h-\\[68px\\]')).toBeInTheDocument();
    expect(screen.getByText('Enterprise Panel')).toBeInTheDocument();
    expect(screen.queryByText('Workspace', { selector: 'span' })).not.toBeInTheDocument();

    for (const [plan, expectedLabel] of [
      ['student', 'Student Panel'],
      ['pro', 'Pro Panel'],
      ['business', 'Business Panel'],
      ['free', 'Free Panel'],
    ] as const) {
      act(() => {
        useAuthStore.setState((s) => ({
          user: s.user ? { ...s.user, plan } : s.user,
        }));
      });
      expect(screen.getByText(expectedLabel)).toBeInTheDocument();
    }

    const nav = screen.getByRole('navigation', { name: /Workspace navigation/i });
    expect(nav).toBeInTheDocument();

    for (const group of ['Workspace', 'Plan & Analytics', 'Preferences']) {
      expect(screen.getByRole('heading', { name: group })).toBeInTheDocument();
    }
    expect(screen.queryByRole('heading', { name: 'Administration' })).not.toBeInTheDocument();

    const activeLink = screen.getByRole('link', { name: /Team Workspace/i });
    expect(activeLink).toHaveAttribute('aria-current', 'page');
    expect(activeLink.className).toContain('text-sm');
    expect(activeLink.querySelector('.rounded-full')).toBeNull();

    expect(screen.queryByRole('link', { name: /Admin Panel/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/enterprise Plan/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Logout/i })).not.toBeInTheDocument();
  });

  it('renders DashboardLayout with edge-to-edge header crossing aligned with the w-72 sidebar and top-right Admin Panel button', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard/*" element={<DashboardLayout />} />
        </Routes>
      </MemoryRouter>
    );

    const sidebar = screen.getByRole('complementary', { name: /Workspace sidebar/i });
    expect(sidebar.className).toContain('w-72');
    expect(within(sidebar).queryByRole('link', { name: /Admin Panel/i })).not.toBeInTheDocument();

    const header = screen.getByRole('banner');
    expect(header.className).toContain('w-full');
    expect(header.className).toContain('h-[68px]');
    expect(screen.queryByText('SECURE WORKSPACE')).not.toBeInTheDocument();
    expect(within(header).getByRole('link', { name: /Admin Panel/i })).toHaveAttribute('href', '/admin');

    const main = screen.getByRole('main');
    expect(within(main).queryByRole('heading', { level: 1, name: 'Overview' })).not.toBeInTheDocument();

    const settingsBtn = document.getElementById('settings-btn');
    expect(settingsBtn).toBeInTheDocument();
    expect(settingsBtn?.className).toContain('h-11');
    expect(settingsBtn?.textContent).toContain('Guguloth Bharath');
    expect(settingsBtn?.textContent).toMatch(/enterprise Plan/i);
    expect(document.getElementById('notifications-btn')).toBeInTheDocument();

    const teamLink = within(sidebar).getByRole('link', { name: /Team Workspace/i });
    fireEvent.click(teamLink);
    expect(teamLink).toHaveAttribute('aria-current', 'page');
    expect(within(main).queryByRole('heading', { level: 1, name: 'Team Workspace' })).not.toBeInTheDocument();

    const filesLink = within(sidebar).getByRole('link', { name: /My Files/i });
    fireEvent.click(filesLink);
    expect(filesLink).toHaveAttribute('aria-current', 'page');
    expect(within(main).queryByRole('heading', { level: 1, name: 'My Files' })).not.toBeInTheDocument();
  });

  it('collapses DashboardLayout sidebar via hamburger into a symbol-only rail for all user subscription tiers', () => {
    for (const plan of ['free', 'student', 'pro', 'business', 'enterprise'] as const) {
      act(() => {
        useAuthStore.setState((s) => ({
          user: s.user ? { ...s.user, plan, role: plan === 'enterprise' ? 'admin' : 'user' } : s.user,
        }));
      });

      const { unmount } = render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard/*" element={<DashboardLayout />} />
          </Routes>
        </MemoryRouter>
      );

      const sidebar = screen.getByRole('complementary', { name: /Workspace sidebar/i });
      expect(sidebar.getAttribute('data-collapsed')).toBe('false');
      expect(sidebar.className).toContain('w-72');

      const collapseBtn = within(sidebar).getByTestId('sidebar-collapse-toggle');
      expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(collapseBtn);

      expect(sidebar.getAttribute('data-collapsed')).toBe('true');
      expect(sidebar.className).toContain('w-[72px]');
      expect(within(sidebar).queryByText('Team Workspace')).not.toBeInTheDocument();

      const symbolLink = within(sidebar).getByRole('link', { name: 'Team Workspace' });
      expect(symbolLink).toHaveAttribute('title', 'Team Workspace');
      expect(symbolLink.className).toContain('w-10');

      const expandBtn = within(sidebar).getByTestId('sidebar-collapse-toggle');
      expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(expandBtn);

      expect(sidebar.getAttribute('data-collapsed')).toBe('false');
      expect(sidebar.className).toContain('w-72');
      expect(within(sidebar).getByText('Team Workspace')).toBeInTheDocument();

      unmount();
    }
  });

  it('collapses AdminSidebar into a symbol-only rail with expandable Employees icons and User Dashboard link', () => {
    const onSelectTab = vi.fn();
    const onToggleCollapse = vi.fn();
    const { container } = render(
      <MemoryRouter>
        <AdminSidebar
          activeTab="overview"
          onSelectTab={onSelectTab}
          collapsed={true}
          onToggleCollapse={onToggleCollapse}
        />
      </MemoryRouter>
    );

    expect((container.firstElementChild as HTMLElement).className).toContain('w-[72px]');
    expect(screen.queryByText('Credit System')).not.toBeInTheDocument();
    expect(screen.queryByText('User Dashboard')).not.toBeInTheDocument();

    const expandBtn = screen.getByTestId('sidebar-collapse-toggle');
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandBtn);
    expect(onToggleCollapse).toHaveBeenCalledTimes(1);

    const creditsBtn = screen.getByRole('button', { name: 'Credit System' });
    expect(creditsBtn).toHaveAttribute('title', 'Credit System');
    fireEvent.click(creditsBtn);
    expect(onSelectTab).toHaveBeenCalledWith('credits');

    const employeesBtn = screen.getByRole('button', { name: 'Employees' });
    expect(employeesBtn).toHaveAttribute('aria-expanded', 'true');
    const recruitBtn = screen.getByRole('button', { name: 'Create Recruitment' });
    fireEvent.click(recruitBtn);
    expect(onSelectTab).toHaveBeenCalledWith('employees-recruitments');

    const userDashLink = screen.getByRole('link', { name: 'User Dashboard' });
    expect(userDashLink).toHaveAttribute('href', '/dashboard');
    expect(userDashLink).toHaveAttribute('title', 'User Dashboard');
  });

  it('auto-expands on PC cursor hover toward collapsed hamburger logo and collapses on mouse leave', () => {
    vi.useFakeTimers();
    const originalInnerWidth = window.innerWidth;
    window.innerWidth = 1280;

    try {
      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard/*" element={<DashboardLayout />} />
          </Routes>
        </MemoryRouter>
      );

      const sidebar = screen.getByRole('complementary', { name: /Workspace sidebar/i });
      fireEvent.click(within(sidebar).getByTestId('sidebar-collapse-toggle'));
      expect(sidebar.getAttribute('data-collapsed')).toBe('true');
      expect(within(sidebar).queryByText('Team Workspace')).not.toBeInTheDocument();

      // Hovering cursor onto the hamburger logo automatically reveals labels while keeping pinned rail compact
      const collapsedHamburger = within(sidebar).getByTestId('sidebar-collapse-toggle');
      fireEvent.mouseEnter(collapsedHamburger);
      expect(sidebar.getAttribute('data-hover-expanded')).toBe('true');
      expect(within(sidebar).getByText('Team Workspace')).toBeInTheDocument();

      // Leaving sidebar automatically collapses back to symbols after grace delay
      fireEvent.mouseLeave(sidebar);
      act(() => {
        vi.advanceTimersByTime(160);
      });
      expect(sidebar.getAttribute('data-hover-expanded')).toBe('false');
      expect(within(sidebar).queryByText('Team Workspace')).not.toBeInTheDocument();

      // Hovering again then clicking the hamburger pins the full sidebar open
      fireEvent.mouseEnter(within(sidebar).getByTestId('sidebar-collapse-toggle'));
      expect(sidebar.getAttribute('data-hover-expanded')).toBe('true');
      fireEvent.click(within(sidebar).getByTestId('sidebar-collapse-toggle'));
      expect(sidebar.getAttribute('data-collapsed')).toBe('false');
      expect(sidebar.getAttribute('data-hover-expanded')).toBe('false');
      expect(sidebar.className).toContain('w-72');
    } finally {
      window.innerWidth = originalInnerWidth;
      vi.useRealTimers();
    }
  });

  it('renders persistent Gmail symbol rail on mobile with touch tap and swipe drawer controls', () => {
    const originalInnerWidth = window.innerWidth;
    window.innerWidth = 375;

    try {
      render(
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard/*" element={<DashboardLayout />} />
          </Routes>
        </MemoryRouter>
      );

      const sidebar = screen.getByRole('complementary', { name: /Workspace sidebar/i });
      expect(sidebar.getAttribute('data-collapsed')).toBe('true');
      expect(sidebar.className).toContain('w-[60px]');
      expect(within(sidebar).queryByText('Team Workspace')).not.toBeInTheDocument();

      // Touching hamburger button opens mobile drawer with full labels
      const mobileRailHamburger = within(sidebar).getByTestId('sidebar-collapse-toggle');
      expect(mobileRailHamburger.className).toContain('touch-manipulation');
      fireEvent.click(mobileRailHamburger);

      const drawer = screen.getByRole('dialog', { name: /Workspace navigation drawer/i });
      expect(within(drawer).getByText('Team Workspace')).toBeInTheDocument();

      // Tapping hamburger inside drawer collapses back to symbol rail
      fireEvent.click(within(drawer).getByTestId('mobile-drawer-collapse-toggle'));
      expect(screen.queryByRole('dialog', { name: /Workspace navigation drawer/i })).not.toBeInTheDocument();

      // Swiping right opens the drawer and swiping left closes back to symbol rail
      fireEvent.touchStart(sidebar, { touches: [{ clientX: 12, clientY: 120 }] });
      fireEvent.touchEnd(sidebar, { changedTouches: [{ clientX: 84, clientY: 124 }] });
      expect(screen.getByRole('dialog', { name: /Workspace navigation drawer/i })).toBeInTheDocument();

      const openDrawerWrapper = screen.getByRole('dialog', { name: /Workspace navigation drawer/i }).parentElement!;
      fireEvent.touchStart(openDrawerWrapper, { touches: [{ clientX: 160, clientY: 120 }] });
      fireEvent.touchEnd(openDrawerWrapper, { changedTouches: [{ clientX: 70, clientY: 122 }] });
      expect(screen.queryByRole('dialog', { name: /Workspace navigation drawer/i })).not.toBeInTheDocument();
    } finally {
      window.innerWidth = originalInnerWidth;
    }
  });

  it('constrains AdminPage and DashboardLayout scroll containers with min-h-0, touch-pan-y, and mobile bottom-nav clearance', () => {
    const dashRender = render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard/*" element={<DashboardLayout />} />
        </Routes>
      </MemoryRouter>
    );

    const dashMain = screen.getByRole('main');
    expect(dashMain.className).toContain('min-h-0');
    expect(dashMain.className).toContain('overflow-y-auto');
    expect(dashMain.className).toContain('touch-pan-y');
    expect(dashMain.className).toContain('pb-24');
    expect(dashMain.parentElement?.className).toContain('min-h-0');
    dashRender.unmount();

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/admin']}>
          <AdminPage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    const adminMain = screen.getByRole('main');
    expect(adminMain.className).toContain('min-h-0');
    expect(adminMain.className).toContain('overflow-y-auto');
    expect(adminMain.className).toContain('touch-pan-y');
    expect(adminMain.parentElement?.className).toContain('min-h-0');
  });
});
