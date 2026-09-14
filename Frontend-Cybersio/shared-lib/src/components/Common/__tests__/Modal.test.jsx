import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Modal from '../Modal';

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  X: ({ className, ...props }) => <div data-testid="close-icon" className={className} {...props} />
}));

describe('Modal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: jest.fn(),
    title: 'Test Modal',
    children: <div>Modal content</div>
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders when isOpen is true', () => {
      render(<Modal {...defaultProps} />);
      
      expect(screen.getByText('Test Modal')).toBeInTheDocument();
      expect(screen.getByText('Modal content')).toBeInTheDocument();
      expect(screen.getByTestId('close-icon')).toBeInTheDocument();
    });

    it('does not render when isOpen is false', () => {
      render(<Modal {...defaultProps} isOpen={false} />);
      
      expect(screen.queryByText('Test Modal')).not.toBeInTheDocument();
      expect(screen.queryByText('Modal content')).not.toBeInTheDocument();
    });

    it('renders with title', () => {
      render(<Modal {...defaultProps} title="Custom Title" />);
      
      expect(screen.getByText('Custom Title')).toBeInTheDocument();
    });

    it('renders children content', () => {
      const customContent = <div data-testid="custom-content">Custom content</div>;
      render(<Modal {...defaultProps} children={customContent} />);
      
      expect(screen.getByTestId('custom-content')).toBeInTheDocument();
    });

    it('renders close button', () => {
      render(<Modal {...defaultProps} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      expect(closeButton).toBeInTheDocument();
    });
  });

  describe('Sizing', () => {
    it('renders with small size', () => {
      render(<Modal {...defaultProps} size="sm" />);
      
      const modalContent = screen.getByText('Modal content').closest('.relative');
      expect(modalContent).toHaveClass('max-w-md');
    });

    it('renders with medium size (default)', () => {
      render(<Modal {...defaultProps} size="md" />);
      
      const modalContent = screen.getByText('Modal content').closest('.relative');
      expect(modalContent).toHaveClass('max-w-lg');
    });

    it('renders with large size', () => {
      render(<Modal {...defaultProps} size="lg" />);
      
      const modalContent = screen.getByText('Modal content').closest('.relative');
      expect(modalContent).toHaveClass('max-w-2xl');
    });

    it('renders with extra large size', () => {
      render(<Modal {...defaultProps} size="xl" />);
      
      const modalContent = screen.getByText('Modal content').closest('.relative');
      expect(modalContent).toHaveClass('max-w-4xl');
    });

    it('applies all size classes correctly', () => {
      const sizes = ['sm', 'md', 'lg', 'xl'];
      const expectedClasses = ['max-w-md', 'max-w-lg', 'max-w-2xl', 'max-w-4xl'];
      
      sizes.forEach((size, index) => {
        const { container } = render(<Modal {...defaultProps} size={size} />);
        const modalContent = container.querySelector('.relative');
        
        expect(modalContent).toHaveClass(expectedClasses[index]);
      });
    });
  });

  describe('Closing Functionality', () => {
    it('calls onClose when close button is clicked', async () => {
      const mockOnClose = jest.fn();
      render(<Modal {...defaultProps} onClose={mockOnClose} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      await userEvent.click(closeButton);
      
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when backdrop is clicked', async () => {
      const mockOnClose = jest.fn();
      render(<Modal {...defaultProps} onClose={mockOnClose} />);
      
      const backdrop = screen.getByTestId('modal-backdrop');
      await userEvent.click(backdrop);
      
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose when escape key is pressed', () => {
      const mockOnClose = jest.fn();
      render(<Modal {...defaultProps} onClose={mockOnClose} />);
      
      fireEvent.keyDown(document, { key: 'Escape' });
      
      expect(mockOnClose).toHaveBeenCalledTimes(1);
    });

    it('does not call onClose when modal content is clicked', async () => {
      const mockOnClose = jest.fn();
      render(<Modal {...defaultProps} onClose={mockOnClose} />);
      
      const modalContent = screen.getByText('Modal content').closest('.relative');
      await userEvent.click(modalContent);
      
      expect(mockOnClose).not.toHaveBeenCalled();
    });
  });

  describe('Styling and Layout', () => {
    it('applies fixed positioning and z-index', () => {
      render(<Modal {...defaultProps} />);
      
      const modalContainer = screen.getByText('Modal content').closest('.fixed.inset-0');
      expect(modalContainer).toHaveClass('fixed', 'inset-0', 'z-50');
    });

    it('applies overflow handling', () => {
      render(<Modal {...defaultProps} />);
      
      const modalContainer = screen.getByText('Modal content').closest('.fixed.inset-0');
      expect(modalContainer).toHaveClass('overflow-y-auto');
    });

    it('applies backdrop styling', () => {
      render(<Modal {...defaultProps} />);
      
      const backdrop = screen.getByTestId('modal-backdrop');
      expect(backdrop).toHaveClass('bg-gray-500', 'bg-opacity-75');
    });

    it('applies dark mode backdrop styling', () => {
      render(<Modal {...defaultProps} />);
      
      const backdrop = screen.getByTestId('modal-backdrop');
      expect(backdrop).toHaveClass('dark:bg-gray-900', 'dark:bg-opacity-75');
    });

    it('applies modal content styling', () => {
      render(<Modal {...defaultProps} />);
      
      const modalContent = screen.getByText('Modal content').closest('.relative');
      expect(modalContent).toHaveClass('bg-white', 'rounded-lg', 'shadow-xl');
    });

    it('applies dark mode modal content styling', () => {
      render(<Modal {...defaultProps} />);
      
      const modalContent = screen.getByText('Modal content').closest('.relative');
      expect(modalContent).toHaveClass('dark:bg-gray-950');
    });

    it('applies header styling', () => {
      render(<Modal {...defaultProps} />);
      
      const header = screen.getByText('Test Modal').closest('div');
      expect(header).toHaveClass('flex', 'items-center', 'justify-between', 'p-6', 'border-b');
    });

    it('applies header border styling', () => {
      render(<Modal {...defaultProps} />);
      
      const header = screen.getByText('Test Modal').closest('div');
      expect(header).toHaveClass('border-gray-200', 'dark:border-gray-700');
    });

    it('applies title styling', () => {
      render(<Modal {...defaultProps} />);
      
      const title = screen.getByText('Test Modal');
      expect(title).toHaveClass('text-lg', 'font-medium', 'text-gray-900', 'dark:text-white');
    });

    it('applies close button styling', () => {
      render(<Modal {...defaultProps} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      expect(closeButton).toHaveClass('text-gray-400', 'hover:text-gray-600');
    });

    it('applies dark mode close button styling', () => {
      render(<Modal {...defaultProps} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      expect(closeButton).toHaveClass('dark:text-gray-500', 'dark:hover:text-gray-300');
    });

    it('applies close button transition', () => {
      render(<Modal {...defaultProps} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      expect(closeButton).toHaveClass('transition-colors');
    });

    it('applies content area styling', () => {
      render(<Modal {...defaultProps} />);
      
      const contentArea = screen.getByText('Modal content').closest('.p-6');
      expect(contentArea).toHaveClass('p-6');
    });

    it('applies backdrop transition', () => {
      render(<Modal {...defaultProps} />);
      
      const backdrop = screen.getByTestId('modal-backdrop');
      expect(backdrop).toHaveClass('transition-opacity');
    });
  });

  describe('Accessibility', () => {
    it('has proper heading structure', () => {
      render(<Modal {...defaultProps} />);
      
      const title = screen.getByRole('heading', { level: 3 });
      expect(title).toBeInTheDocument();
      expect(title).toHaveTextContent('Test Modal');
    });

    it('has proper button type for close button', () => {
      render(<Modal {...defaultProps} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      expect(closeButton).toHaveAttribute('type', 'button');
    });

    it('supports keyboard navigation', () => {
      render(<Modal {...defaultProps} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      expect(closeButton).toHaveAttribute('tabIndex', '0');
    });

    it('has proper focus management', () => {
      render(<Modal {...defaultProps} />);
      
      const closeButton = screen.getByTestId('close-icon').closest('button');
      closeButton.focus();
      
      expect(closeButton).toHaveFocus();
    });
  });

  describe('Content Rendering', () => {
    it('renders string children', () => {
      render(<Modal {...defaultProps} children="Simple text content" />);
      
      expect(screen.getByText('Simple text content')).toBeInTheDocument();
    });

    it('renders complex JSX children', () => {
      const complexContent = (
        <div>
          <h4>Section Title</h4>
          <p>Paragraph content</p>
          <button>Action Button</button>
        </div>
      );
      
      render(<Modal {...defaultProps} children={complexContent} />);
      
      expect(screen.getByText('Section Title')).toBeInTheDocument();
      expect(screen.getByText('Paragraph content')).toBeInTheDocument();
      expect(screen.getByText('Action Button')).toBeInTheDocument();
    });

    it('renders multiple children', () => {
      const multipleChildren = [
        <div key="1">First child</div>,
        <div key="2">Second child</div>,
        <div key="3">Third child</div>
      ];
      
      render(<Modal {...defaultProps} children={multipleChildren} />);
      
      expect(screen.getByText('First child')).toBeInTheDocument();
      expect(screen.getByText('Second child')).toBeInTheDocument();
      expect(screen.getByText('Third child')).toBeInTheDocument();
    });

    it('renders empty children gracefully', () => {
      render(<Modal {...defaultProps} children={null} />);
      
      expect(screen.getByText('Test Modal')).toBeInTheDocument();
      expect(screen.getByTestId('close-icon')).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('handles very long titles', () => {
      const longTitle = 'This is a very long modal title that exceeds normal length limits and should be handled appropriately by the component';
      render(<Modal {...defaultProps} title={longTitle} />);
      
      expect(screen.getByText(longTitle)).toBeInTheDocument();
    });

    it('handles special characters in title', () => {
      const specialTitle = 'Modal with @#$%^&*() characters';
      render(<Modal {...defaultProps} title={specialTitle} />);
      
      expect(screen.getByText(specialTitle)).toBeInTheDocument();
    });

    it('handles unicode characters in title', () => {
      const unicodeTitle = 'Modal with unicode: 🚀🎉🌟';
      render(<Modal {...defaultProps} title={unicodeTitle} />);
      
      expect(screen.getByText(unicodeTitle)).toBeInTheDocument();
    });

    it('handles empty title', () => {
      render(<Modal {...defaultProps} title="" />);
      
      const title = screen.getByRole('heading', { level: 3 });
      expect(title).toHaveTextContent('');
    });

    it('handles undefined title', () => {
      render(<Modal {...defaultProps} title={undefined} />);
      
      const title = screen.getByRole('heading', { level: 3 });
      expect(title).toHaveTextContent('');
    });

    it('handles null title', () => {
      render(<Modal {...defaultProps} title={null} />);
      
      const title = screen.getByRole('heading', { level: 3 });
      expect(title).toHaveTextContent('');
    });
  });

  describe('Performance', () => {
    it('renders without performance issues with large content', () => {
      const largeContent = Array.from({ length: 1000 }, (_, i) => (
        <div key={i}>Content item {i}</div>
      ));
      
      render(<Modal {...defaultProps} children={largeContent} />);
      
      expect(screen.getByText('Content item 0')).toBeInTheDocument();
      expect(screen.getByText('Content item 999')).toBeInTheDocument();
    });

    it('handles rapid open/close cycles', () => {
      const { rerender } = render(<Modal {...defaultProps} isOpen={true} />);
      
      // Rapidly toggle the modal
      for (let i = 0; i < 10; i++) {
        rerender(<Modal {...defaultProps} isOpen={i % 2 === 0} />);
      }
      
      // Final state should be closed
      expect(screen.queryByText('Test Modal')).not.toBeInTheDocument();
    });
  });

  describe('Integration', () => {
    it('works with other components as children', () => {
      const ChildComponent = () => <div data-testid="child-component">Child Component</div>;
      
      render(<Modal {...defaultProps} children={<ChildComponent />} />);
      
      expect(screen.getByTestId('child-component')).toBeInTheDocument();
    });

    it('maintains proper DOM structure', () => {
      const { container } = render(<Modal {...defaultProps} />);
      
      const modalStructure = container.querySelector('.fixed.inset-0.z-50');
      expect(modalStructure).toBeInTheDocument();
      
      const modalContent = modalStructure.querySelector('.relative.bg-white');
      expect(modalContent).toBeInTheDocument();
      
      const header = modalContent.querySelector('.flex.items-center.justify-between');
      expect(header).toBeInTheDocument();
      
      const content = modalContent.querySelector('.p-6');
      expect(content).toBeInTheDocument();
    });
  });
});
