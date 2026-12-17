import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { Navbar } from '../Navbar';
import { OfflineBanner } from '../OfflineBanner';
import { useNetworkStore } from '@/store/networkStore';

const { mockAuthState } = vi.hoisted(() => ({
  mockAuthState: {
    isAuthenticated: false,
    user: null as { id: string; role?: string } | null,
    logout: vi.fn(),
  },
}));

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : key),
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
  initReactI18next: { type: '3rdParty', init: vi.fn() },
}));

vi.mock('@/i18n/config', () => ({
  default: {
    use: vi.fn().mockReturnThis(),
    init: vi.fn().mockReturnThis(),
    changeLanguage: vi.fn(),
  },
  changeLanguage: vi.fn(),
}));

// Mock the auth store with mutable state for unauthenticated & authenticated navbar tests
vi.mock('@/store/authStore', () => ({
  useAuthStore: () => mockAuthState,
}));

// Mock framer-motion with a stable component reference so React state updates preserve DOM nodes
vi.mock('framer-motion', () => {
  const MockMotion = ({ children, initial: _i, animate: _a, exit: _e, transition: _t, ...rest }: any) => (
    <div {...rest}>{children}</div>
  );
  return {
    motion: new Proxy({}, { get: () => MockMotion }),
    AnimatePresence: ({ children }: any) => <>{children}</>,
  };
});

