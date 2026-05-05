import React from "react";
import { Badge as RadixBadge, Text, Button as RadixButton } from "@radix-ui/themes";
// import classnames from "classnames";

// Custom Badge Wrapper
function Badge({ children, color, ...props }) {
  return (
    <RadixBadge color={color ?? "gray"} {...props}>
      {children}
    </RadixBadge>
  );
}

// Custom Typography Wrapper
function Typography({ children, weight, size, color, ...props }) {
  return (
    <Text
      as={props.as ?? "span"}
      weight={getFontWeight(weight)}
      size={getFontSize(size)}
      color={color ?? "default"}
      {...props}
    >
      {children}
    </Text>
  );
}

// Custom Button Wrapper
function Button({ children, color, variant = "solid", className, ...props }) {
  return (
    <RadixButton
      variant={variant}
      color={color ?? "gray"}
      className={className}
      {...props}
    >
      {children}
    </RadixButton>
  );
}

export { Badge, Typography, Button };

// ###############################################################

function getFontWeight(style) {
  switch (style) {
    case "light":
      return "light";
    case "medium":
      return "medium";
    case "bold":
      return "bold";
    default:
      return "regular";
  }
}

function getFontSize(size) {
  switch (size) {
    case "sm":
      return "1";
    case "md":
      return "3";
    case "xl":
      return "5";
    case "xxl":
      return "7";
    default:
      return "2";
  }
}
