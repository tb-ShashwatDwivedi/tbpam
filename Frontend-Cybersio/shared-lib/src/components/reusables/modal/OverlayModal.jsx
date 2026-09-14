import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Button, Flex, Box, Heading } from '@radix-ui/themes';
import { Cross2Icon } from '@radix-ui/react-icons';

const OverlayModal = ({
  children,
  open,
  handleClose,
  handleOpen,
  buttonText,
  title,
  contained,
  variant,
}) => {
  return (
    <>
      <Button
        onClick={handleOpen}
        variant={variant || (contained ? 'solid' : 'soft')}
        style={{ marginLeft: 'auto', fontSize: '12px' }}
      >
        {buttonText}
      </Button>

      <Dialog.Root open={open} onOpenChange={(open) => !open && handleClose()}>
        <Dialog.Portal>
          <Dialog.Overlay
            style={{
              backgroundColor: 'rgba(0,0,0,0.5)',
              position: 'fixed',
              inset: 0,
              zIndex: 1000,
            }}
          />
          <Dialog.Content
            style={{
              position: 'fixed',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              backgroundColor: 'white',
              border: '2px solid #000',
              boxShadow: '0px 4px 30px rgba(0,0,0,0.2)',
              padding: '1.5rem',
              minWidth: '50%',
              maxWidth: '90%',
              maxHeight: '80vh',
              overflow: 'auto',
              zIndex: 1001,
            }}
          >
            <Flex justify="between" align="center" mb="3">
              <Heading as="h3" size="5" style={{ textAlign: 'center' }}>
                {title}
              </Heading>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="2"
                  onClick={handleClose}
                  style={{ marginLeft: '1rem' }}
                >
                  <Cross2Icon />
                </Button>
              </Dialog.Close>
            </Flex>
            <Box>{children}</Box>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
};

export default OverlayModal;
