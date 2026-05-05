import React from 'react';
import { Tooltip, IconButton } from '@radix-ui/themes';
import { InfoCircledIcon } from '@radix-ui/react-icons';

function LabelToolTip({ labelDesc, leftSpacing, topSpacing = 0 }) {

  return (
    <Tooltip content={labelDesc} side="top">
      <IconButton
        style={{
          color: 'red',
          left: leftSpacing,
          top: topSpacing,
          position: 'relative'
        }}
        variant="ghost"
        size="2"
      >
        <InfoCircledIcon />
      </IconButton>
    </Tooltip>
  );
}

export default LabelToolTip;
