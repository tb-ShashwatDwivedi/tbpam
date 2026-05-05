import React, { useEffect } from 'react';
import { ToastProvider, ToastViewport, Toast as RadixToast, ToastTitle, ToastDescription, ToastClose } from '@radix-ui/react-toast';
import { CheckCircledIcon } from '@radix-ui/react-icons';

export default function Toast({ message, is_show }) {
  const [open, setOpen] = React.useState(false);

  useEffect(() => {
    if (is_show) {
      setOpen(true);
      const timer = setTimeout(() => {
        setOpen(false);
      }, 3000); // Auto hide duration
      return () => clearTimeout(timer);
    }
  }, [is_show]);

  const handleClose = () => {
    setOpen(false);
  };

  return (
    <ToastProvider>
      <RadixToast
        open={open}
        onOpenChange={setOpen}
        duration={3000}
        variant="surface"
        style={{ maxWidth: 400 }}
      >
        <ToastTitle>
          <CheckCircledIcon style={{ marginRight: 8 }} />
          Success
        </ToastTitle>
        <ToastDescription>{message}</ToastDescription>
        <ToastClose onClick={handleClose} />
      </RadixToast>
      <ToastViewport />
    </ToastProvider>
  );
}
