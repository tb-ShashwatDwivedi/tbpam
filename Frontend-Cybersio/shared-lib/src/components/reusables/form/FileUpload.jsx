import React, { useState } from 'react';
import { Button, TextField, Flex, Heading, Theme } from '@radix-ui/themes';

const FileUploadComponent = () => {
  const [fileContent, setFileContent] = useState('');
  const [fileName, setFileName] = useState('');

  const handleFileChange = (event) => {
    const file = event.target.files[0];

    if (file && (file.type === 'application/json' || file.type === 'application/xml')) {
      const reader = new FileReader();
      reader.onload = () => {
        setFileContent(reader.result);
        setFileName(file.name);
      };
      reader.readAsText(file);
    } else {
      alert('Please upload a valid XML or JSON file.');
      setFileContent('');
      setFileName('');
    }
  };

  const handleClear = () => {
    setFileContent('');
    setFileName('');
    document.getElementById('fileInput').value = '';
  };

  return (
    <Theme>
      <Flex
        direction="column"
        align="center"
        style={{
          padding: '2rem',
          backgroundColor: '#fff',
          borderRadius: '4px',
          boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
          textAlign: 'center',
        }}
      >
        <Flex
          direction="row"
          align="center"
          justify="between"
          style={{ width: '100%', marginBottom: '1rem' }}
        >
          <Heading size="4">Upload an XML or JSON file</Heading>
          <Flex gap="3">
            <Button
              variant="solid"
              onClick={() => document.getElementById('fileInput').click()}
            >
              Browse
            </Button>
            <Button variant="solid" color="gray" onClick={handleClear}>
              Clear
            </Button>
          </Flex>
        </Flex>

        <input
          id="fileInput"
          type="file"
          accept=".xml,.json"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />

        <TextField.Root style={{ width: '100%' }}>
          <TextField.Slot>
            <textarea
              rows={6}
              readOnly
              placeholder={`File Content${fileName ? ' (' + fileName + ')' : ''}`}
              value={fileContent}
              style={{
                width: "100%",
                border: "none",
                outline: "none",
                background: "transparent",
                padding: "8px 12px",
                fontSize: "14px",
                resize: 'none',
                fontFamily: 'monospace',
                fontSize: '14px',
                color: 'cornflowerblue',
                borderRadius: '4px',
                border: '1px solid #ddd',
                marginTop: '1rem',
                minHeight: '120px',
              }}
            />
          </TextField.Slot>
        </TextField.Root>
      </Flex>
    </Theme>
  );
};

export default FileUploadComponent;
