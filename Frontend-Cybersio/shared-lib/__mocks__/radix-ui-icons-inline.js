// Simple mock for @radix-ui/react-icons
module.exports = {
  ExclamationTriangleIcon: ({ className, ...props }) => 
    React.createElement('div', { 
      'data-testid': 'exclamation-triangle-icon', 
      className, 
      ...props 
    })
};
