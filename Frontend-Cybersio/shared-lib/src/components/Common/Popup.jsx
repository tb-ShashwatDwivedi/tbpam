import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const Popup = ({
    isOpen,
    onClose,
    title,
    children,
    width = 'max-w-md',
    height = 'max-h-96',
    position = 'center',
    showCloseButton = true,
    className = '',
    ...props
}) => {
    const popupRef = useRef(null);

    // Close popup when clicking outside
    useEffect(() => {
        // const handleClickOutside = (event) => {
        //     if (isOpen && popupRef.current && !popupRef.current.contains(event.target)) {
        //         onClose();
        //     }
        // };
        const handleEscape = (event) => {
            if (event.key === 'Escape' && isOpen) {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener('keydown', handleEscape);
        }

        if (isOpen) {
            // document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            // document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isOpen, onClose]);

   

    if (!isOpen) return null;

    const getPositionClasses = () => {
        switch (position) {
            case 'top-left':
                return 'top-4 left-4';
            case 'top-right':
                return 'top-4 right-4';
            case 'bottom-left':
                return 'bottom-4 left-4';
            case 'bottom-right':
                return 'bottom-4 right-4';
            case 'top':
                return 'top-4 left-1/2 transform -translate-x-1/2';
            case 'bottom':
                return 'bottom-4 left-1/2 transform -translate-x-1/2';
            case 'left':
                return 'left-4 top-1/2 transform -translate-y-1/2';
            case 'right':
                return 'right-4 top-1/2 transform -translate-y-1/2';
            default: // center
                return 'top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2';
        }
    };

    return (
        <>
            {/* Backdrop */}
            <div 
                className="fixed inset-0 bg-black/50  z-40 transition-opacity duration-200" 
                onClick={onClose}
            />
            
            {/* Popup */}
            <div className={`fixed z-50 ${getPositionClasses()} ${className}`} {...props}>
                <div
                    ref={popupRef}
                    className={`${width} ${height} theme-bg-primary theme-border-primary border rounded-lg shadow-xl overflow-hidden flex flex-col`}
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Header */}
                    {title && (
                        <div className="px-6 py-4 border-b theme-border-primary flex items-center justify-between">
                            <h3 className="text-lg font-semibold theme-text-primary">{title}</h3>
                            {showCloseButton && (
                                <button
                                    onClick={onClose}
                                    className="p-1 rounded-md theme-text-secondary hover:theme-bg-tertiary transition-colors"
                                    title="Close"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            )}
                        </div>
                    )}

                    {/* Content */}
                    <div className="p-6 overflow-auto flex-1 max-h-96">
                        {children}
                    </div>
                </div>
            </div>
        </>
    );
};

export default Popup; 