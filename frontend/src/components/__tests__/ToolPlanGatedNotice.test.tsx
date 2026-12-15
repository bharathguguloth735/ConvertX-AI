import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToolPlanGatedNotice } from '../ToolPlanGatedNotice';

const renderWithRouter = (ui: React.ReactElement) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

describe('ToolPlanGatedNotice', () => {
  it('should render tool name and required plan in heading', () => {
    renderWithRouter(<ToolPlanGatedNotice toolName="AI Analyzer" requiredPlan="pro" />);
    expect(screen.getByText(/AI Analyzer is Exclusive to/)).toBeInTheDocument();
  });

  it('should show Pro plan details by default', () => {
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="pro" />);
    expect(screen.getByText(/Requires Paid \(Pro\) Plan/)).toBeInTheDocument();
    expect(screen.getByText('Upgrade to Pro')).toBeInTheDocument();
  });

  it('should show Student plan details', () => {
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="student" />);
    expect(screen.getByText(/Requires Student Plan/)).toBeInTheDocument();
    expect(screen.getByText('Verify Student ID or Upgrade')).toBeInTheDocument();
  });

  it('should show Enterprise plan details', () => {
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="enterprise" />);
    expect(screen.getByText(/Requires Enterprise Plan/)).toBeInTheDocument();
    expect(screen.getByText('Upgrade to Enterprise')).toBeInTheDocument();
  });

  it('should display the user current plan and friendly upgrade copy', () => {
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="pro" userPlan="free" />);
    expect(screen.getByText('free')).toBeInTheDocument();
    expect(screen.getByText(/Unlock full access to Tool with an active/)).toBeInTheDocument();
    expect(screen.queryByText(/Platform administrators/i)).not.toBeInTheDocument();
  });

  it('should show admin override panel when isAdmin is true', () => {
    const bypass = vi.fn();
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="pro" isAdmin onAdminBypass={bypass} />);
    expect(screen.getByText('Administrator Plan Gating Preview')).toBeInTheDocument();
    expect(screen.getByText(/Bypass & Use Tool/)).toBeInTheDocument();
  });

  it('should call onAdminBypass when bypass button is clicked', () => {
    const bypass = vi.fn();
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="pro" isAdmin onAdminBypass={bypass} />);
    fireEvent.click(screen.getByText(/Bypass & Use Tool/));
    expect(bypass).toHaveBeenCalledOnce();
  });

  it('should render "Browse 50+ Free Tools" link', () => {
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="pro" />);
    expect(screen.getByText('Browse 50+ Free Tools')).toBeInTheDocument();
  });

  it('should render Back to Tools button', () => {
    renderWithRouter(<ToolPlanGatedNotice toolName="Tool" requiredPlan="pro" />);
    expect(screen.getByText('Back to Tools')).toBeInTheDocument();
  });
});
