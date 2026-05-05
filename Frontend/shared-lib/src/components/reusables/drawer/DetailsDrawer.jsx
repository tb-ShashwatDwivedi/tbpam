// import React from 'react';
// import * as Sheet from '@radix-ui/react-dialog';
// // import { useDarkMode } from '../../../context/DarkModeContext';
// import { Theme } from '@radix-ui/themes';

// const DetailsDrawer = ({
//     open,
//     onClose,
//     children,
//     anchor = 'right',
//     width = '50vw',
// }) => {
//     // const { v5theme } = useDarkMode();

//     const sidePosition = {
//         right: { right: 0, top: 0, bottom: 0 },
//         left: { left: 0, top: 0, bottom: 0 },
//         top: { top: 0, left: 0, right: 0 },
//         bottom: { bottom: 0, left: 0, right: 0 },
//     };

//     return (
//         <Theme>
//             <Sheet.Root open={open} onOpenChange={onClose}>
//                 <Sheet.Portal>
//                     <Sheet.Overlay className="drawer-overlay" />
//                     <Sheet.Content
//                         className="drawer-content"
//                         style={{
//                             ...sidePosition[anchor],
//                             position: 'fixed',
//                             width: anchor === 'left' || anchor === 'right' ? width : '100%',
//                             height: anchor === 'top' || anchor === 'bottom' ? width : '100%',
//                             minWidth: anchor === 'left' || anchor === 'right' ? '400px' : undefined,
//                             padding: '20px',
//                             backgroundColor:
//                                 '#fff',
//                             overflowY: 'auto',
//                             zIndex: 1000,
//                         }}
//                     >
//                         {children}
//                     </Sheet.Content>
//                 </Sheet.Portal>
//             </Sheet.Root>
//         </Theme>
//     );
// };

// export default DetailsDrawer;
import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const DetailsDrawer = ({
    isOpen,
    onClose,
    title,
    children,
    anchor = 'right',
    width = '50vw',
    minWidth = '400px',
    showCloseButton = true,
    className = '',
    ...props
}) => {
    const drawerRef = useRef(null);

    // Close drawer when pressing Escape
    useEffect(() => {
        const handleEscape = (event) => {
            if (event.key === 'Escape' && isOpen) {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener('keydown', handleEscape);
        }

        return () => {
            document.removeEventListener('keydown', handleEscape);
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const getAnchorClasses = () => {
        switch (anchor) {
            case 'left':
                return 'left-0 top-0 h-full';
            case 'right':
                return 'right-0 top-0 h-full';
            case 'top':
                return 'top-0 left-0 w-full';
            case 'bottom':
                return 'bottom-0 left-0 w-full';
            default:
                return 'right-0 top-0 h-full';
        }
    };

    const getWidthClasses = () => {
        if (anchor === 'left' || anchor === 'right') {
            // Handle common width values
            if (width === '50vw') return 'w-[50vw]';
            if (width === '40vw') return 'w-[40vw]';
            if (width === '60vw') return 'w-[60vw]';
            if (width === '70vw') return 'w-[70vw]';
            if (width === '80vw') return 'w-[80vw]';
            if (width === '90vw') return 'w-[90vw]';
            if (width === '100vw') return 'w-screen';
            
            // Handle pixel values
            if (width.endsWith('px')) return `w-[${width}]`;
            
            // Handle percentage values
            if (width.endsWith('%')) return `w-[${width}]`;
            
            // Handle rem/em values
            if (width.endsWith('rem') || width.endsWith('em')) return `w-[${width}]`;
            
            // Default fallback
            return 'w-[50vw]';
        }
        
        // For top/bottom anchors, handle height instead
        if (anchor === 'top' || anchor === 'bottom') {
            if (width === '50vh') return 'h-[50vh]';
            if (width === '40vh') return 'h-[40vh]';
            if (width === '60vh') return 'h-[60vh]';
            if (width === '70vh') return 'h-[70vh]';
            if (width === '80vh') return 'h-[80vh]';
            if (width === '90vh') return 'h-[90vh]';
            if (width === '100vh') return 'h-screen';
            
            // Handle pixel values
            if (width.endsWith('px')) return `h-[${width}]`;
            
            // Handle percentage values
            if (width.endsWith('%')) return `h-[${width}]`;
            
            // Handle rem/em values
            if (width.endsWith('rem') || width.endsWith('em')) return `h-[${width}]`;
            
            // Default fallback
            return 'h-[50vh]';
        }
        
        return 'w-[50vw]';
    };

    const getMinWidthClasses = () => {
        if (anchor === 'left' || anchor === 'right') {
            // Handle common min-width values
            if (minWidth === '400px') return 'min-w-[400px]';
            if (minWidth === '500px') return 'min-w-[500px]';
            if (minWidth === '600px') return 'min-w-[600px]';
            if (minWidth === '700px') return 'min-w-[700px]';
            if (minWidth === '800px') return 'min-w-[800px]';
            
            // Handle pixel values
            if (minWidth.endsWith('px')) return `min-w-[${minWidth}]`;
            
            // Handle percentage values
            if (minWidth.endsWith('%')) return `min-w-[${minWidth}]`;
            
            // Handle rem/em values
            if (minWidth.endsWith('rem') || minWidth.endsWith('em')) return `min-w-[${minWidth}]`;
            
            // Default fallback
            return 'min-w-[400px]';
        }
        
        // For top/bottom anchors, handle min-height instead
        if (anchor === 'top' || anchor === 'bottom') {
            if (minWidth === '400px') return 'min-h-[400px]';
            if (minWidth === '500px') return 'min-h-[500px]';
            if (minWidth === '600px') return 'min-h-[600px]';
            if (minWidth === '700px') return 'min-h-[700px]';
            if (minWidth === '800px') return 'min-h-[800px]';
            
            // Handle pixel values
            if (minWidth.endsWith('px')) return `min-h-[${minWidth}]`;
            
            // Handle percentage values
            if (minWidth.endsWith('%')) return `min-h-[${minWidth}]`;
            
            // Handle rem/em values
            if (minWidth.endsWith('rem') || minWidth.endsWith('em')) return `min-h-[${minWidth}]`;
            
            // Default fallback
            return 'min-h-[400px]';
        }
        
        return 'min-w-[400px]';
    };

   

    return (
        <>
            {/* Backdrop */}
            <div 
                className="h-full fixed inset-0 bg-black/50 z-40 transition-opacity duration-200" 
                onClick={onClose}
            />
            
            {/* Drawer */}
            <div 
                className={`fixed z-50  ${getAnchorClasses()} ${className}`} 
                {...props}
            >
                <div
                    ref={drawerRef}
                    className={`${getWidthClasses()} ${getMinWidthClasses()} h-screen theme-bg-primary theme-border-primary border-l shadow-xl overflow-hidden`}
                    onClick={(e) => e.stopPropagation()}
                >
                    {/* Header */}
                    {title && (
                        <div className="px-6 py-4 border-b theme-border-primary flex items-center justify-between flex-shrink-0">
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
                    <div className="flex-1 min-h-0 overflow-y-auto">
                        {children}
                    </div>
                </div>
            </div>
        </>
    );
};

export default DetailsDrawer;
