import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RequireAuth, RequireAdmin, PageLoader, PDFConvertWrapper } from '../guards';
import { useAuthStore } from '@/store/authStore';

describe('Route Guards & Loaders', () => {
  beforeEach(() => {
    useAuthStore.setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
    });
  });

  describe('PageLoader', () => {
    it('renders the branded workspace skeleton loader', () => {
      render(<PageLoader />);
      expect(screen.getByRole('status', { name: /loading convertx ai workspace/i })).toBeInTheDocument();
    });
  });

  describe('RequireAuth', () => {
    it('redirects to /login if user is unauthenticated', () => {
      render(
        <MemoryRouter initialEntries={['/protected']}>
          <Routes>
            <Route path="/login" element={<div>Login Page Mock</div>} />
            <Route
              path="/protected"
              element={
                <RequireAuth>
                  <div>Secret Content</div>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText('Login Page Mock')).toBeInTheDocument();
      expect(screen.queryByText('Secret Content')).not.toBeInTheDocument();
    });

    it('renders children if user is authenticated', () => {
      useAuthStore.setState({
        user: {
          id: '1',
          email: 'test@example.com',
          username: 'tester',
          role: 'user',
          plan: 'pro',
          is_active: true,
          is_email_verified: true,
          storage_used_bytes: 0,
          ai_requests_used: 0,
          conversions_used: 0,
        },
        accessToken: 'test-jwt',
        refreshToken: 'refresh-jwt',
        isAuthenticated: true,
      });

      render(
        <MemoryRouter initialEntries={['/protected']}>
          <Routes>
            <Route
              path="/protected"
              element={
                <RequireAuth>
                  <div>Secret Content</div>
                </RequireAuth>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText('Secret Content')).toBeInTheDocument();
    });
  });

  describe('RequireAdmin', () => {
    it('redirects to /admin/login if user is unauthenticated', () => {
      render(
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/admin/login" element={<div>Admin Login Mock</div>} />
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <div>Admin Secret</div>
                </RequireAdmin>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText('Admin Login Mock')).toBeInTheDocument();
      expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
    });

    it('redirects non-admin authenticated users to /dashboard', () => {
      useAuthStore.setState({
        user: {
          id: '1',
          email: 'user@example.com',
          username: 'regular_user',
          role: 'user',
          plan: 'free',
          is_active: true,
          is_email_verified: true,
          storage_used_bytes: 0,
          ai_requests_used: 0,
          conversions_used: 0,
        },
        accessToken: 'test-jwt',
        refreshToken: 'refresh-jwt',
        isAuthenticated: true,
      });

      render(
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route path="/dashboard" element={<div>Dashboard Mock</div>} />
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <div>Admin Secret</div>
                </RequireAdmin>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText('Dashboard Mock')).toBeInTheDocument();
      expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
    });

    it('renders admin content when authenticated as admin', () => {
      useAuthStore.setState({
        user: {
          id: '2',
          email: 'admin@example.com',
          username: 'admin_user',
          role: 'admin',
          plan: 'enterprise',
          is_active: true,
          is_email_verified: true,
          storage_used_bytes: 0,
          ai_requests_used: 0,
          conversions_used: 0,
        },
        accessToken: 'admin-jwt',
        refreshToken: 'refresh-jwt',
        isAuthenticated: true,
      });

      render(
        <MemoryRouter initialEntries={['/admin']}>
          <Routes>
            <Route
              path="/admin"
              element={
                <RequireAdmin>
                  <div>Admin Secret</div>
                </RequireAdmin>
              }
            />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByText('Admin Secret')).toBeInTheDocument();
    });
  });

  describe('PDFConvertWrapper', () => {
    it('passes ?op= query param or defaults to to_docx', () => {
      const DummyTool: React.FC<{ operation: string }> = ({ operation }) => <div>Op:{operation}</div>;

      render(
        <MemoryRouter initialEntries={['/tools/pdf/convert?op=word_to_pdf']}>
          <PDFConvertWrapper toolComponent={DummyTool} />
        </MemoryRouter>
      );
      expect(screen.getByText('Op:word_to_pdf')).toBeInTheDocument();

      render(
        <MemoryRouter initialEntries={['/tools/pdf/convert']}>
          <PDFConvertWrapper toolComponent={DummyTool} />
        </MemoryRouter>
      );
      expect(screen.getByText('Op:to_docx')).toBeInTheDocument();
    });
  });
});
