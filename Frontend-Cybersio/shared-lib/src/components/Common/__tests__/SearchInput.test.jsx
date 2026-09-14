import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SearchInput from '../SearchInput';

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Search: ({ className, ...props }) => <div data-testid="search-icon" className={className} {...props} />,
  X: ({ className, ...props }) => <div data-testid="clear-icon" className={className} {...props} />
}));

describe('SearchInput', () => {
  const defaultProps = {
    placeholder: 'Search...',
    value: '',
    onChange: jest.fn(),
    onClear: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders with default props', () => {
      render(<SearchInput {...defaultProps} />);
      
      expect(screen.getByPlaceholderText('Search...')).toBeInTheDocument();
      expect(screen.getByTestId('search-icon')).toBeInTheDocument();
    });

    it('renders with custom placeholder', () => {
      render(<SearchInput {...defaultProps} placeholder="Custom placeholder" />);
      
      expect(screen.getByPlaceholderText('Custom placeholder')).toBeInTheDocument();
    });

    it('renders with custom className', () => {
      render(<SearchInput {...defaultProps} className="custom-class" />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('custom-class');
    });

    it('renders search icon', () => {
      render(<SearchInput {...defaultProps} />);
      
      const searchIcon = screen.getByTestId('search-icon');
      expect(searchIcon).toBeInTheDocument();
    });
  });

  describe('Sizing', () => {
    it('renders with small size', () => {
      render(<SearchInput {...defaultProps} size="sm" />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('px-3', 'py-2', 'text-sm', 'min-h-[36px]', 'pl-10');
    });

    it('renders with medium size (default)', () => {
      render(<SearchInput {...defaultProps} size="md" />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('px-4', 'py-3', 'text-base', 'min-h-[44px]', 'pl-12');
    });

    it('renders with large size', () => {
      render(<SearchInput {...defaultProps} size="lg" />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('px-4', 'py-4', 'text-lg', 'min-h-[52px]', 'pl-14');
    });

    it('applies correct icon sizes for different sizes', () => {
      const sizes = ['sm', 'md', 'lg'];
      
      sizes.forEach(size => {
        const { container } = render(<SearchInput {...defaultProps} size={size} />);
        const searchIcon = container.querySelector('[data-testid="search-icon"]');
        
        if (size === 'sm') expect(searchIcon).toHaveClass('h-4', 'w-4');
        if (size === 'md') expect(searchIcon).toHaveClass('h-5', 'w-5');
        if (size === 'lg') expect(searchIcon).toHaveClass('h-6', 'w-6');
      });
    });

    it('applies correct icon positioning for different sizes', () => {
      const sizes = ['sm', 'md', 'lg'];
      
      sizes.forEach(size => {
        const { container } = render(<SearchInput {...defaultProps} size={size} />);
        const iconContainer = container.querySelector('.absolute.inset-y-0');
        
        if (size === 'sm') expect(iconContainer).toHaveClass('left-3');
        if (size === 'md') expect(iconContainer).toHaveClass('left-3');
        if (size === 'lg') expect(iconContainer).toHaveClass('left-4');
      });
    });
  });

  describe('Value and Input Handling', () => {
    it('displays the provided value', () => {
      render(<SearchInput {...defaultProps} value="test value" />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue('test value');
    });

    it('calls onChange when input value changes', async () => {
      const mockOnChange = jest.fn();
      render(<SearchInput {...defaultProps} onChange={mockOnChange} />);
      
      const input = screen.getByPlaceholderText('Search...');
      await userEvent.type(input, 'new value');
      
      expect(mockOnChange).toHaveBeenCalled();
    });

    it('handles empty value correctly', () => {
      render(<SearchInput {...defaultProps} value="" />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue('');
    });

    it('handles null value correctly', () => {
      render(<SearchInput {...defaultProps} value={null} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue('');
    });

    it('handles undefined value correctly', () => {
      render(<SearchInput {...defaultProps} value={undefined} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue('');
    });
  });

  describe('Clear Button', () => {
    it('shows clear button when value is present and showClearButton is true', () => {
      render(<SearchInput {...defaultProps} value="test value" showClearButton={true} />);
      
      expect(screen.getByTestId('clear-icon')).toBeInTheDocument();
    });

    it('does not show clear button when value is empty', () => {
      render(<SearchInput {...defaultProps} value="" showClearButton={true} />);
      
      expect(screen.queryByTestId('clear-icon')).not.toBeInTheDocument();
    });

    it('does not show clear button when showClearButton is false', () => {
      render(<SearchInput {...defaultProps} value="test value" showClearButton={false} />);
      
      expect(screen.queryByTestId('clear-icon')).not.toBeInTheDocument();
    });

    it('does not show clear button when disabled', () => {
      render(<SearchInput {...defaultProps} value="test value" disabled={true} />);
      
      expect(screen.queryByTestId('clear-icon')).not.toBeInTheDocument();
    });

    it('calls onClear when clear button is clicked', async () => {
      const mockOnClear = jest.fn();
      render(<SearchInput {...defaultProps} value="test value" onClear={mockOnClear} />);
      
      const clearButton = screen.getByTestId('clear-icon').closest('button');
      await userEvent.click(clearButton);
      
      expect(mockOnClear).toHaveBeenCalledTimes(1);
    });

    it('calls onChange with empty value when onClear is not provided', async () => {
      const mockOnChange = jest.fn();
      const { onClear, ...propsWithoutOnClear } = defaultProps;
      render(<SearchInput {...propsWithoutOnClear} value="test value" onChange={mockOnChange} />);
      
      const clearButton = screen.getByTestId('clear-icon').closest('button');
      await userEvent.click(clearButton);
      
      expect(mockOnChange).toHaveBeenCalledWith({ target: { value: '' } });
    });

    it('applies correct padding when clear button is visible', () => {
      render(<SearchInput {...defaultProps} value="test value" showClearButton={true} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('pr-12');
    });

    it('applies correct padding when clear button is not visible', () => {
      render(<SearchInput {...defaultProps} value="" showClearButton={true} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('pr-4');
    });
  });

  describe('Disabled State', () => {
    it('applies disabled styling when disabled is true', () => {
      render(<SearchInput {...defaultProps} disabled={true} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toBeDisabled();
      expect(input).toHaveClass('opacity-60', 'cursor-not-allowed');
    });

    it('does not apply disabled styling when disabled is false', () => {
      render(<SearchInput {...defaultProps} disabled={false} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).not.toBeDisabled();
      expect(input).not.toHaveClass('opacity-60', 'cursor-not-allowed');
    });

    it('prevents input changes when disabled', async () => {
      const mockOnChange = jest.fn();
      render(<SearchInput {...defaultProps} disabled={true} onChange={mockOnChange} />);
      
      const input = screen.getByPlaceholderText('Search...');
      await userEvent.type(input, 'test');
      
      expect(mockOnChange).not.toHaveBeenCalled();
    });
  });

  describe('Focus and Styling', () => {
    it('applies focus styles when input is focused', async () => {
      render(<SearchInput {...defaultProps} />);
      
      const input = screen.getByPlaceholderText('Search...');
      input.focus();
      
      expect(input).toHaveClass('focus:ring-2', 'focus:ring-blue-500/20');
    });

    it('applies hover styles on hover', () => {
      render(<SearchInput {...defaultProps} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('hover:border-gray-400');
    });

    it('applies transition classes', () => {
      render(<SearchInput {...defaultProps} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('transition-all', 'duration-200', 'ease-in-out');
    });
  });

  describe('Dark Mode Support', () => {
    it('applies dark mode classes', () => {
      render(<SearchInput {...defaultProps} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('dark:bg-gray-900', 'dark:border-gray-800');
    });

    it('applies dark mode placeholder styling', () => {
      render(<SearchInput {...defaultProps} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('dark:placeholder-gray-400');
    });

    it('applies dark mode focus styling', () => {
      render(<SearchInput {...defaultProps} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('dark:focus:ring-blue-400/20', 'dark:focus:border-blue-400');
    });
  });

  describe('Ref Forwarding', () => {
    it('forwards ref correctly', () => {
      const ref = React.createRef();
      render(<SearchInput {...defaultProps} ref={ref} />);
      
      expect(ref.current).toBeInstanceOf(HTMLInputElement);
    });
  });

  describe('Additional Props', () => {
    it('passes through additional props', () => {
      render(<SearchInput {...defaultProps} data-testid="custom-input" maxLength={10} />);
      
      const input = screen.getByTestId('custom-input');
      expect(input).toHaveAttribute('maxLength', '10');
    });

    it('applies custom input type', () => {
      render(<SearchInput {...defaultProps} type="search" />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveAttribute('type', 'search');
    });
  });

  describe('Accessibility', () => {
    it('has proper title attribute on clear button', () => {
      render(<SearchInput {...defaultProps} value="test value" />);
      
      const clearButton = screen.getByTestId('clear-icon').closest('button');
      expect(clearButton).toHaveAttribute('title', 'Clear search');
    });

    it('has proper button type on clear button', () => {
      render(<SearchInput {...defaultProps} value="test value" />);
      
      const clearButton = screen.getByTestId('clear-icon').closest('button');
      expect(clearButton).toHaveAttribute('type', 'button');
    });

    it('supports keyboard navigation', () => {
      render(<SearchInput {...defaultProps} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveAttribute('tabIndex', '0');
    });
  });

  describe('Edge Cases', () => {
    it('handles very long values', () => {
      const longValue = 'a'.repeat(1000);
      render(<SearchInput {...defaultProps} value={longValue} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue(longValue);
    });

    it('handles special characters in value', () => {
      const specialValue = 'test@#$%^&*()_+-=[]{}|;:,.<>?';
      render(<SearchInput {...defaultProps} value={specialValue} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue(specialValue);
    });

    it('handles unicode characters in value', () => {
      const unicodeValue = 'test🚀🎉🌟';
      render(<SearchInput {...defaultProps} value={unicodeValue} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue(unicodeValue);
    });

    it('handles whitespace-only values', () => {
      render(<SearchInput {...defaultProps} value="   " />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveValue('   ');
    });
  });

  describe('Performance', () => {
    it('renders without performance issues with large className', () => {
      const largeClassName = 'class1 class2 class3 class4 class5 class6 class7 class8 class9 class10';
      render(<SearchInput {...defaultProps} className={largeClassName} />);
      
      const input = screen.getByPlaceholderText('Search...');
      expect(input).toHaveClass('class1', 'class10');
    });

    it('handles rapid input changes', async () => {
      const mockOnChange = jest.fn();
      render(<SearchInput {...defaultProps} onChange={mockOnChange} />);
      
      const input = screen.getByPlaceholderText('Search...');
      
      // Rapid typing
      for (let i = 0; i < 10; i++) {
        await userEvent.type(input, 'a');
        await userEvent.clear(input);
      }
      
      expect(mockOnChange).toHaveBeenCalled();
    });
  });
});
