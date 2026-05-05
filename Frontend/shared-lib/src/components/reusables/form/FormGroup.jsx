import React from "react";
import { Flex, Text } from "@radix-ui/themes";

const FormGroupContainer = ({ label, id, children, initial = 3, required = false }) => {
  return (
    <>
      <Flex
        direction="row"
        align="center"
        style={{
          width: `${(initial / 12) * 100}%`,
        }}
      >
        <label htmlFor={id} style={{ fontWeight: 'bold' }}>
          {label} {required && <span style={{ color: 'red' }}>*</span>}
        </label>
      </Flex>

      <Flex
        direction="row"
        gap="2"
        style={{
          width: `${((12 - initial) / 12) * 100}%`,
        }}
      >
        {React.Children.map(children, (child) =>
          React.cloneElement(child, {
            style: { flex: 1 },
          })
        )}
      </Flex>
    </>
  );
};

export default FormGroupContainer;
