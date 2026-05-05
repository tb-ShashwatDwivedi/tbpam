import React from 'react';
import { render, screen } from '@testing-library/react';
import LoadingSpinner, { SkeletonLoader, CardSkeleton, PageSkeleton } from '../LoadingSpinner';

describe('LoadingSpinner', () => {
  const defaultProps = {
    size: 'md',
    text: 'Loading...',
    className: ''
  };

  it('renders with default props', () => {
    render(<LoadingSpinner />);
    
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.getByText('Loading...')).toHaveClass('text-base');
  });

  it('renders with custom size', () => {
    render(<LoadingSpinner size="lg" />);
    
    const spinner = screen.getByText('Loading...').closest('div').querySelector('.animate-spin');
    expect(spinner).toHaveClass('w-12 h-12');
  });

  it('renders with custom text', () => {
    render(<LoadingSpinner text="Please wait..." />);
    
    expect(screen.getByText('Please wait...')).toBeInTheDocument();
  });

  it('renders without text when text prop is empty', () => {
    render(<LoadingSpinner text="" />);
    
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(<LoadingSpinner className="custom-class" />);
    
    const container = screen.getByText('Loading...').closest('div');
    expect(container).toHaveClass('custom-class');
  });

  it('renders all size variants correctly', () => {
    const sizes = ['sm', 'md', 'lg', 'xl'];
    
    sizes.forEach(size => {
      const { container } = render(<LoadingSpinner size={size} />);
      const spinner = container.querySelector('.animate-spin');
      
      if (size === 'sm') expect(spinner).toHaveClass('w-4 h-4');
      if (size === 'md') expect(spinner).toHaveClass('w-8 h-8');
      if (size === 'lg') expect(spinner).toHaveClass('w-12 h-12');
      if (size === 'xl') expect(spinner).toHaveClass('w-16 h-16');
    });
  });

  it('renders with correct text sizes for different spinner sizes', () => {
    const { container } = render(<LoadingSpinner size="xl" />);
    const text = container.querySelector('p');
    
    expect(text).toHaveClass('text-xl');
  });
});

describe('SkeletonLoader', () => {
  it('renders with default props', () => {
    render(<SkeletonLoader />);
    
    const skeletonItems = document.querySelectorAll('.animate-pulse');
    expect(skeletonItems.length).toBeGreaterThan(0);
  });

  it('renders specified number of rows', () => {
    render(<SkeletonLoader rows={3} />);
    
    const skeletonRows = document.querySelectorAll('.mb-4');
    expect(skeletonRows).toHaveLength(3);
  });

  it('applies custom className', () => {
    render(<SkeletonLoader className="custom-skeleton" />);
    
    const container = document.querySelector('.animate-pulse');
    expect(container).toHaveClass('custom-skeleton');
  });

  it('renders skeleton structure correctly', () => {
    render(<SkeletonLoader rows={1} />);
    
    const avatar = document.querySelector('.w-12.h-12');
    const titleBar = document.querySelector('.h-4.w-3\\/4');
    const subtitleBar = document.querySelector('.h-3.w-1\\/2');
    
    expect(avatar).toBeInTheDocument();
    expect(titleBar).toBeInTheDocument();
    expect(subtitleBar).toBeInTheDocument();
  });
});

describe('CardSkeleton', () => {
  it('renders with default props', () => {
    render(<CardSkeleton />);
    
    const card = document.querySelector('.bg-white.dark\\:bg-gray-900');
    expect(card).toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(<CardSkeleton className="custom-card" />);
    
    const card = document.querySelector('.bg-white.dark\\:bg-gray-900');
    expect(card).toHaveClass('custom-card');
  });

  it('renders card structure correctly', () => {
    render(<CardSkeleton />);
    
    const header = document.querySelector('.flex.items-center.space-x-4');
    const content = document.querySelector('.space-y-3');
    
    expect(header).toBeInTheDocument();
    expect(content).toBeInTheDocument();
  });
});

describe('PageSkeleton', () => {
  it('renders page skeleton structure', () => {
    render(<PageSkeleton />);
    
    const header = document.querySelector('.flex.justify-between.items-center');
    const content = document.querySelector('.grid.grid-cols-1.md\\:grid-cols-3');
    const table = document.querySelector('.bg-white.dark\\:bg-gray-900.rounded-lg.shadow');
    
    expect(header).toBeInTheDocument();
    expect(content).toBeInTheDocument();
    expect(table).toBeInTheDocument();
  });

  it('renders correct number of card skeletons', () => {
    render(<PageSkeleton />);
    
    // Check for the 3 CardSkeleton components in the content grid
    const contentGrid = document.querySelector('.grid.grid-cols-1.md\\:grid-cols-3');
    const contentCards = contentGrid.querySelectorAll('.bg-white.dark\\:bg-gray-900.rounded-lg.shadow');
    expect(contentCards).toHaveLength(3);
    
    // Check that the table skeleton exists and has the SkeletonLoader inside
    // The table skeleton is the last element with these classes
    const allSkeletons = document.querySelectorAll('.bg-white.dark\\:bg-gray-900.rounded-lg.shadow');
    const tableSkeleton = allSkeletons[allSkeletons.length - 1]; // Last one is the table
    const skeletonLoader = tableSkeleton.querySelector('.animate-pulse');
    expect(skeletonLoader).toBeInTheDocument();
  });

  it('renders header skeleton elements', () => {
    render(<PageSkeleton />);
    
    const titleBar = document.querySelector('.h-8.w-48');
    const subtitleBar = document.querySelector('.h-4.w-64');
    const actionButton = document.querySelector('.h-10.w-32');
    
    expect(titleBar).toBeInTheDocument();
    expect(subtitleBar).toBeInTheDocument();
    expect(actionButton).toBeInTheDocument();
  });
});
