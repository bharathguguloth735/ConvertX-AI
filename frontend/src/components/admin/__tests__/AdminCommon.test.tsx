import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { formatBytes, DataCard, Table, Loading } from '../AdminCommon';

describe('AdminCommon UI Components', () => {
  describe('formatBytes helper', () => {
    it('formats bytes to KB correctly', () => {
      expect(formatBytes(1024)).toBe('1 KB');
      expect(formatBytes(500 * 1024)).toBe('500 KB');
    });

    it('formats bytes to MB correctly', () => {
      expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
      expect(formatBytes(10 * 1024 * 1024)).toBe('10.0 MB');
    });

    it('handles 0 and default parameters', () => {
      expect(formatBytes(0)).toBe('0 KB');
      expect(formatBytes()).toBe('0 KB');
    });
  });

  describe('DataCard component', () => {
    it('renders title and rows of metrics', () => {
      render(
        <DataCard
          title="Active Tool Metrics"
          rows={[
            ['PDF Compressor', 42],
            ['Image Resizer', 19],
          ]}
        />
      );

      expect(screen.getByText('Active Tool Metrics')).toBeInTheDocument();
      expect(screen.getByText('PDF Compressor')).toBeInTheDocument();
      expect(screen.getByText('42')).toBeInTheDocument();
      expect(screen.getByText('Image Resizer')).toBeInTheDocument();
      expect(screen.getByText('19')).toBeInTheDocument();
    });

    it('displays fallback when no rows are available', () => {
      render(<DataCard title="Empty Metric" rows={[]} />);
      expect(screen.getByText('No analytics data available yet')).toBeInTheDocument();
    });
  });

  describe('Table component', () => {
    it('renders table headers and children rows properly', () => {
      render(
        <Table headers={['Name', 'Email', 'Role']}>
          <tr>
            <td>John Doe</td>
            <td>john@example.com</td>
            <td>Admin</td>
          </tr>
        </Table>
      );

      expect(screen.getByText('Name')).toBeInTheDocument();
      expect(screen.getByText('Email')).toBeInTheDocument();
      expect(screen.getByText('Role')).toBeInTheDocument();
      expect(screen.getByText('John Doe')).toBeInTheDocument();
      expect(screen.getByText('john@example.com')).toBeInTheDocument();
      expect(screen.getByText('Admin')).toBeInTheDocument();
    });
  });

  describe('Loading component', () => {
    it('renders skeleton placeholders with animation', () => {
      const { container } = render(<Loading />);
      expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
    });
  });
});
