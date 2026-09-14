import * as React from 'react';
import * as Progress from '@radix-ui/react-progress';

export default function LinearIndeterminate() {
  return (
    <Progress.Root style={{ width: '100%' }}>
      <Progress.Indicator
        style={{
          animation: 'progress-indeterminate 1.5s ease-in-out infinite',
          transformOrigin: '0% 50%',
        }}
      />
      <style jsx>{`
        @keyframes progress-indeterminate {
          0% {
            transform: translateX(-100%);
          }
          50% {
            transform: translateX(0%);
          }
          100% {
            transform: translateX(100%);
          }
        }
      `}</style>
    </Progress.Root>
  );
}