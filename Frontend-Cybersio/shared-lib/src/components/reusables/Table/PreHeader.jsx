import React from 'react';
import { Flex } from '@radix-ui/themes';

const PreHeader = ({ leftChildren, rightChildren, siem = false }) => {
  console.log('preheader rendering');

  return (
    <Flex
      direction="row"
      align="center"
      justify="between"
      style={{ gap: '24px', flexWrap: 'wrap' }}
    >
      {/* Left Section */}
      <Flex
        direction="row"
        align="center"
        style={{ flex: '1 1 50%' }}
      >
        {leftChildren}
      </Flex>

      {/* Right Section */}
      {rightChildren && (
        <Flex
          direction="row"
          align="center"
          justify={siem ? 'start' : 'end'}
          style={{ flex: '1 1 50%' }}
        >
          {rightChildren}
        </Flex>
      )}
    </Flex>
  );
};

export default PreHeader;
