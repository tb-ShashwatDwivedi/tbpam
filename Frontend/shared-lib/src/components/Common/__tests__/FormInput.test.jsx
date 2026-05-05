import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { Eye, EyeOff } from 'lucide-react';
import FormInput from '../FormInput';

// Mock lucide-react icons
jest.mock('lucide-react', () => ({
  Eye: ({ className, ...props }) => <div data-testid="eye-icon" className={className} {...props} />,
  EyeOff: ({ className, ...props }) => <div data-testid="eye-off-icon" className={className} {...props} />
}));

describe('FormInput', () => {
  const defaultProps = {
    label: 'Test Input',
    type: 'text',
    placeholder: 'Enter text',
    value: '',
    onChange: jest.fn(),
    onBlur: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('renders with default props', () => {
    render(<FormInput {...defaultProps} />);
    
    expect(screen.getByLabelText('Test Input')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter text')).toBeInTheDocument();
  });

  it('renders without label when not provided', () => {
    const { label, ...propsWithoutLabel } = defaultProps;
    render(<FormInput {...propsWithoutLabel} />);
    
    expect(screen.queryByText('Test Input')).not.toBeInTheDocument();
  });

  it('shows required indicator when required is true', () => {
    render(<FormInput {...defaultProps} required />);
    
    expect(screen.getByText('*')).toBeInTheDocument();
    expect(screen.getByText('*')).toHaveClass('text-red-500');
  });

  it('applies error styling when error is provided', () => {
    render(<FormInput {...defaultProps} error="This field is required" />);
    
    const input = screen.getByLabelText('Test Input');
    expect(input).toHaveClass('border-red-500');
    expect(screen.getByText('⚠')).toBeInTheDocument();
    expect(screen.getByText('This field is required')).toBeInTheDocument();
  });

  it('applies disabled styling when disabled is true', () => {
    render(<FormInput {...defaultProps} disabled />);
    
    const input = screen.getByLabelText('Test Input');
    expect(input).toBeDisabled();
    expect(input).toHaveClass('opacity-60', 'cursor-not-allowed');
  });

  it('calls onChange when input value changes', () => {
    const mockOnChange = jest.fn();
    render(<FormInput {...defaultProps} onChange={mockOnChange} />);
    
    const input = screen.getByLabelText('Test Input');
    fireEvent.change(input, { target: { value: 'new value' } });
    
    expect(mockOnChange).toHaveBeenCalledTimes(1);
  });

  it('calls onBlur when input loses focus', () => {
    const mockOnBlur = jest.fn();
    render(<FormInput {...defaultProps} onBlur={mockOnBlur} />);
    
    const input = screen.getByLabelText('Test Input');
    fireEvent.blur(input);
    
    expect(mockOnBlur).toHaveBeenCalledTimes(1);
  });

  it('renders with icon when provided', () => {
    const MockIcon = () => <div data-testid="mock-icon">Icon</div>;
    render(<FormInput {...defaultProps} icon={MockIcon} />);
    
    expect(screen.getByTestId('mock-icon')).toBeInTheDocument();
    const input = screen.getByLabelText('Test Input');
    expect(input).toHaveClass('pl-10');
  });

  it('renders password toggle when showPasswordToggle is true', () => {
    render(
      <FormInput 
        {...defaultProps} 
        showPasswordToggle 
        showPassword={false}
        onTogglePassword={jest.fn()}
      />
    );
    
    expect(screen.getByTestId('eye-icon')).toBeInTheDocument();
    expect(screen.queryByTestId('eye-off-icon')).not.toBeInTheDocument();
  });

  it('toggles password visibility when toggle button is clicked', () => {
    const mockOnTogglePassword = jest.fn();
    render(
      <FormInput 
        {...defaultProps} 
        showPasswordToggle 
        showPassword={false}
        onTogglePassword={mockOnTogglePassword}
      />
    );
    
    const toggleButton = screen.getByTestId('eye-icon').closest('button');
    fireEvent.click(toggleButton);
    
    expect(mockOnTogglePassword).toHaveBeenCalledTimes(1);
  });

  it('shows correct icon based on password visibility state', () => {
    const { rerender } = render(
      <FormInput 
        {...defaultProps} 
        showPasswordToggle 
        showPassword={false}
        onTogglePassword={jest.fn()}
      />
    );
    
    expect(screen.getByTestId('eye-icon')).toBeInTheDocument();
    
    rerender(
      <FormInput 
        {...defaultProps} 
        showPasswordToggle 
        showPassword={true}
        onTogglePassword={jest.fn()}
      />
    );
    
    expect(screen.getByTestId('eye-off-icon')).toBeInTheDocument();
  });

  it('renders with different sizes', () => {
    const sizes = ['sm', 'md', 'lg'];
    
    sizes.forEach(size => {
      const { container } = render(<FormInput {...defaultProps} size={size} />);
      const input = container.querySelector('input');
      
      if (size === 'sm') expect(input).toHaveClass('px-3', 'py-2', 'text-sm');
      if (size === 'md') expect(input).toHaveClass('px-4', 'py-3', 'text-base');
      if (size === 'lg') expect(input).toHaveClass('px-4', 'py-4', 'text-lg');
    });
  });

  it('renders help text when provided and no error', () => {
    render(<FormInput {...defaultProps} helpText="This is helpful information" />);
    
    expect(screen.getByText('This is helpful information')).toBeInTheDocument();
    expect(screen.getByText('This is helpful information')).toHaveClass('text-gray-500');
  });

  it('does not render help text when error is present', () => {
    render(
      <FormInput 
        {...defaultProps} 
        error="This field is required"
        helpText="This is helpful information" 
      />
    );
    
    expect(screen.queryByText('This is helpful information')).not.toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(<FormInput {...defaultProps} className="custom-input" />);
    
    const input = screen.getByLabelText('Test Input');
    expect(input).toHaveClass('custom-input');
  });

  it('forwards ref correctly', () => {
    const ref = React.createRef();
    render(<FormInput {...defaultProps} ref={ref} />);
    
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });

  it('passes through additional props', () => {
    render(<FormInput {...defaultProps} data-testid="custom-input" maxLength={10} />);
    
    const input = screen.getByTestId('custom-input');
    expect(input).toHaveAttribute('maxLength', '10');
  });

  it('renders with correct input type based on showPasswordToggle', () => {
    const { rerender } = render(
      <FormInput 
        {...defaultProps} 
        showPasswordToggle 
        showPassword={false}
        onTogglePassword={jest.fn()}
      />
    );
    
    let input = screen.getByLabelText('Test Input');
    expect(input).toHaveAttribute('type', 'password');
    
    rerender(
      <FormInput 
        {...defaultProps} 
        showPasswordToggle 
        showPassword={true}
        onTogglePassword={jest.fn()}
      />
    );
    
    input = screen.getByLabelText('Test Input');
    expect(input).toHaveAttribute('type', 'text');
  });
});
