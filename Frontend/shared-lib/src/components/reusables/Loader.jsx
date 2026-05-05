import React from "react";
import { Spinner, Flex } from "@radix-ui/themes";

const Loader = () => (
  <Flex
    justify="center"
    align="center"
    style={{
      height: "100vh",
    }}
  >
    <Spinner size="3" />
  </Flex>
);

export default Loader;
