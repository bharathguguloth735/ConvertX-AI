import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { MaintenanceScreen } from '../MaintenanceScreen';
import { useMaintenanceStore } from '@/store/maintenanceStore';
import { useAuthStore } from '@/store/authStore';

describe('MaintenanceScreen component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders maintenance work summary, timer labels, and regret notice', () => {
    useMaintenanceStore.setState({
      maintenanceMode: true,
      summary: 'Upgrading database storage and AI clusters',
      etaMinutes: 60,
      estimatedEnd: new Date(Date.now() + 3600000).toISOString(),
      apologyMessage: 'We sincerely regret any inconvenience caused.',
    });

    render(
      <BrowserRouter>
        <MaintenanceScreen />
      </BrowserRouter>
    );

    expect(screen.getByText(/Upgrading ConvertX/i)).toBeInTheDocument();
    expect(screen.getByText(/Upgrading database storage and AI clusters/i)).toBeInTheDocument();
    expect(screen.getByText(/We sincerely regret any inconvenience caused/i)).toBeInTheDocument();
    expect(screen.getByText(/Scheduled Platform Maintenance In Progress/i)).toBeInTheDocument();
    expect(screen.getByText('Hours')).toBeInTheDocument();
    expect(screen.getByText('Minutes')).toBeInTheDocument();
    expect(screen.getByText('Seconds')).toBeInTheDocument();
  });

  it('displays administrator session notification when logged in as admin', () => {
    useAuthStore.setState({
      user: {
        id: 'admin-1',
        email: 'admin@convertxai.com',
        username: 'admin',
        role: 'admin',
        plan: 'enterprise',
      } as any,
    });

    useMaintenanceStore.setState({
      maintenanceMode: true,
    });

    render(
      <BrowserRouter>
        <MaintenanceScreen />
      </BrowserRouter>
    );

    expect(screen.getByText(/Administrator Session Detected/i)).toBeInTheDocument();
    expect(screen.getByText(/Open Admin Control Center/i)).toBeInTheDocument();
  });

  it('renders Admin Login button and opens Admin Access Gateway modal for unauthenticated visitors', async () => {
    useAuthStore.setState({ user: null });
    useMaintenanceStore.setState({ maintenanceMode: true });

    render(
      <BrowserRouter>
        <MaintenanceScreen />
      </BrowserRouter>
    );

    const adminButtons = screen.getAllByText(/Admin Login/i);
    expect(adminButtons.length).toBeGreaterThan(0);

    // Open modal
    adminButtons[0].click();

    expect(await screen.findByText(/Admin Access Gateway/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/admin@convertxai.com/i)).toBeInTheDocument();
    expect(screen.getByText(/Unlock & Enter Admin Panel/i)).toBeInTheDocument();
  });
});
