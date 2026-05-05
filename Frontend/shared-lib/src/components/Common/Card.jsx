import React from 'react';

const Card = ({ 
  children, 
  className = '', 
  padding = 'p-4', 
  fullWidth = false, 
  fullHeight = false,
  hover = false,
  clickable = false,
  onClick = null,
  ...props 
}) => {
  const baseClasses = [
    'rounded-lg shadow-sm',
    'bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/40 dark:to-indigo-900/40',
    'border border-blue-300 dark:border-blue-800',
    padding,
    fullWidth ? 'w-full' : '',
    fullHeight ? 'h-full' : '',
    hover ? 'hover:theme-shadow-lg transition-shadow duration-200' : '',
    clickable ? 'cursor-pointer hover:theme-bg-tertiary transition-colors duration-200' : '',
    className
  ].filter(Boolean).join(' ');

  const Component = clickable ? 'button' : 'div';

  return (
    <Component 
      className={baseClasses}
      onClick={onClick}
      {...props}
    >
      {children}
    </Component>
  );
};

export default Card; 