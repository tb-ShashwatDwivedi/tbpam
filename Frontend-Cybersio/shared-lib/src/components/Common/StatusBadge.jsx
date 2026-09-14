import React from 'react';

export default function StatusBadge({ status, variant = 'default' }) {
  const getVariantClasses = (variantType) => {
    switch (variantType) {
      case 'success':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'warning':
        return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
      case 'error':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      case 'info':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-950 dark:text-gray-200';
    }
  };

  const getStatusVariant = (status) => {
    const normalizedStatus = status.toLowerCase();
    if (normalizedStatus.includes('up to date') || normalizedStatus.includes('completed') || normalizedStatus.includes('online')) {
      return 'success';
    }
    if (normalizedStatus.includes('pending') || normalizedStatus.includes('progress')) {
      return 'warning';
    }
    if (normalizedStatus.includes('failed') || normalizedStatus.includes('error') || normalizedStatus.includes('offline')) {
      return 'error';
    }
    if (normalizedStatus.includes('critical') || normalizedStatus.includes('high')) {
      return 'error';
    }
    return 'default';
  };

  const finalVariant = variant === 'default' ? getStatusVariant(status) : variant;

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getVariantClasses(finalVariant)}`}>
      {status}
    </span>
  );
}