import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FormSelect from '../FormSelect';

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  ChevronDown: ({ className, ...props }) => <div data-testid="chevron-down-icon" className={className} {...props} />
}));

describe('FormSelect', () => {
  const defaultProps = {
    label: 'Test Select',
    options: [
      { value: 'option1', label: 'Option 1' },
      { value: 'option2', label: 'Option 2' },
      { value: 'option3', label: 'Option 3' }
    ],
    value: '',
    onChange: jest.fn(),
    onBlur: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Rendering', () => {
    it('renders with default props', () => {
      render(<FormSelect {...defaultProps} />);
      
      expect(screen.getByLabelText('Test Select')).toBeInTheDocument();
      expect(screen.getByText('Select an option')).toBeInTheDocument();
    });

    it('renders without label when not provided', () => {
      const { label, ...propsWithoutLabel } = defaultProps;
      render(<FormSelect {...propsWithoutLabel} />);
      
      expect(screen.queryByText('Test Select')).not.toBeInTheDocument();
    });

    it('renders with custom label', () => {
      render(<FormSelect {...defaultProps} label="Custom Label" />);
      
      expect(screen.getByLabelText('Custom Label')).toBeInTheDocument();
    });

    it('renders with custom placeholder', () => {
      render(<FormSelect {...defaultProps} placeholder="Choose an option" />);
      
      expect(screen.getByText('Choose an option')).toBeInTheDocument();
    });

    it('renders with custom className', () => {
      render(<FormSelect {...defaultProps} className="custom-select" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('custom-select');
    });

    it('renders chevron down icon', () => {
      render(<FormSelect {...defaultProps} />);
      
      expect(screen.getByTestId('chevron-down-icon')).toBeInTheDocument();
    });
  });

  describe('Label and Required Indicator', () => {
    it('shows required indicator when required is true', () => {
      render(<FormSelect {...defaultProps} required />);
      
      expect(screen.getByText('*')).toBeInTheDocument();
      expect(screen.getByText('*')).toHaveClass('text-red-500');
    });

    it('does not show required indicator when required is false', () => {
      render(<FormSelect {...defaultProps} required={false} />);
      
      expect(screen.queryByText('*')).not.toBeInTheDocument();
    });

    it('applies proper label styling', () => {
      render(<FormSelect {...defaultProps} />);
      
      const label = screen.getByText('Test Select');
      expect(label).toHaveClass('block', 'text-sm', 'font-medium', 'text-gray-700');
    });

    it('applies dark mode label styling', () => {
      render(<FormSelect {...defaultProps} />);
      
      const label = screen.getByText('Test Select');
      expect(label).toHaveClass('dark:text-gray-300');
    });
  });

  describe('Options Rendering', () => {
    it('renders all provided options', () => {
      render(<FormSelect {...defaultProps} />);
      
      expect(screen.getByText('Option 1')).toBeInTheDocument();
      expect(screen.getByText('Option 2')).toBeInTheDocument();
      expect(screen.getByText('Option 3')).toBeInTheDocument();
    });

    it('renders options with correct values', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      const option1 = select.querySelector('option[value="option1"]');
      const option2 = select.querySelector('option[value="option2"]');
      const option3 = select.querySelector('option[value="option3"]');
      
      expect(option1).toBeInTheDocument();
      expect(option2).toBeInTheDocument();
      expect(option3).toBeInTheDocument();
    });

    it('renders empty options array gracefully', () => {
      render(<FormSelect {...defaultProps} options={[]} />);
      
      const select = screen.getByLabelText('Test Select');
      const options = select.querySelectorAll('option');
      
      // Only placeholder option should be present
      expect(options).toHaveLength(1);
      expect(options[0]).toHaveTextContent('Select an option');
    });

    it('renders options with complex labels', () => {
      const complexOptions = [
        { value: 'complex1', label: 'Complex Option with @#$%^&*() characters' },
        { value: 'complex2', label: 'Option with unicode: 🚀🎉🌟' },
        { value: 'complex3', label: 'Option with <script>alert("xss")</script>' }
      ];
      
      render(<FormSelect {...defaultProps} options={complexOptions} />);
      
      expect(screen.getByText('Complex Option with @#$%^&*() characters')).toBeInTheDocument();
      expect(screen.getByText('Option with unicode: 🚀🎉🌟')).toBeInTheDocument();
      expect(screen.getByText('Option with <script>alert("xss")</script>')).toBeInTheDocument();
    });

    it('renders options with numeric values', () => {
      const numericOptions = [
        { value: 1, label: 'Number 1' },
        { value: 2, label: 'Number 2' },
        { value: 3, label: 'Number 3' }
      ];
      
      render(<FormSelect {...defaultProps} options={numericOptions} />);
      
      const select = screen.getByLabelText('Test Select');
      const option1 = select.querySelector('option[value="1"]');
      const option2 = select.querySelector('option[value="2"]');
      const option3 = select.querySelector('option[value="3"]');
      
      expect(option1).toBeInTheDocument();
      expect(option2).toBeInTheDocument();
      expect(option3).toBeInTheDocument();
    });
  });

  describe('Value and Selection Handling', () => {
    it('displays the selected value', () => {
      render(<FormSelect {...defaultProps} value="option2" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveValue('option2');
    });

    it('calls onChange when selection changes', async () => {
      const mockOnChange = jest.fn();
      render(<FormSelect {...defaultProps} onChange={mockOnChange} />);
      
      const select = screen.getByLabelText('Test Select');
      await userEvent.selectOptions(select, 'option2');
      
      expect(mockOnChange).toHaveBeenCalled();
    });

    it('calls onBlur when select loses focus', async () => {
      const mockOnBlur = jest.fn();
      render(<FormSelect {...defaultProps} onBlur={mockOnBlur} />);
      
      const select = screen.getByLabelText('Test Select');
      select.focus();
      select.blur();
      
      expect(mockOnBlur).toHaveBeenCalledTimes(1);
    });

    it('handles empty value correctly', () => {
      render(<FormSelect {...defaultProps} value="" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveValue('');
    });

    it('handles null value correctly', () => {
      render(<FormSelect {...defaultProps} value={null} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveValue('');
    });

    it('handles undefined value correctly', () => {
      render(<FormSelect {...defaultProps} value={undefined} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveValue('');
    });

    it('handles value not in options gracefully', () => {
      render(<FormSelect {...defaultProps} value="nonexistent" />);
      
      const select = screen.getByLabelText('Test Select');
      // HTML select elements default to first option when value doesn't match any option
      expect(select).toHaveValue('option1');
    });
  });

  describe('Sizing', () => {
    it('renders with small size', () => {
      render(<FormSelect {...defaultProps} size="sm" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('px-3', 'py-2', 'text-sm', 'min-h-[36px]');
    });

    it('renders with medium size (default)', () => {
      render(<FormSelect {...defaultProps} size="md" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('px-4', 'py-3', 'text-base', 'min-h-[44px]');
    });

    it('renders with large size', () => {
      render(<FormSelect {...defaultProps} size="lg" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('px-4', 'py-4', 'text-lg', 'min-h-[52px]');
    });

    it('applies all size classes correctly', () => {
      const sizes = ['sm', 'md', 'lg'];
      const expectedClasses = [
        ['px-3', 'py-2', 'text-sm', 'min-h-[36px]'],
        ['px-4', 'py-3', 'text-base', 'min-h-[44px]'],
        ['px-4', 'py-4', 'text-lg', 'min-h-[52px]']
      ];
      
      sizes.forEach((size, index) => {
        const { container } = render(<FormSelect {...defaultProps} size={size} />);
        const select = container.querySelector('select');
        
        expectedClasses[index].forEach(className => {
          expect(select).toHaveClass(className);
        });
      });
    });
  });

  describe('Placeholder', () => {
    it('renders placeholder option when provided', () => {
      render(<FormSelect {...defaultProps} placeholder="Choose an option" />);
      
      const select = screen.getByLabelText('Test Select');
      const placeholderOption = select.querySelector('option[value=""]');
      
      expect(placeholderOption).toBeInTheDocument();
      expect(placeholderOption).toHaveTextContent('Choose an option');
      expect(placeholderOption).toBeDisabled();
    });

    it('does not render placeholder when not provided', () => {
      render(<FormSelect {...defaultProps} placeholder="" />);
      
      const select = screen.getByLabelText('Test Select');
      const placeholderOption = select.querySelector('option[value=""]');
      
      expect(placeholderOption).not.toBeInTheDocument();
    });

    it('applies placeholder styling', () => {
      render(<FormSelect {...defaultProps} placeholder="Choose an option" />);
      
      const select = screen.getByLabelText('Test Select');
      const placeholderOption = select.querySelector('option[value=""]');
      
      expect(placeholderOption).toHaveClass('text-gray-500', 'dark:text-gray-400');
    });
  });

  describe('Error State', () => {
    it('applies error styling when error is provided', () => {
      render(<FormSelect {...defaultProps} error="This field is required" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('border-red-500', 'bg-red-50');
    });

    it('shows error message when error is provided', () => {
      render(<FormSelect {...defaultProps} error="This field is required" />);
      
      expect(screen.getByText('⚠')).toBeInTheDocument();
      expect(screen.getByText('This field is required')).toBeInTheDocument();
    });

    it('applies dark mode error styling', () => {
      render(<FormSelect {...defaultProps} error="This field is required" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('dark:border-red-400', 'dark:bg-red-900/20');
    });

    it('applies error focus styling', () => {
      render(<FormSelect {...defaultProps} error="This field is required" />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('focus:border-red-500', 'focus:ring-red-500/20');
    });

    it('does not show help text when error is present', () => {
      render(
        <FormSelect 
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
      render(<FormSelect {...defaultProps} helpText="This is helpful information" />);
      
      expect(screen.getByText('This is helpful information')).toBeInTheDocument();
      expect(screen.getByText('This is helpful information')).toHaveClass('text-gray-500');
    });

    it('applies dark mode help text styling', () => {
      render(<FormSelect {...defaultProps} helpText="This is helpful information" />);
      
      const helpText = screen.getByText('This is helpful information');
      expect(helpText).toHaveClass('dark:text-gray-400');
    });
  });

  describe('Disabled State', () => {
    it('applies disabled styling when disabled is true', () => {
      render(<FormSelect {...defaultProps} disabled />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toBeDisabled();
      expect(select).toHaveClass('opacity-60', 'cursor-not-allowed');
    });

    it('applies dark mode disabled styling', () => {
      render(<FormSelect {...defaultProps} disabled />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('dark:bg-gray-950');
    });

    it('prevents selection changes when disabled', async () => {
      const mockOnChange = jest.fn();
      render(<FormSelect {...defaultProps} disabled onChange={mockOnChange} />);
      
      const select = screen.getByLabelText('Test Select');
      await userEvent.selectOptions(select, 'option2');
      
      expect(mockOnChange).not.toHaveBeenCalled();
    });

    it('applies disabled cursor styling', () => {
      render(<FormSelect {...defaultProps} disabled />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('cursor-not-allowed');
    });
  });

  describe('Focus and Styling', () => {
    it('applies focus styles when select is focused', async () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      select.focus();
      
      expect(select).toHaveClass('focus:ring-2', 'focus:ring-blue-500/20');
    });

    it('applies dark mode focus styling', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('dark:focus:ring-blue-400/20', 'dark:focus:border-blue-400');
    });

    it('applies hover styles on hover', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('hover:border-gray-400');
    });

    it('applies dark mode hover styling', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('dark:hover:border-gray-500');
    });

    it('applies transition classes', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('transition-all', 'duration-200', 'ease-in-out');
    });

    it('applies cursor pointer when not disabled', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('cursor-pointer');
    });
  });

  describe('Dark Mode Support', () => {
    it('applies dark mode classes', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('dark:bg-gray-900', 'dark:border-gray-800');
    });

    it('applies dark mode text styling', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('dark:text-white');
    });

    it('applies dark mode to chevron icon', () => {
      render(<FormSelect {...defaultProps} />);
      
      const chevronIcon = screen.getByTestId('chevron-down-icon');
      expect(chevronIcon).toHaveClass('dark:text-gray-500');
    });
  });

  describe('Icon Styling', () => {
    it('applies proper icon positioning', () => {
      render(<FormSelect {...defaultProps} />);
      
      const iconContainer = screen.getByTestId('chevron-down-icon').parentElement;
      expect(iconContainer).toHaveClass('absolute', 'inset-y-0', 'right-0', 'pr-3');
    });

    it('applies icon sizing', () => {
      render(<FormSelect {...defaultProps} />);
      
      const chevronIcon = screen.getByTestId('chevron-down-icon');
      expect(chevronIcon).toHaveClass('h-5', 'w-5');
    });

    it('applies icon colors', () => {
      render(<FormSelect {...defaultProps} />);
      
      const chevronIcon = screen.getByTestId('chevron-down-icon');
      expect(chevronIcon).toHaveClass('text-gray-400');
    });

    it('makes icon non-interactive', () => {
      render(<FormSelect {...defaultProps} />);
      
      const iconContainer = screen.getByTestId('chevron-down-icon').parentElement;
      expect(iconContainer).toHaveClass('pointer-events-none');
    });
  });

  describe('Ref Forwarding', () => {
    it('forwards ref correctly', () => {
      const ref = React.createRef();
      render(<FormSelect {...defaultProps} ref={ref} />);
      
      expect(ref.current).toBeInstanceOf(HTMLSelectElement);
    });
  });

  describe('Additional Props', () => {
    it('passes through additional props', () => {
      render(<FormSelect {...defaultProps} data-testid="custom-select" name="category" />);
      
      const select = screen.getByTestId('custom-select');
      expect(select).toHaveAttribute('name', 'category');
    });

    it('applies custom attributes', () => {
      render(<FormSelect {...defaultProps} autoComplete="off" multiple />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveAttribute('autoComplete', 'off');
      expect(select).toHaveAttribute('multiple');
    });
  });

  describe('Accessibility', () => {
    it('has proper label association', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toBeInTheDocument();
    });

    it('supports keyboard navigation', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveAttribute('tabIndex', '0');
    });

    it('has proper focus management', () => {
      render(<FormSelect {...defaultProps} />);
      
      const select = screen.getByLabelText('Test Select');
      select.focus();
      
      expect(select).toHaveFocus();
    });

    it('has proper ARIA attributes', () => {
      render(<FormSelect {...defaultProps} required />);
      
      const select = screen.getByRole('combobox', { name: /test select/i });
      expect(select).toHaveAttribute('required');
    });
  });

  describe('Edge Cases', () => {
    it('handles very long option labels', () => {
      const longOptions = [
        { value: 'long1', label: 'a'.repeat(1000) },
        { value: 'long2', label: 'b'.repeat(1000) }
      ];
      
      render(<FormSelect {...defaultProps} options={longOptions} />);
      
      expect(screen.getByText('a'.repeat(1000))).toBeInTheDocument();
      expect(screen.getByText('b'.repeat(1000))).toBeInTheDocument();
    });

    it('handles special characters in option labels', () => {
      const specialOptions = [
        { value: 'special1', label: 'Option with @#$%^&*() characters' },
        { value: 'special2', label: 'Option with <script>alert("xss")</script>' }
      ];
      
      render(<FormSelect {...defaultProps} options={specialOptions} />);
      
      expect(screen.getByText('Option with @#$%^&*() characters')).toBeInTheDocument();
      expect(screen.getByText('Option with <script>alert("xss")</script>')).toBeInTheDocument();
    });

    it('handles unicode characters in option labels', () => {
      const unicodeOptions = [
        { value: 'unicode1', label: 'Option with unicode: 🚀🎉🌟' },
        { value: 'unicode2', label: 'Another unicode: 🌟🎉🚀' }
      ];
      
      render(<FormSelect {...defaultProps} options={unicodeOptions} />);
      
      expect(screen.getByText('Option with unicode: 🚀🎉🌟')).toBeInTheDocument();
      expect(screen.getByText('Another unicode: 🌟🎉🚀')).toBeInTheDocument();
    });

    it('handles empty string values', () => {
      const emptyValueOptions = [
        { value: '', label: 'Empty Value' },
        { value: 'option1', label: 'Option 1' }
      ];
      
      render(<FormSelect {...defaultProps} options={emptyValueOptions} placeholder="" />);
      
      const select = screen.getByLabelText('Test Select');
      const emptyOption = select.querySelector('option[value=""]');
      
      expect(emptyOption).toBeInTheDocument();
      expect(emptyOption).toHaveTextContent('Empty Value');
    });

    it('handles null and undefined values in options', () => {
      const nullOptions = [
        { value: null, label: 'Null Value' },
        { value: undefined, label: 'Undefined Value' },
        { value: 'option1', label: 'Option 1' }
      ];
      
      render(<FormSelect {...defaultProps} options={nullOptions} placeholder="" />);
      
      const select = screen.getByLabelText('Test Select');
      // Component converts null/undefined values to empty strings
      const emptyValueOptions = select.querySelectorAll('option[value=""]');
      
      // Both null and undefined values are converted to empty strings
      expect(emptyValueOptions).toHaveLength(2);
      expect(emptyValueOptions[0]).toHaveTextContent('Null Value');
      expect(emptyValueOptions[1]).toHaveTextContent('Undefined Value');
    });
  });

  describe('Performance', () => {
    it('renders without performance issues with large options array', () => {
      const largeOptions = Array.from({ length: 1000 }, (_, i) => ({
        value: `option${i}`,
        label: `Option ${i}`
      }));
      
      render(<FormSelect {...defaultProps} options={largeOptions} />);
      
      expect(screen.getByText('Option 0')).toBeInTheDocument();
      expect(screen.getByText('Option 999')).toBeInTheDocument();
    });

    it('handles rapid selection changes', async () => {
      const mockOnChange = jest.fn();
      render(<FormSelect {...defaultProps} onChange={mockOnChange} />);
      
      const select = screen.getByLabelText('Test Select');
      
      // Rapid selection changes
      for (let i = 0; i < 10; i++) {
        await userEvent.selectOptions(select, `option${(i % 3) + 1}`);
      }
      
      expect(mockOnChange).toHaveBeenCalled();
    });

    it('renders without performance issues with large className', () => {
      const largeClassName = 'class1 class2 class3 class4 class5 class6 class7 class8 class9 class10';
      render(<FormSelect {...defaultProps} className={largeClassName} />);
      
      const select = screen.getByLabelText('Test Select');
      expect(select).toHaveClass('class1', 'class10');
    });
  });

  describe('Integration', () => {
    it('works with form validation libraries', () => {
      render(<FormSelect {...defaultProps} required aria-describedby="error-message" />);
      
      const select = screen.getByRole('combobox', { name: /test select/i });
      expect(select).toHaveAttribute('required');
      expect(select).toHaveAttribute('aria-describedby', 'error-message');
    });

    it('maintains proper DOM structure', () => {
      const { container } = render(<FormSelect {...defaultProps} />);
      
      const wrapper = container.querySelector('.space-y-2');
      expect(wrapper).toBeInTheDocument();
      
      const label = wrapper.querySelector('label');
      expect(label).toBeInTheDocument();
      
      const relativeContainer = wrapper.querySelector('.relative');
      expect(relativeContainer).toBeInTheDocument();
      
      const select = relativeContainer.querySelector('select');
      expect(select).toBeInTheDocument();
      
      const icon = relativeContainer.querySelector('[data-testid="chevron-down-icon"]');
      expect(icon).toBeInTheDocument();
    });
  });
});
