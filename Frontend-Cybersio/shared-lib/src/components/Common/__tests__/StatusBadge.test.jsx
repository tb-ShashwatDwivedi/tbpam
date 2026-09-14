import React from 'react';
import { render, screen } from '@testing-library/react';
import StatusBadge from '../StatusBadge';

describe('StatusBadge', () => {
  const defaultProps = {
    status: 'Test Status'
  };

  describe('variant prop', () => {
    it('renders with default variant when not specified', () => {
      render(<StatusBadge {...defaultProps} />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('bg-gray-100', 'text-gray-800');
    });

    it('renders with success variant', () => {
      render(<StatusBadge {...defaultProps} variant="success" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('bg-green-100', 'text-green-800');
    });

    it('renders with warning variant', () => {
      render(<StatusBadge {...defaultProps} variant="warning" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('bg-yellow-100', 'text-yellow-800');
    });

    it('renders with error variant', () => {
      render(<StatusBadge {...defaultProps} variant="error" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('bg-red-100', 'text-red-800');
    });

    it('renders with info variant', () => {
      render(<StatusBadge {...defaultProps} variant="info" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('bg-blue-100', 'text-blue-800');
    });

    it('renders with custom variant', () => {
      render(<StatusBadge {...defaultProps} variant="custom" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('bg-gray-100', 'text-gray-800');
    });
  });

  describe('status-based variant detection', () => {
    it('detects success variant for "up to date" status', () => {
      render(<StatusBadge status="System is up to date" />);
      
      const badge = screen.getByText('System is up to date');
      expect(badge).toHaveClass('bg-green-100', 'text-green-800');
    });

    it('detects success variant for "completed" status', () => {
      render(<StatusBadge status="Task completed" />);
      
      const badge = screen.getByText('Task completed');
      expect(badge).toHaveClass('bg-green-100', 'text-green-800');
    });

    it('detects success variant for "online" status', () => {
      render(<StatusBadge status="Server online" />);
      
      const badge = screen.getByText('Server online');
      expect(badge).toHaveClass('bg-green-100', 'text-green-800');
    });

    it('detects warning variant for "pending" status', () => {
      render(<StatusBadge status="Request pending" />);
      
      const badge = screen.getByText('Request pending');
      expect(badge).toHaveClass('bg-yellow-100', 'text-yellow-800');
    });

    it('detects warning variant for "progress" status', () => {
      render(<StatusBadge status="In progress" />);
      
      const badge = screen.getByText('In progress');
      expect(badge).toHaveClass('bg-yellow-100', 'text-yellow-800');
    });

    it('detects error variant for "failed" status', () => {
      render(<StatusBadge status="Operation failed" />);
      
      const badge = screen.getByText('Operation failed');
      expect(badge).toHaveClass('bg-red-100', 'text-red-800');
    });

    it('detects error variant for "error" status', () => {
      render(<StatusBadge status="System error" />);
      
      const badge = screen.getByText('System error');
      expect(badge).toHaveClass('bg-red-100', 'text-red-800');
    });

    it('detects error variant for "offline" status', () => {
      render(<StatusBadge status="Service offline" />);
      
      const badge = screen.getByText('Service offline');
      expect(badge).toHaveClass('bg-red-100', 'text-red-800');
    });

    it('detects error variant for "critical" status', () => {
      render(<StatusBadge status="Critical alert" />);
      
      const badge = screen.getByText('Critical alert');
      expect(badge).toHaveClass('bg-red-100', 'text-red-800');
    });

    it('detects error variant for "high" status', () => {
      render(<StatusBadge status="High priority" />);
      
      const badge = screen.getByText('High priority');
      expect(badge).toHaveClass('bg-red-100', 'text-red-800');
    });

    it('detects default variant for unknown status', () => {
      render(<StatusBadge status="Unknown status" />);
      
      const badge = screen.getByText('Unknown status');
      expect(badge).toHaveClass('bg-gray-100', 'text-gray-800');
    });

    it('handles case-insensitive status matching', () => {
      render(<StatusBadge status="UP TO DATE" />);
      
      const badge = screen.getByText('UP TO DATE');
      expect(badge).toHaveClass('bg-green-100', 'text-green-800');
    });

    it('handles partial status matching', () => {
      render(<StatusBadge status="System is currently online and running" />);
      
      const badge = screen.getByText('System is currently online and running');
      expect(badge).toHaveClass('bg-green-100', 'text-green-800');
    });
  });

  describe('variant precedence', () => {
    it('uses explicit variant over status-based detection', () => {
      render(<StatusBadge status="System is up to date" variant="error" />);
      
      const badge = screen.getByText('System is up to date');
      expect(badge).toHaveClass('bg-red-100', 'text-red-800');
      expect(badge).not.toHaveClass('bg-green-100', 'text-green-800');
    });

    it('uses status-based detection when variant is "default"', () => {
      render(<StatusBadge status="System is up to date" variant="default" />);
      
      const badge = screen.getByText('System is up to date');
      expect(badge).toHaveClass('bg-green-100', 'text-green-800');
    });
  });

  describe('styling and structure', () => {
    it('applies base classes to all variants', () => {
      const variants = ['success', 'warning', 'error', 'info', 'default'];
      
      variants.forEach(variant => {
        const { container } = render(<StatusBadge {...defaultProps} variant={variant} />);
        const badge = container.querySelector('span');
        
        expect(badge).toHaveClass(
          'inline-flex',
          'items-center',
          'px-2.5',
          'py-0.5',
          'rounded-full',
          'text-xs',
          'font-medium'
        );
      });
    });

    it('renders as a span element', () => {
      const { container } = render(<StatusBadge {...defaultProps} />);
      
      const badge = container.querySelector('span');
      expect(badge).toBeInTheDocument();
    });

    it('displays the status text correctly', () => {
      const testStatus = 'Custom Status Text';
      render(<StatusBadge status={testStatus} />);
      
      expect(screen.getByText(testStatus)).toBeInTheDocument();
    });

    it('handles empty status gracefully', () => {
      const { container } = render(<StatusBadge status="" />);
      
      const badge = container.querySelector('span');
      expect(badge).toBeInTheDocument();
      expect(badge).toHaveTextContent('');
    });

    it('handles special characters in status', () => {
      const specialStatus = 'Status with @#$%^&*() characters';
      render(<StatusBadge status={specialStatus} />);
      
      expect(screen.getByText(specialStatus)).toBeInTheDocument();
    });
  });

  describe('dark mode support', () => {
    it('includes dark mode classes for success variant', () => {
      render(<StatusBadge {...defaultProps} variant="success" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('dark:bg-green-900', 'dark:text-green-200');
    });

    it('includes dark mode classes for warning variant', () => {
      render(<StatusBadge {...defaultProps} variant="warning" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('dark:bg-yellow-900', 'dark:text-yellow-200');
    });

    it('includes dark mode classes for error variant', () => {
      render(<StatusBadge {...defaultProps} variant="error" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('dark:bg-red-900', 'dark:text-red-200');
    });

    it('includes dark mode classes for info variant', () => {
      render(<StatusBadge {...defaultProps} variant="info" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('dark:bg-blue-900', 'dark:text-blue-200');
    });

    it('includes dark mode classes for default variant', () => {
      render(<StatusBadge {...defaultProps} variant="default" />);
      
      const badge = screen.getByText('Test Status');
      expect(badge).toHaveClass('dark:bg-gray-950', 'dark:text-gray-200');
    });
  });
});
