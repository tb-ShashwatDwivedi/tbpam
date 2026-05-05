import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Button, Text, Flex, Heading } from '@radix-ui/themes';

const CustomDialog = ({ open, handleClose, heading, body, buttonsReqd, children }) => {
    return (
        <Dialog.Root open={open} onOpenChange={handleClose}>
            <Dialog.Portal>
                <Dialog.Overlay className="dialog-overlay" />
                <Dialog.Content className="dialog-content" style={{ maxWidth: '720px', width: '100%' }}>
                    {heading && (
                        <Dialog.Title asChild>
                            <Heading size="5" mb="3">{heading}</Heading>
                        </Dialog.Title>
                    )}

                    <Dialog.Description asChild>
                        <>
                            {body && (
                                <Text as="p" mb="3" color="gray">
                                    {body}
                                </Text>
                            )}
                            {children}
                        </>
                    </Dialog.Description>

                    {buttonsReqd && (
                        <Flex justify="end" gap="3" mt="4">
                            <Button variant="soft" color="gray" onClick={handleClose}>
                                Cancel
                            </Button>
                            <Button type="submit" onClick={handleClose}>
                                Generate
                            </Button>
                        </Flex>
                    )}
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
};

export default CustomDialog;
