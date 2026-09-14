import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FormTextarea from '../FormTextarea';

describe('FormTextarea', () => {
  const defaultProps = {
    label: 'Test Textarea',
    placeholder: 'Enter text here...',
    value: '',
    onChange: jest.fn(),
    onBlur: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders with default props', () => {
      render(<FormTextarea {...defaultProps} />);
      
      expect(screen.getByLabelText('Test Textarea')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Enter text here...')).toBeInTheDocument();
    });

    it('renders without label when not provided', () => {
      const { label, ...propsWithoutLabel } = defaultProps;
      render(<FormTextarea {...propsWithoutLabel} />);
      
      expect(screen.queryByText('Test Textarea')).not.toBeInTheDocument();
    });

    it('renders with custom label', () => {
      render(<FormTextarea {...defaultProps} label="Custom Label" />);
      
      expect(screen.getByLabelText('Custom Label')).toBeInTheDocument();
    });

    it('renders with custom placeholder', () => {
      render(<FormTextarea {...defaultProps} placeholder="Custom placeholder" />);
      
      expect(screen.getByPlaceholderText('Custom placeholder')).toBeInTheDocument();
    });

    it('renders with custom className', () => {
      render(<FormTextarea {...defaultProps} className="custom-textarea" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('custom-textarea');
    });
  });

  describe('Label and Required Indicator', () => {
    it('shows required indicator when required is true', () => {
      render(<FormTextarea {...defaultProps} required />);
      
      expect(screen.getByText('*')).toBeInTheDocument();
      expect(screen.getByText('*')).toHaveClass('text-red-500');
    });

    it('does not show required indicator when required is false', () => {
      render(<FormTextarea {...defaultProps} required={false} />);
      
      expect(screen.queryByText('*')).not.toBeInTheDocument();
    });

    it('applies proper label styling', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const label = screen.getByText('Test Textarea');
      expect(label).toHaveClass('block', 'text-sm', 'font-medium', 'text-gray-700');
    });

    it('applies dark mode label styling', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const label = screen.getByText('Test Textarea');
      expect(label).toHaveClass('dark:text-gray-300');
    });
  });

  describe('Value and Input Handling', () => {
    it('displays the provided value', () => {
      render(<FormTextarea {...defaultProps} value="Test value" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue('Test value');
    });

    it('calls onChange when textarea value changes', async () => {
      const mockOnChange = jest.fn();
      render(<FormTextarea {...defaultProps} onChange={mockOnChange} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      await userEvent.type(textarea, 'new value');
      
      expect(mockOnChange).toHaveBeenCalled();
    });

    it('calls onBlur when textarea loses focus', async () => {
      const mockOnBlur = jest.fn();
      render(<FormTextarea {...defaultProps} onBlur={mockOnBlur} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      textarea.focus();
      textarea.blur();
      
      expect(mockOnBlur).toHaveBeenCalledTimes(1);
    });

    it('handles empty value correctly', () => {
      render(<FormTextarea {...defaultProps} value="" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue('');
    });

    it('handles null value correctly', () => {
      render(<FormTextarea {...defaultProps} value={null} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue('');
    });

    it('handles undefined value correctly', () => {
      render(<FormTextarea {...defaultProps} value={undefined} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue('');
    });
  });

  describe('Sizing', () => {
    it('renders with small size', () => {
      render(<FormTextarea {...defaultProps} size="sm" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('px-3', 'py-2', 'text-sm');
    });

    it('renders with medium size (default)', () => {
      render(<FormTextarea {...defaultProps} size="md" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('px-4', 'py-3', 'text-base');
    });

    it('renders with large size', () => {
      render(<FormTextarea {...defaultProps} size="lg" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('px-4', 'py-4', 'text-lg');
    });

    it('applies all size classes correctly', () => {
      const sizes = ['sm', 'md', 'lg'];
      const expectedClasses = [
        ['px-3', 'py-2', 'text-sm'],
        ['px-4', 'py-3', 'text-base'],
        ['px-4', 'py-4', 'text-lg']
      ];
      
      sizes.forEach((size, index) => {
        const { container } = render(<FormTextarea {...defaultProps} size={size} />);
        const textarea = container.querySelector('textarea');
        
        expectedClasses[index].forEach(className => {
          expect(textarea).toHaveClass(className);
        });
      });
    });
  });

  describe('Resize Behavior', () => {
    it('renders with no resize when resize is none', () => {
      render(<FormTextarea {...defaultProps} resize="none" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('resize-none');
    });

    it('renders with vertical resize when resize is vertical (default)', () => {
      render(<FormTextarea {...defaultProps} resize="vertical" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('resize-y');
    });

    it('renders with horizontal resize when resize is horizontal', () => {
      render(<FormTextarea {...defaultProps} resize="horizontal" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('resize-x');
    });

    it('renders with both resize when resize is both', () => {
      render(<FormTextarea {...defaultProps} resize="both" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('resize');
    });

    it('applies all resize classes correctly', () => {
      const resizeOptions = ['none', 'vertical', 'horizontal', 'both'];
      const expectedClasses = ['resize-none', 'resize-y', 'resize-x', 'resize'];
      
      resizeOptions.forEach((resize, index) => {
        const { container } = render(<FormTextarea {...defaultProps} resize={resize} />);
        const textarea = container.querySelector('textarea');
        
        expect(textarea).toHaveClass(expectedClasses[index]);
      });
    });
  });

  describe('Rows and MaxLength', () => {
    it('renders with default rows (4)', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveAttribute('rows', '4');
    });

    it('renders with custom rows', () => {
      render(<FormTextarea {...defaultProps} rows={8} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveAttribute('rows', '8');
    });

    it('renders with maxLength attribute', () => {
      render(<FormTextarea {...defaultProps} maxLength={100} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveAttribute('maxLength', '100');
    });

    it('shows character count when maxLength is provided', () => {
      render(<FormTextarea {...defaultProps} maxLength={100} value="Test" />);
      
      expect(screen.getByText('4/100')).toBeInTheDocument();
    });

    it('shows character count for empty value', () => {
      render(<FormTextarea {...defaultProps} maxLength={100} value="" />);
      
      expect(screen.getByText('0/100')).toBeInTheDocument();
    });

    it('updates character count when value changes', async () => {
      const { rerender } = render(<FormTextarea {...defaultProps} maxLength={100} value="" />);
      
      expect(screen.getByText('0/100')).toBeInTheDocument();
      
      rerender(<FormTextarea {...defaultProps} maxLength={100} value="New value" />);
      
      // Use a function matcher since the text might be split across elements
      expect(screen.getByText((content, element) => {
        return element.textContent === '9/100';
      })).toBeInTheDocument();
    });

    it('applies character count styling', () => {
      render(<FormTextarea {...defaultProps} maxLength={100} value="Test" />);
      
      const characterCount = screen.getByText('4/100');
      expect(characterCount).toHaveClass('text-xs', 'text-gray-400', 'bg-white');
    });

    it('applies dark mode character count styling', () => {
      render(<FormTextarea {...defaultProps} maxLength={100} value="Test" />);
      
      const characterCount = screen.getByText('4/100');
      expect(characterCount).toHaveClass('dark:text-gray-500', 'dark:bg-gray-900');
    });
  });

  describe('Error State', () => {
    it('applies error styling when error is provided', () => {
      render(<FormTextarea {...defaultProps} error="This field is required" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('border-red-500', 'bg-red-50');
    });

    it('shows error message when error is provided', () => {
      render(<FormTextarea {...defaultProps} error="This field is required" />);
      
      expect(screen.getByText('⚠')).toBeInTheDocument();
      expect(screen.getByText('This field is required')).toBeInTheDocument();
    });

    it('applies dark mode error styling', () => {
      render(<FormTextarea {...defaultProps} error="This field is required" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('dark:border-red-400', 'dark:bg-red-900/20');
    });

    it('applies error focus styling', () => {
      render(<FormTextarea {...defaultProps} error="This field is required" />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('focus:border-red-500', 'focus:ring-red-500/20');
    });

    it('does not show help text when error is present', () => {
      render(
        <FormTextarea 
          {...defaultProps} 
          error="This field is required"
          helpText="This is helpful information" 
        />
      );
      
      expect(screen.queryByText('This is helpful information')).not.toBeInTheDocument();
    });
  });

  describe('Help Text', () => {
    it('shows help text when provided and no error', () => {
      render(<FormTextarea {...defaultProps} helpText="This is helpful information" />);
      
      expect(screen.getByText('This is helpful information')).toBeInTheDocument();
      expect(screen.getByText('This is helpful information')).toHaveClass('text-gray-500');
    });

    it('applies dark mode help text styling', () => {
      render(<FormTextarea {...defaultProps} helpText="This is helpful information" />);
      
      const helpText = screen.getByText('This is helpful information');
      expect(helpText).toHaveClass('dark:text-gray-400');
    });
  });

  describe('Disabled State', () => {
    it('applies disabled styling when disabled is true', () => {
      render(<FormTextarea {...defaultProps} disabled />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toBeDisabled();
      expect(textarea).toHaveClass('opacity-60', 'cursor-not-allowed');
    });

    it('applies dark mode disabled styling', () => {
      render(<FormTextarea {...defaultProps} disabled />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('dark:bg-gray-950');
    });

    it('prevents input changes when disabled', async () => {
      const mockOnChange = jest.fn();
      render(<FormTextarea {...defaultProps} disabled onChange={mockOnChange} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      await userEvent.type(textarea, 'test');
      
      expect(mockOnChange).not.toHaveBeenCalled();
    });
  });

  describe('Focus and Styling', () => {
    it('applies focus styles when textarea is focused', async () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      textarea.focus();
      
      expect(textarea).toHaveClass('focus:ring-2', 'focus:ring-blue-500/20');
    });

    it('applies dark mode focus styling', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('dark:focus:ring-blue-400/20', 'dark:focus:border-blue-400');
    });

    it('applies hover styles on hover', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('hover:border-gray-400');
    });

    it('applies dark mode hover styling', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('dark:hover:border-gray-500');
    });

    it('applies transition classes', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('transition-all', 'duration-200', 'ease-in-out');
    });
  });

  describe('Dark Mode Support', () => {
    it('applies dark mode classes', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('dark:bg-gray-900', 'dark:border-gray-800');
    });

    it('applies dark mode placeholder styling', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('dark:placeholder-gray-400');
    });

    it('applies dark mode text styling', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('dark:text-white');
    });
  });

  describe('Ref Forwarding', () => {
    it('forwards ref correctly', () => {
      const ref = React.createRef();
      render(<FormTextarea {...defaultProps} ref={ref} />);
      
      expect(ref.current).toBeInstanceOf(HTMLTextAreaElement);
    });
  });

  describe('Additional Props', () => {
    it('passes through additional props', () => {
      render(<FormTextarea {...defaultProps} data-testid="custom-textarea" name="description" />);
      
      const textarea = screen.getByTestId('custom-textarea');
      expect(textarea).toHaveAttribute('name', 'description');
    });

    it('applies custom attributes', () => {
      render(<FormTextarea {...defaultProps} autoComplete="off" spellCheck={false} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveAttribute('autoComplete', 'off');
      expect(textarea).toHaveAttribute('spellCheck', 'false');
    });
  });

  describe('Accessibility', () => {
    it('has proper label association', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toBeInTheDocument();
    });

    it('supports keyboard navigation', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveAttribute('tabIndex', '0');
    });

    it('has proper focus management', () => {
      render(<FormTextarea {...defaultProps} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      textarea.focus();
      
      expect(textarea).toHaveFocus();
    });
  });

  describe('Edge Cases', () => {
    it('handles very long values', () => {
      const longValue = 'a'.repeat(1000);
      render(<FormTextarea {...defaultProps} value={longValue} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue(longValue);
    });

    it('handles special characters in value', () => {
      const specialValue = 'test@#$%^&*()_+-=[]{}|;:,.<>?';
      render(<FormTextarea {...defaultProps} value={specialValue} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue(specialValue);
    });

    it('handles unicode characters in value', () => {
      const unicodeValue = 'test🚀🎉🌟';
      render(<FormTextarea {...defaultProps} value={unicodeValue} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue(unicodeValue);
    });

    it('handles whitespace-only values', () => {
      render(<FormTextarea {...defaultProps} value="   " />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue('   ');
    });

    it('handles newline characters in value', () => {
      const newlineValue = 'Line 1\nLine 2\nLine 3';
      render(<FormTextarea {...defaultProps} value={newlineValue} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveValue(newlineValue);
    });
  });

  describe('Performance', () => {
    it('renders without performance issues with large className', () => {
      const largeClassName = 'class1 class2 class3 class4 class5 class6 class7 class8 class9 class10';
      render(<FormTextarea {...defaultProps} className={largeClassName} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      expect(textarea).toHaveClass('class1', 'class10');
    });

    it('handles rapid input changes', async () => {
      const mockOnChange = jest.fn();
      render(<FormTextarea {...defaultProps} onChange={mockOnChange} />);
      
      const textarea = screen.getByLabelText('Test Textarea');
      
      // Rapid typing
      for (let i = 0; i < 10; i++) {
        await userEvent.type(textarea, 'a');
        await userEvent.clear(textarea);
      }
      
      expect(mockOnChange).toHaveBeenCalled();
    });

    it('handles large maxLength values', () => {
      render(<FormTextarea {...defaultProps} maxLength={999999} value="Test" />);
      
      expect(screen.getByText('4/999999')).toBeInTheDocument();
    });
  });
});