describe('Navbar Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.isAuthenticated = false;
    mockAuthState.user = null;
  });

  it('renders the ConvertXAI brand/logo', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const logoImg = screen.getByAltText(/convertxai logo/i);
    expect(logoImg).toBeInTheDocument();
    expect(screen.getByText(/convertx/i)).toBeInTheDocument();
    expect(screen.getByText('AI')).toBeInTheDocument();
  });

  it('renders navigation links (checks for nav element)', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const navElement = screen.getByRole('navigation');
    expect(navElement).toBeInTheDocument();
    expect(screen.getByText('Home')).toBeInTheDocument();
    expect(screen.getByText('Convert to PDF')).toBeInTheDocument();
    expect(screen.getByText('Convert from PDF')).toBeInTheDocument();
    expect(screen.getByText('PDF Studio')).toBeInTheDocument();
  });

  it('shows Sign In button when user is not authenticated', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const signInButton = screen.getByRole('link', { name: /sign in|login/i });
    expect(signInButton).toBeInTheDocument();
    expect(signInButton).toHaveAttribute('href', '/login');
  });

  it('shows Sign Up / Get Started button when not authenticated', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const signUpButton = screen.getByRole('link', { name: /sign up|get started/i });
    expect(signUpButton).toBeInTheDocument();
    expect(signUpButton).toHaveAttribute('href', '/register');
  });

  it('the brand/logo links to home (/)', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const brandLink = screen.getByRole('link', { name: /convertxai/i });
    expect(brandLink).toBeInTheDocument();
    expect(brandLink).toHaveAttribute('href', '/');
  });

  it('spans full width edge-to-edge with enlarged header height and CTA buttons', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const navElement = screen.getByRole('navigation');
    expect(navElement.className).toContain('h-[58px]');
    expect(navElement.className).toContain('lg:h-[64px]');

    const innerBar = navElement.firstElementChild as HTMLElement;
    expect(innerBar.className).toContain('w-full');
    expect(innerBar.className).toContain('px-3');
    expect(innerBar.className).toContain('xl:gap-6');
    expect(innerBar.className).not.toContain('max-w-7xl');

    const homeLink = screen.getByRole('link', { name: 'Home' });
    expect(homeLink.className).toContain('whitespace-nowrap');
    expect(homeLink.parentElement?.className).toContain('lg:pl-2');
    expect(homeLink.parentElement?.className).toContain('xl:pl-8');
    for (const id of [
      'convert-to-pdf-menu-trigger',
      'convert-from-pdf-menu-trigger',
      'pdf-tools-menu-trigger',
      'image-tools-menu-trigger',
    ]) {
      const trigger = document.getElementById(id) as HTMLElement;
      expect(trigger.className).toContain('whitespace-nowrap');
      expect(trigger.className).toContain('shrink-0');
      expect(trigger.querySelector('svg.shrink-0')).toBeInTheDocument();
    }

    const signInButton = screen.getByRole('link', { name: /sign in|login/i });
    const signUpButton = screen.getByRole('link', { name: /sign up|get started/i });
    expect(signInButton.className).toContain('lg:min-h-[40px]');
    expect(signUpButton.className).toContain('lg:min-h-[40px]');
  });

  it('colors only the Logout symbol on hover without filling the box when authenticated', () => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.user = { id: 'u_1' };

    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const logoutBtn = screen.getByRole('button', { name: /logout/i });
    expect(logoutBtn.className).toContain('border');
    expect(logoutBtn.className).toContain('hover:text-brand-600');
    expect(logoutBtn.className).toContain('dark:hover:text-brand-400');
    expect(logoutBtn.className).not.toContain('hover:bg-');

    fireEvent.click(logoutBtn);
    expect(mockAuthState.logout).toHaveBeenCalledTimes(1);
  });

  it('shows Admin Panel links in desktop navbar and mobile drawer only when authenticated as admin', () => {
    mockAuthState.isAuthenticated = true;
    mockAuthState.user = { id: 'u_std', role: 'user' };

    const { rerender } = render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    expect(document.getElementById('navbar-admin-link')).not.toBeInTheDocument();

    mockAuthState.user = { id: 'u_adm', role: 'admin' };
    rerender(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const desktopAdminLink = document.getElementById('navbar-admin-link') as HTMLElement;
    expect(desktopAdminLink).toBeInTheDocument();
    expect(desktopAdminLink).toHaveAttribute('href', '/admin');

    const menuBtn = document.getElementById('mobile-menu-btn') as HTMLElement;
    fireEvent.click(menuBtn);
    const mobileAdminLink = document.getElementById('mobile-drawer-admin-link') as HTMLElement;
    expect(mobileAdminLink).toBeInTheDocument();
    expect(mobileAdminLink).toHaveAttribute('href', '/admin');
  });

  it('centers the Image Studio mega-menu in the viewport so it never clips off the left edge', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const trigger = document.getElementById('image-tools-menu-trigger') as HTMLElement;
    fireEvent.click(trigger);

    const heading = screen.getByRole('heading', { name: 'ConvertX Image Studio' });
    const portal = heading.closest('[data-dropdown-portal="true"]') as HTMLElement;
    expect(portal).toBeInTheDocument();
    expect(portal.style.left).toBe('0px');
    expect(portal.style.right).toBe('0px');
    expect(portal.style.justifyContent).toBe('center');

    const card = heading.closest('.w-\\[920px\\]') as HTMLElement;
    expect(card).toBeInTheDocument();
    expect(card.className).toContain('max-w-full');
  });

  it('portals the mobile hamburger drawer outside the clipped nav header and toggles cleanly', () => {
    render(
      <BrowserRouter>
        <Navbar />
      </BrowserRouter>
    );

    const navElement = screen.getByRole('navigation');
    const menuBtn = document.getElementById('mobile-menu-btn') as HTMLElement;
    expect(menuBtn).toBeInTheDocument();
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation Menu/i })).not.toBeInTheDocument();

    fireEvent.click(menuBtn);

    expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
    const drawer = screen.getByRole('dialog', { name: /Mobile Navigation Menu/i });
    expect(drawer).toBeInTheDocument();
    // Crucial: must render outside <nav> (h-[72px] + overflow-x: hidden) so it is never clipped invisible
    expect(navElement.contains(drawer)).toBe(false);
    expect(drawer.style.top).toBe('64px');
    expect(drawer.className).toContain('bg-white');
    expect(drawer.className).toContain('pb-4');
    expect(drawer.className).not.toContain('bg-white/98');
    expect(drawer.className).not.toContain('pb-24');

    // Expand an accordion inside the mobile drawer
    const convertToToggle = screen.getByRole('button', { name: /Toggle Convert to PDF options/i });
    fireEvent.click(convertToToggle);
    expect(convertToToggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Word to PDF/i })).toBeInTheDocument();

    // Escape closes the mobile drawer
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation Menu/i })).not.toBeInTheDocument();
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false');

    // Clicking menuBtn again opens, and clicking backdrop scrim closes
    fireEvent.click(menuBtn);
    expect(screen.getByRole('dialog', { name: /Mobile Navigation Menu/i })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mobile-drawer-backdrop'));
    expect(screen.queryByRole('dialog', { name: /Mobile Navigation Menu/i })).not.toBeInTheDocument();
  });

  it('offsets top position and mobile drawer below an active OfflineBanner instead of overlapping it', () => {
    vi.useFakeTimers();
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const h = this.tagName === 'ASIDE' ? 46 : 0;
      return {
        width: 390,
        height: h,
        top: 0,
        left: 0,
        bottom: h,
        right: 390,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

    const conn = new EventTarget() as EventTarget & { effectiveType: string };
    conn.effectiveType = '2g';
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    Object.defineProperty(navigator, 'connection', { value: conn, configurable: true });

    try {
      useNetworkStore.setState({ status: 'low', dismissedStatus: null, bannerHeight: 0 });
      render(
        <BrowserRouter>
          <OfflineBanner />
          <Navbar />
        </BrowserRouter>
      );

      const navElement = screen.getByRole('navigation');
      expect(navElement.style.top).toBe('46px');

      const menuBtn = document.getElementById('mobile-menu-btn') as HTMLElement;
      fireEvent.click(menuBtn);
      const drawer = screen.getByRole('dialog', { name: /Mobile Navigation Menu/i });
      expect(drawer.style.top).toBe('110px');

      fireEvent.click(screen.getByRole('button', { name: /dismiss low network banner/i }));
      expect(navElement.style.top).toBe('');
      expect(drawer.style.top).toBe('64px');
    } finally {
      cleanup();
      rectSpy.mockRestore();
      useNetworkStore.setState({ status: 'online', dismissedStatus: null, bannerHeight: 0 });
      vi.useRealTimers();
    }
  });
});
