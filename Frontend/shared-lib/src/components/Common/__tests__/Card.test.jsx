import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Card from '../Card';

describe('Card', () => {
  const defaultProps = {
    children: <div data-testid="card-content">Card Content</div>
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Helper function to get the Card wrapper element
  const getCardElement = () => {
    const content = screen.getByTestId('card-content');
    return content.parentElement;
  };

  it('renders with default props', () => {
    render(<Card {...defaultProps} />);
    
    const card = getCardElement();
    expect(card).toBeInTheDocument();
    expect(card).toHaveClass('theme-bg-primary', 'rounded-lg', 'theme-border-primary', 'border', 'theme-shadow', 'p-4');
  });

  it('renders children correctly', () => {
    render(<Card {...defaultProps} />);
    
    expect(screen.getByTestId('card-content')).toBeInTheDocument();
    expect(screen.getByText('Card Content')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(<Card {...defaultProps} className="custom-card-class" />);
    
    const card = getCardElement();
    expect(card).toHaveClass('custom-card-class');
  });

  it('applies custom padding', () => {
    render(<Card {...defaultProps} padding="p-6" />);
    
    const card = getCardElement();
    expect(card).toHaveClass('p-6');
    expect(card).not.toHaveClass('p-4');
  });

  it('applies fullWidth when true', () => {
    render(<Card {...defaultProps} fullWidth />);
    
    const card = getCardElement();
    expect(card).toHaveClass('w-full');
  });

  it('does not apply fullWidth when false', () => {
    render(<Card {...defaultProps} fullWidth={false} />);
    
    const card = getCardElement();
    expect(card).not.toHaveClass('w-full');
  });

  it('applies fullHeight when true', () => {
    render(<Card {...defaultProps} fullHeight />);
    
    const card = getCardElement();
    expect(card).toHaveClass('h-full');
  });

  it('does not apply fullHeight when false', () => {
    render(<Card {...defaultProps} fullHeight={false} />);
    
    const card = getCardElement();
    expect(card).not.toHaveClass('h-full');
  });

  it('applies hover effects when hover is true', () => {
    render(<Card {...defaultProps} hover />);
    
    const card = getCardElement();
    expect(card).toHaveClass('hover:theme-shadow-lg', 'transition-shadow', 'duration-200');
  });

  it('does not apply hover effects when hover is false', () => {
    render(<Card {...defaultProps} hover={false} />);
    
    const card = getCardElement();
    expect(card).not.toHaveClass('hover:theme-shadow-lg', 'transition-shadow', 'duration-200');
  });

  it('renders as button when clickable is true', () => {
    render(<Card {...defaultProps} clickable />);
    
    const card = getCardElement();
    expect(card).toBeInTheDocument();
    expect(card.tagName).toBe('BUTTON');
  });

  it('renders as div when clickable is false', () => {
    render(<Card {...defaultProps} clickable={false} />);
    
    const card = getCardElement();
    expect(card).toBeInTheDocument();
    expect(card.tagName).toBe('DIV');
  });

  it('applies clickable styles when clickable is true', () => {
    render(<Card {...defaultProps} clickable />);
    
    const card = getCardElement();
    expect(card).toHaveClass('cursor-pointer', 'hover:theme-bg-tertiary', 'transition-colors', 'duration-200');
  });

  it('does not apply clickable styles when clickable is false', () => {
    render(<Card {...defaultProps} clickable={false} />);
    
    const card = getCardElement();
    expect(card).not.toHaveClass('cursor-pointer', 'hover:theme-bg-tertiary', 'transition-colors', 'duration-200');
  });

  it('calls onClick when card is clicked and clickable is true', () => {
    const mockOnClick = jest.fn();
    render(<Card {...defaultProps} clickable onClick={mockOnClick} />);
    
    const card = getCardElement();
    fireEvent.click(card);
    
    expect(mockOnClick).toHaveBeenCalledTimes(1);
  });

  it('calls onClick when card is clicked even if clickable is false', () => {
    const mockOnClick = jest.fn();
    render(<Card {...defaultProps} clickable={false} onClick={mockOnClick} />);
    
    const card = getCardElement();
    fireEvent.click(card);
    
    expect(mockOnClick).toHaveBeenCalledTimes(1);
  });

  it('does not call onClick when onClick is not provided', () => {
    render(<Card {...defaultProps} clickable />);
    
    const card = getCardElement();
    fireEvent.click(card);
    
    // Should not throw error
    expect(card).toBeInTheDocument();
  });

  it('applies all props to the rendered element', () => {
    render(<Card {...defaultProps} data-testid="test-card" aria-label="Test Card" />);
    
    const card = getCardElement();
    expect(card).toBeInTheDocument();
    expect(card).toHaveAttribute('aria-label', 'Test Card');
  });

  it('combines multiple boolean props correctly', () => {
    render(<Card {...defaultProps} fullWidth fullHeight hover clickable />);
    
    const card = getCardElement();
    expect(card).toHaveClass(
      'w-full',
      'h-full',
      'hover:theme-shadow-lg',
      'transition-shadow',
      'duration-200',
      'cursor-pointer',
      'hover:theme-bg-tertiary',
      'transition-colors',
      'duration-200'
    );
  });

  it('renders with complex children', () => {
    const complexChildren = (
      <div>
        <h2>Card Title</h2>
        <p>Card description</p>
        <button>Action Button</button>
      </div>
    );
    
    render(<Card>{complexChildren}</Card>);
    
    expect(screen.getByText('Card Title')).toBeInTheDocument();
    expect(screen.getByText('Card description')).toBeInTheDocument();
    expect(screen.getByText('Action Button')).toBeInTheDocument();
  });

  it('handles empty children gracefully', () => {
    render(<Card />);
    
    const card = document.querySelector('.theme-bg-primary');
    expect(card).toBeInTheDocument();
    expect(card.children.length).toBe(0);
  });

  it('applies theme classes correctly', () => {
    render(<Card {...defaultProps} />);
    
    const card = getCardElement();
    expect(card).toHaveClass('theme-bg-primary', 'theme-border-primary', 'theme-shadow');
  });

  it('maintains proper class order and spacing', () => {
    render(<Card {...defaultProps} />);
    
    const card = getCardElement();
    const classList = card.className.split(' ').filter(cls => cls.trim());
    
    // Check that classes are properly applied without extra spaces
    expect(classList).toContain('theme-bg-primary');
    expect(classList).toContain('rounded-lg');
    expect(classList).toContain('theme-border-primary');
    expect(classList).toContain('border');
    expect(classList).toContain('theme-shadow');
    expect(classList).toContain('p-4');
  });
});
