import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToolMaintenanceNotice } from '../ToolMaintenanceNotice';

const renderWithRouter = (ui: React.ReactElement) =>
  render(<MemoryRouter>{ui}</MemoryRouter>);

describe('ToolMaintenanceNotice', () => {
  it('should render the tool name in the heading', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="PDF Merge" />);
    expect(screen.getByText('PDF Merge is Under Maintenance')).toBeInTheDocument();
  });

  it('should show the default reason when none is provided', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="OCR" />);
    expect(screen.getByText(/scheduled calibration/i)).toBeInTheDocument();
  });

  it('should show a custom reason when provided', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="OCR" reason="Server upgrade in progress" />);
    expect(screen.getByText('Server upgrade in progress')).toBeInTheDocument();
  });

  it('should show default ETA of ~30 minutes', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="Compress" />);
    expect(screen.getByText(/~30 minutes/)).toBeInTheDocument();
  });

  it('should show custom ETA when provided', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="Compress" eta="~2 hours" />);
    expect(screen.getByText(/~2 hours/)).toBeInTheDocument();
  });

  it('should render "Tool Maintenance Work" badge', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="Merge" />);
    expect(screen.getByText('Tool Maintenance Work')).toBeInTheDocument();
  });

  it('should render alternative tool links', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="Merge" />);
    expect(screen.getByText('PDF & Document Tools')).toBeInTheDocument();
    expect(screen.getByText('AI Intelligence Suite')).toBeInTheDocument();
  });

  it('should render Back to Tools button', () => {
    renderWithRouter(<ToolMaintenanceNotice toolName="Test" />);
    expect(screen.getByText('Back to Tools')).toBeInTheDocument();
  });
});
