import React, { useState, useRef } from 'react';
import { Modal } from '@tb/cybersio-platform-shared';
import Editor from '@monaco-editor/react';
import toast from 'react-hot-toast';
import { FileText, Upload, AlertCircle } from 'lucide-react';
import { postApiData } from '../../utils/api_new';
import { PAM_BACKEND_API } from '../../constants/pam_backend_api';

const SAMPLE_JSON_POLICY = `{
  "path": {
    "secret/data/*": {
      "capabilities": ["create", "read", "update", "delete", "list"]
    }
  }
}`;

const CreateAclPolicy = ({ isOpen, onClose, onSuccess }) => {
  const [policyName, setPolicyName] = useState('');
  const [policyContent, setPolicyContent] = useState(SAMPLE_JSON_POLICY);
  const [errors, setErrors] = useState({});
  const [processing, setProcessing] = useState(false);
  const fileInputRef = useRef(null);
  const editorRef = useRef(null);

  const handleEditorDidMount = (editor) => {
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

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.json')) {
      toast.error('Please upload a JSON file');
      event.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setPolicyContent(e.target.result);
      toast.success('File uploaded successfully');
    };
    reader.onerror = () => {
      toast.error('Failed to read file');
    };
    reader.readAsText(file);
  };

  const validateForm = () => {
    const newErrors = {};

    if (!policyName.trim()) {
      newErrors.name = 'Policy name is required';
    } else if (!/^[a-zA-Z0-9-_]+$/.test(policyName)) {
      newErrors.name = 'Policy name can only contain letters, numbers, hyphens, and underscores';
    } else if (['root', 'default'].includes(policyName.toLowerCase())) {
      newErrors.name = 'Cannot use reserved policy names (root, default)';
    }

    if (!policyContent.trim()) {
      newErrors.policy = 'Policy content is required';
    } else {
      const validation = validateJSON(policyContent);
      if (!validation.isValid) {
        newErrors.policy = `Invalid JSON: ${validation.error}`;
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

      await postApiData(
        PAM_BACKEND_API.CREATE_ACL_POLICIES(policyName),
        payload
      );
      toast.success('ACL Policy created successfully');
      onSuccess?.();
      handleClose();
    } catch (error) {
      console.error('Failed to create ACL policy:', error);

      let errorMessage = 'Failed to create ACL policy';

      if (error?.response?.data) {
        const data = error.response.data;

        if (data?.message?.errors?.length) {
          errorMessage = data.message.errors.join(', ');
        } else if (typeof data?.message === 'string') {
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
    setErrors({});
    onClose();
  };

  const formatPolicyContent = () => {
    try {
      const formatted = JSON.stringify(JSON.parse(policyContent), null, 2);
      setPolicyContent(formatted);
      toast.success('JSON formatted successfully');
    } catch (error) {
      toast.error('Invalid JSON - cannot format');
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

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
              Format:
            </label>
            <button
              type="button"
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white"
            >
              JSON
            </button>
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
              accept=".json"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
              Policy <span className="text-red-500">*</span>
            </label>
          </div>

          <div className="border border-gray-300 dark:border-gray-600 rounded-lg overflow-hidden">
            <Editor
              height="400px"
              language="json"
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

        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <div className="flex gap-3">
            <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-blue-800 dark:text-blue-200">
              <p className="font-medium mb-1">Policy Guidelines:</p>
              <ul className="list-disc list-inside space-y-1 text-xs">
                <li>Define paths and their associated capabilities (create, read, update, delete, list)</li>
                <li>Use wildcards (*) for flexible path matching</li>
                <li>Ensure proper JSON syntax</li>
                <li>Test your policy in a non-production environment first</li>
              </ul>
            </div>
          </div>
        </div>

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
