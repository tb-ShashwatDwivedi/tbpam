import React, { useState, useRef } from 'react';
import { Modal } from '@tb/cybersio-platform-shared';
import Editor from '@monaco-editor/react';
import toast from 'react-hot-toast';
import { FileText, Upload, AlertCircle } from 'lucide-react';
import { postApiData, putApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';

const SAMPLE_JSON_POLICY = `{
  "path": {
    "secret/data/*": {
      "capabilities": ["create", "read", "update", "delete", "list"]
    }
  }
}`;

const SAMPLE_XML_POLICY = `<?xml version="1.0" encoding="UTF-8"?>
<policy>
  <path name="secret/data/*">
    <capabilities>
      <capability>create</capability>
      <capability>read</capability>
      <capability>update</capability>
      <capability>delete</capability>
      <capability>list</capability>
    </capabilities>
  </path>
</policy>`;

const CreateAclPolicy = ({ isOpen, onClose, onSuccess }) => {
  const [policyName, setPolicyName] = useState('');
  const [policyContent, setPolicyContent] = useState(SAMPLE_JSON_POLICY);
  const [format, setFormat] = useState('json'); // 'json' or 'xml'
  const [errors, setErrors] = useState({});
  const [processing, setProcessing] = useState(false);
  const fileInputRef = useRef(null);
  const editorRef = useRef(null);

  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;
  };

  const validateJSON = (content) => {
    try {
      JSON.parse(content);
      return { isValid: true, error: null };
    } catch (error) {
      return { isValid: false, error: error.message };
    }
  };

  const validateXML = (content) => {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(content, 'text/xml');
      const parseError = xmlDoc.getElementsByTagName('parsererror');
      
      if (parseError.length > 0) {
        return { isValid: false, error: 'Invalid XML syntax' };
      }
      return { isValid: true, error: null };
    } catch (error) {
      return { isValid: false, error: error.message };
    }
  };

  const handleFormatChange = (newFormat) => {
    setFormat(newFormat);
    // Switch to sample content for the new format
    if (newFormat === 'json') {
      setPolicyContent(SAMPLE_JSON_POLICY);
    } else {
      setPolicyContent(SAMPLE_XML_POLICY);
    }
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target.result;
      setPolicyContent(content);

      // Auto-detect format based on file extension
      if (file.name.endsWith('.json')) {
        setFormat('json');
      } else if (file.name.endsWith('.xml')) {
        setFormat('xml');
      }

      toast.success('File uploaded successfully');
    };
    reader.onerror = () => {
      toast.error('Failed to read file');
    };
    reader.readAsText(file);
  };

  const validateForm = () => {
    const newErrors = {};

    // Validate policy name
    if (!policyName.trim()) {
      newErrors.name = 'Policy name is required';
    } else if (!/^[a-zA-Z0-9-_]+$/.test(policyName)) {
      newErrors.name = 'Policy name can only contain letters, numbers, hyphens, and underscores';
    } else if (['root', 'default'].includes(policyName.toLowerCase())) {
      newErrors.name = 'Cannot use reserved policy names (root, default)';
    }

    // Validate policy content
    if (!policyContent.trim()) {
      newErrors.policy = 'Policy content is required';
    } else {
      const validation = format === 'json' 
        ? validateJSON(policyContent) 
        : validateXML(policyContent);
      
      if (!validation.isValid) {
        newErrors.policy = `Invalid ${format.toUpperCase()}: ${validation.error}`;
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

const handleSubmit = async () => {
  if (!validateForm()) return;

  setProcessing(true);

  try {
    const payload = {
      name: policyName,
      policy: policyContent,
    };

   const res= await postApiData(
      PAM_BACKEND_API.CREATE_ACL_POLICIES(policyName),
      payload
    );
    toast.success('ACL Policy created successfully');
    onSuccess?.();
    handleClose();

  } catch (error) {
    console.error('Failed to create ACL policy:', error);

    let errorMessage = 'Failed to create ACL policy';

    // ✅ Axios error with backend response
    if (error?.response?.data) {
      const data = error.response.data;

      // Vault-style error
      if (data?.message?.errors?.length) {
        errorMessage = data.message.errors.join(', ');
      }
      // String message
      else if (typeof data?.message === 'string') {
        errorMessage = data.message;
      }
    }

    toast.error(errorMessage);
  } finally {
    setProcessing(false);
  }
};


  const handleClose = () => {
    setPolicyName('');
    setPolicyContent(SAMPLE_JSON_POLICY);
    setFormat('json');
    setErrors({});
    onClose();
  };

  const formatPolicyContent = () => {
    if (format === 'json') {
      try {
        const formatted = JSON.stringify(JSON.parse(policyContent), null, 2);
        setPolicyContent(formatted);
        toast.success('JSON formatted successfully');
      } catch (error) {
        toast.error('Invalid JSON - cannot format');
      }
    } else {
      // For XML, we could use a library, but for now just notify
      toast('XML formatting not yet implemented');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Create ACL Policy"
      size="xl"
    >
      <div className="space-y-6">
        {/* Policy Name */}
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Policy Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={policyName}
            onChange={(e) => setPolicyName(e.target.value)}
            placeholder="e.g., my-policy-name"
            className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg 
                     focus:ring-2 focus:ring-blue-500 focus:border-transparent
                     dark:bg-gray-800 dark:text-white"
          />
          {errors.name && (
            <div className="flex items-center gap-2 mt-2 text-sm text-red-500">
              <AlertCircle className="w-4 h-4" />
              <span>{errors.name}</span>
            </div>
          )}
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            Use only letters, numbers, hyphens, and underscores
          </p>
        </div>

        {/* Format Selection & Upload */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Format:
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleFormatChange('json')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  format === 'json'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                JSON
              </button>
              <button
                type="button"
                onClick={() => handleFormatChange('xml')}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors ${
                  format === 'xml'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                XML
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={formatPolicyContent}
              className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 
                       bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 
                       dark:hover:bg-gray-600 transition-colors"
            >
              Format
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-3 py-2 text-sm font-medium 
                       text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 
                       rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
            >
              <Upload className="w-4 h-4" />
              Upload File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.xml"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        {/* Policy Editor */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Policy <span className="text-red-500">*</span>
            </label>
          
          </div>

          <div className="border border-gray-300 dark:border-gray-600 rounded-lg overflow-hidden">
            <Editor
              height="400px"
              language={format}
              value={policyContent}
              onChange={(value) => setPolicyContent(value || '')}
              onMount={handleEditorDidMount}
              theme="vs-dark"
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                lineNumbers: 'on',
                roundedSelection: false,
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 2,
                formatOnPaste: true,
                formatOnType: true,
              }}
            />
          </div>

          {errors.policy && (
            <div className="flex items-center gap-2 mt-2 text-sm text-red-500">
              <AlertCircle className="w-4 h-4" />
              <span>{errors.policy}</span>
            </div>
          )}
        </div>

        {/* Help Text */}
        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <div className="flex gap-3">
            <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-blue-800 dark:text-blue-200">
              <p className="font-medium mb-1">Policy Guidelines:</p>
              <ul className="list-disc list-inside space-y-1 text-xs">
                <li>Define paths and their associated capabilities (create, read, update, delete, list)</li>
                <li>Use wildcards (*) for flexible path matching</li>
                <li>Ensure proper {format.toUpperCase()} syntax</li>
                <li>Test your policy in a non-production environment first</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end gap-3 pt-4 border-t dark:border-gray-700">
          <button
            type="button"
            onClick={handleClose}
            disabled={processing}
            className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 
                     bg-gray-100 dark:bg-gray-700 rounded-lg hover:bg-gray-200 
                     dark:hover:bg-gray-600 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={processing}
            className="px-6 py-2 text-sm font-medium text-white bg-blue-600 
                     rounded-lg hover:bg-blue-700 transition-colors 
                     disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {processing ? 'Creating...' : 'Create Policy'}
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default CreateAclPolicy;