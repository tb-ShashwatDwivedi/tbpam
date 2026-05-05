import React, { useState, useEffect, useRef } from 'react';
import { Info, MessageCircleQuestionMark, X } from 'lucide-react';

const InfoPopover = ({
  children,
  tooltipText = "Click to view info",
  title = "Information",
  iconClassName = "w-4 h-4 text-gray-500 hover:text-blue-500 cursor-pointer transition",
  popoverClassName = "",
  containerClassName = "relative",
  position = "right", // right, left, top, bottom
  width = "w-96",
  showCloseButton = false,
  onOpenChange
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef(null);

  const handleToggle = () => {
    const newState = !isOpen;
    setIsOpen(newState);
    if (onOpenChange) {
      onOpenChange(newState);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    if (onOpenChange) {
      onOpenChange(false);
    }
  };

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target)) {
        handleClose();
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const getPositionClasses = () => {
    switch (position) {
      case 'left':
        return 'right-0 top-10';
      case 'top':
        return 'bottom-10 left-1/2 -translate-x-1/2';
      case 'bottom':
        return 'top-10 left-1/2 -translate-x-1/2';
      case 'right':
      default:
        return 'right-0 top-10';
    }
  };

  const getTooltipPositionClasses = () => {
    switch (position) {
      case 'left':
        return 'absolute -bottom-8 left-0';
      case 'top':
        return 'absolute -top-8 left-1/2 -translate-x-1/2';
      case 'bottom':
        return 'absolute -bottom-8 left-1/2 -translate-x-1/2';
      case 'right':
      default:
        return 'absolute -bottom-8 right-0';
    }
  };

  return (
    <div className={containerClassName} ref={popoverRef}>
      <div className="group">
        <Info 
          className={iconClassName}
          onClick={handleToggle}
        />
        {!isOpen && (
          <span className={`${getTooltipPositionClasses()} 
               px-2 py-1 text-xs bg-black text-white rounded opacity-0 
               group-hover:opacity-100 transition pointer-events-none whitespace-nowrap z-50`}>
            {tooltipText}
          </span>
        )}
      </div>

      {isOpen && (
        <div className={`absolute ${getPositionClasses()} ${width} p-4 bg-white dark:bg-gray-800 
            shadow-xl rounded-lg border border-gray-200 dark:border-gray-700
            text-sm z-50 max-h-[80vh] overflow-y-auto ${popoverClassName}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="font-semibold text-gray-800 dark:text-gray-100">
              {title}
            </div>
            {showCloseButton && (
              <button
                onClick={handleClose}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div>
            {children}
          </div>
        </div>
      )}
    </div>
  );
};

export default InfoPopover;

