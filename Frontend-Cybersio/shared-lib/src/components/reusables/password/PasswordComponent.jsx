import React, { useState } from 'react';
import { Box, TextField, IconButton } from '@radix-ui/themes';
import { EyeClosedIcon, EyeOpenIcon } from '@radix-ui/react-icons';
// import { useDarkMode } from '../../../context/DarkModeContext';
import FormGroupContainer from '../form/FormGroup';

function PasswordComponent({ index, label, id, name, pam }) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  // const { v5theme } = useDarkMode();

  return (
    <FormGroupContainer key={index} label={label} id={id} initial={pam ? 3 : 6}>
      <Box
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          position: 'relative',
        }}
      >
        <TextField.Root
          type={passwordVisible ? 'text' : 'password'}
          name={name}
          autoComplete="new-password"
          style={{ width: '100%' }}
        >
          <TextField.Slot side="right">
            <IconButton
              variant="ghost"
              onClick={() => setPasswordVisible(!passwordVisible)}
              style={{ cursor: 'pointer' }}
            >
              {passwordVisible ? <EyeOpenIcon /> : <EyeClosedIcon />}
            </IconButton>
          </TextField.Slot>
        </TextField.Root>
      </Box>
    </FormGroupContainer>
  );
}

export default PasswordComponent;
