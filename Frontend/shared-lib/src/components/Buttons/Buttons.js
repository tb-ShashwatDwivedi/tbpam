import React from "react";
import { Button, Spinner, Tooltip } from "@radix-ui/themes";
import '@radix-ui/themes/styles.css';

export const CustomButton = ({ children, loading, icon, ...props }) => {
  return (
    <Button
      {...props}
      size="3"
      variant="solid"
      style={{ display: 'flex', alignItems: 'center', gap: 10 }}
    >
      {icon}
      {children}
      {loading && <Spinner size="1" />}
    </Button>
  );
};

export const CustomButtonSecond = ({ children, loading, icon, ...props }) => {
  return (
    <Button
      {...props}
      size="2"
      variant="solid"
      color="gray"
      radius="large"
      style={{ display: 'flex', alignItems: 'center', gap: 10 }}
    >
      {icon}
      {children}
      {loading && <Spinner size="1" />}
    </Button>
  );
};

export const CustomIcon = ({ children, title, ...props }) => {
  return (
    <Tooltip content={title}>
      <svg
        role="img"
        aria-label={title}
        height={24}
        width={24}
        {...props}
      >
        {children}
      </svg>
    </Tooltip>
  );
};
