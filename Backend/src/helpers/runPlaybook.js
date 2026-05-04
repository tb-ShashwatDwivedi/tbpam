import Ansible from 'node-ansible';
import path from 'path';

/**
 * Enhanced Ansible Runner for Node.js
 * 
 * This module provides enhanced Ansible playbook and ad-hoc command execution
 * with support for various connection types including WinRM for Windows and SSH for Linux.
 * 
 * USAGE EXAMPLES:
 * 
 * 1. Windows WinRM Connection:
 * ```javascript
 * const { runPlaybook, createWinRMConnection } = require('./ansibleRunner');
 * 
 * const connection = createWinRMConnection(
 *   '10.108.119.50',
 *   'SA_DSSL@cbec.gov.in',
 *   'Term!n@L@1234'
 * );
 * 
 * const variables = {
 *   db_host: '10.1.115.222',
 *   db_port: 5432,
 *   db_name: 'internaldb',
 *   db_user: 'admin',
 *   db_password: 'admin',
 *   host_id: 58114
 * };
 * 
 * await runPlaybook('/root/win_in.yml', variables, { connection });
 * ```
 * 
 * 2. Linux SSH Connection:
 * ```javascript
 * const { runPlaybook, createSSHConnection } = require('./ansibleRunner');
 * 
 * const connection = createSSHConnection('192.168.1.100', 'ubuntu', {
 *   private_key: '/root/.ssh/id_rsa'
 * });
 * 
 * await runPlaybook('/root/linux_patch.yml', { package_name: 'nginx' }, { connection });
 * ```
 * 
 * 3. Local execution (no connection needed):
 * ```javascript
 * await runPlaybook('/root/local_task.yml', { task: 'update_config' });
 * ```
 */

/**
 * Removes the .yml or .yaml extension from a playbook path so it can be
 * consumed by node-ansible. node-ansible automatically appends the extension
 * when executing the CLI command.
 *
 * @param {string} playbookPath Absolute or relative path to the playbook file
 * @returns {string} Path without extension
 */
function stripYmlExt(playbookPath) {
  return playbookPath.replace(/\.ya?ml$/i, '');
}

/**
 * Execute an ansible playbook using the node-ansible wrapper.
 *
 * @param {string} playbookPath Path *including* extension (e.g. /root/install_pkg.yml)
 * @param {Object} variables Key/value map that will be passed to the playbook via `-e`
 * @param {Object} [options] Optional builder flags — see node-ansible docs
 * @param {('v'|'vv'|'vvv'|'vvvv')} [options.verbose] Verbose flag to set (defaults to none)
 * @param {number} [options.forks] Number of forks to use
 * @param {string} [options.inventory] Inventory file path
 * @param {string} [options.user] Remote user to connect as
 * @param {string} [options.privateKey] Private key file path
 * @param {boolean} [options.askPass] Ask for connection password
 * @param {boolean} [options.askBecomePass] Ask for privilege escalation password
 * @param {Object} [options.connection] Connection-specific settings
 * @param {string} [options.connection.type] Connection type (ssh, winrm, local, etc.)
 * @param {string} [options.connection.host] Target host
 * @param {number} [options.connection.port] Connection port
 * @param {string} [options.connection.user] Connection username
 * @param {string} [options.connection.password] Connection password
 * @param {string} [options.connection.winrm_scheme] WinRM scheme (http/https)
 * @param {string} [options.connection.winrm_transport] WinRM transport (ntlm/kerberos/basic)
 * @param {string} [options.connection.winrm_cert_validation] WinRM certificate validation
 * @returns {Promise<string>} Resolves with the raw CLI output (stdout)
 */
export const runPlaybook = async (playbookPath, variables = {}, options = {}) => {
  const startTime = new Date();
  const play = new Ansible.Playbook().playbook(stripYmlExt(playbookPath));
  
  // Build the ansible command for logging
  let ansibleCommand = `ansible-playbook ${playbookPath}`;
  
  // Merge connection settings into variables if provided
  const allVariables = { ...variables };
  if (options.connection) {
    const conn = options.connection;
    
    // Add connection-specific variables
    if (conn.type) allVariables.ansible_connection = conn.type;
    if (conn.host) allVariables.host = conn.host;
    if (conn.port) allVariables.ansible_port = conn.port;
    if (conn.user) allVariables.ansible_user = conn.user;
    if (conn.password) allVariables.ansible_password = conn.password;
    
    // WinRM specific settings
    if (conn.winrm_scheme) allVariables.ansible_winrm_scheme = conn.winrm_scheme;
    if (conn.winrm_transport) allVariables.ansible_winrm_transport = conn.winrm_transport;
    if (conn.winrm_cert_validation) allVariables.ansible_winrm_server_cert_validation = conn.winrm_cert_validation;
    
    // SSH specific settings
    if (conn.ssh_private_key) allVariables.ansible_ssh_private_key_file = conn.ssh_private_key;
    if (conn.ssh_common_args) allVariables.ansible_ssh_common_args = conn.ssh_common_args;
    
    // Common settings
    if (conn.become_user) allVariables.ansible_become_user = conn.become_user;
    if (conn.become_method) allVariables.ansible_become_method = conn.become_method;
    if (conn.become_password) allVariables.ansible_become_password = conn.become_password;
  }
  
  if (allVariables && Object.keys(allVariables).length > 0) {
    play.variables(allVariables);
    ansibleCommand += ` -e '${JSON.stringify(allVariables)}'`;
  }

  // Standard ansible-playbook options
  if (options.inventory) {
    play.inventory(options.inventory);
    ansibleCommand += ` -i ${options.inventory}`;
  }

  if (options.user) {
    play.user(options.user);
    ansibleCommand += ` -u ${options.user}`;
  }

  if (options.privateKey) {
    play.privateKey(options.privateKey);
    ansibleCommand += ` --private-key ${options.privateKey}`;
  }

  if (options.askPass) {
    play.askPass();
    ansibleCommand += ` --ask-pass`;
  }

  if (options.askBecomePass) {
    play.askBecomePass();
    ansibleCommand += ` --ask-become-pass`;
  }

  if (options.verbose) {
    play.verbose(options.verbose);
    ansibleCommand += ` -${options.verbose}`;
  }

  if (options.forks) {
    play.forks(options.forks);
    ansibleCommand += ` --forks ${options.forks}`;
  }

  // Limit option: --limit <host1,host2,...> or group name
  if (options.limit) {
    const limitStr = Array.isArray(options.limit) ? options.limit.join(',') : options.limit;
    play.limit(limitStr);
    ansibleCommand += ` --limit ${limitStr}`;
  }

  // Log the full ansible command being executed
  console.log('\n=== ANSIBLE PLAYBOOK EXECUTION ===');
  console.log('Timestamp:', startTime.toISOString());
  console.log('Command:', ansibleCommand);
  console.log('Variables:', JSON.stringify(variables, null, 2));
  console.log('Options:', JSON.stringify(options, null, 2));
  console.log('=====================================\n');

  try {
    const result = await play.exec();
    const endTime = new Date();
    const duration = endTime - startTime;
    
    // Log the complete result with detailed formatting
    // console.log('\n=== ANSIBLE PLAYBOOK RESULT ===');
    console.log('Execution Time:', `${duration}ms`);
    // console.log('Exit Code:', result.code);
    // console.log('Command Executed:', ansibleCommand);
    // console.log('\n--- ANSIBLE OUTPUT START ---');
    // console.log(result.output);
    // console.log('--- ANSIBLE OUTPUT END ---');
    
    // Parse and log structured information if possible
    if (result.output) {
      // Extract PLAY RECAP if present
      const playRecapMatch = result.output.match(/PLAY RECAP[\s\S]*$/);
    //   if (playRecapMatch) {
    //     console.log('\n--- PLAY RECAP ---');
    //     console.log(playRecapMatch[0]);
    //   }
      
      // Check for fatal errors
      if (result.output.includes('fatal:') || result.output.includes('UNREACHABLE!')) {
        console.log('\n⚠️  ANSIBLE EXECUTION FAILED - Fatal errors detected');
      } else if (result.code === 0) {
        console.log('\n✅ ANSIBLE EXECUTION SUCCESSFUL');
      } else {
        console.log('\n❌ ANSIBLE EXECUTION FAILED - Non-zero exit code');
      }
    }
    
    console.log('===============================\n');
    
    // node-ansible returns { code, output }. We only need the output string for now.
    return result.output;
    
  } catch (error) {
    const endTime = new Date();
    const duration = endTime - startTime;
    
    console.log('\n=== ANSIBLE PLAYBOOK ERROR ===');
    console.log('Execution Time:', `${duration}ms`);
    console.log('Command:', ansibleCommand);
    console.log('Error:', error.message);
    console.log('Stack:', error.stack);
    console.log('==============================\n');
    
    throw error;
  }
}

/**
 * Run an ad-hoc shell command on the local host (or a specific inventory host)
 * using the `shell` module.
 *
 * This helper is primarily intended for one-off maintenance commands like
 * editing /etc/ansible/hosts. For complex logic prefer dedicated playbooks.
 *
 * @param {string} command The shell command to execute
 * @param {string} [hosts='localhost'] Inventory pattern to target
 * @param {Object} [options] Optional connection and execution settings
 * @param {string} [options.inventory] Inventory file path
 * @param {string} [options.user] Remote user to connect as
 * @param {Object} [options.connection] Connection-specific settings
 * @param {Object} [options.extraVars] Extra variables to pass
 * @returns {Promise<string>} Raw CLI output
 */
export const runShell = async (command, hosts = 'localhost', options = {}) => {
  const startTime = new Date();
  const adhoc = new Ansible.AdHoc()
    .hosts(hosts)
    .module('shell')
    .args(command);

  // Build the ansible command for logging
  let ansibleCommand = `ansible ${hosts} -m shell -a "${command}"`;

  // Apply connection and inventory options
  if (options.inventory) {
    adhoc.inventory(options.inventory);
    ansibleCommand += ` -i ${options.inventory}`;
  }

  if (options.user) {
    adhoc.user(options.user);
    ansibleCommand += ` -u ${options.user}`;
  }

  // Handle extra variables (including connection settings)
  const extraVars = { ...options.extraVars };
  if (options.connection) {
    const conn = options.connection;
    
    // Add connection-specific variables
    if (conn.type) extraVars.ansible_connection = conn.type;
    if (conn.port) extraVars.ansible_port = conn.port;
    if (conn.user) extraVars.ansible_user = conn.user;
    if (conn.password) extraVars.ansible_password = conn.password;
    
    // WinRM specific settings
    if (conn.winrm_scheme) extraVars.ansible_winrm_scheme = conn.winrm_scheme;
    if (conn.winrm_transport) extraVars.ansible_winrm_transport = conn.winrm_transport;
    if (conn.winrm_cert_validation) extraVars.ansible_winrm_server_cert_validation = conn.winrm_cert_validation;
  }

  if (extraVars && Object.keys(extraVars).length > 0) {
    adhoc.variables(extraVars);
    ansibleCommand += ` -e '${JSON.stringify(extraVars)}'`;
  }

  // Log the shell command being executed
//   console.log('\n=== ANSIBLE SHELL COMMAND EXECUTION ===');
//   console.log('Timestamp:', startTime.toISOString());
//   console.log('Command:', ansibleCommand);
//   console.log('Hosts:', hosts);
//   console.log('Shell Command:', command);
//   console.log('Options:', JSON.stringify(options, null, 2));
//   console.log('=======================================\n');

  try {
    const result = await adhoc.exec();
    const endTime = new Date();
    const duration = endTime - startTime;
    
    // Log the complete result
    // console.log('\n=== ANSIBLE SHELL RESULT ===');
    // console.log('Execution Time:', `${duration}ms`);
    // console.log('Exit Code:', result.code);
    // console.log('Command Executed:', ansibleCommand);
    // console.log('\n--- SHELL OUTPUT START ---');
    // console.log(result.output);
    // console.log('--- SHELL OUTPUT END ---');
    
    if (result.code === 0) {
      console.log('\n✅ ANSIBLE SHELL EXECUTION SUCCESSFUL');
    } else {
      console.log('\n❌ ANSIBLE SHELL EXECUTION FAILED');
    }
    
    console.log('============================\n');
    
    return result.output;
    
  } catch (error) {
    const endTime = new Date();
    const duration = endTime - startTime;
    
    console.log('\n=== ANSIBLE SHELL ERROR ===');
    console.log('Execution Time:', `${duration}ms`);
    console.log('Command:', ansibleCommand);
    console.log('Error:', error.message);
    console.log('Stack:', error.stack);
    console.log('===========================\n');
    
    throw error;
  }
}

/**
 * Helper function to create Windows WinRM connection configuration
 * 
 * @param {string} host - Target Windows host IP/hostname
 * @param {string} user - Windows username (can include domain)
 * @param {string} password - Windows password
 * @param {Object} [options] - Additional WinRM options
 * @param {number} [options.port=5985] - WinRM port (5985 for HTTP, 5986 for HTTPS)
 * @param {string} [options.scheme='http'] - WinRM scheme (http/https)
 * @param {string} [options.transport='ntlm'] - WinRM transport (ntlm/kerberos/basic)
 * @param {string} [options.cert_validation='ignore'] - Certificate validation (ignore/validate)
 * @returns {Object} Connection configuration object
 */
export const createWinRMConnection = (host, user, password, options = {}) => {
  return {
    type: 'winrm',
    host: host,
    user: user,
    password: password,
    port: options.port || 5985,
    winrm_scheme: options.scheme || 'http',
    winrm_transport: options.transport || 'ntlm',
    winrm_cert_validation: options.cert_validation || 'ignore'
  };
}

/**
 * Helper function to create SSH connection configuration
 * 
 * @param {string} host - Target Linux host IP/hostname
 * @param {string} user - SSH username
 * @param {Object} [options] - Additional SSH options
 * @param {string} [options.password] - SSH password (if not using key)
 * @param {string} [options.private_key] - Path to SSH private key file
 * @param {string} [options.ssh_key_file] - Path to SSH key file from database
 * @param {number} [options.port=22] - SSH port
 * @param {string} [options.common_args] - Additional SSH arguments
 * @returns {Object} Connection configuration object
 */
export const createSSHConnection = (host, user, options = {}) => {
  const config = {
    type: 'ssh',
    host: host,
    user: user,
    port: options.port || 22
  };
  
  // Check if SSH key authentication is enabled via environment variable
  const useSSHKey = process.env.ENABLE_SSH_KEY_AUTH === 'true';
  
  // Priority: SSH key > Private key > Password
  if (useSSHKey && options.ssh_key_file) {
    // Use SSH key authentication (from uploaded key file)
    const keyPath = `/opt/ssh_keys/${options.ssh_key_file}`;
    config.ssh_private_key = keyPath;
    
    // Add SSH common args to disable host key checking and improve connection reliability
    config.ssh_common_args = '-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null';
    
    console.log(`[SSH Connection] 🔑 Using SSH key authentication: ${keyPath}`);
    console.log(`[SSH Connection] Target: ${user}@${host}:${config.port}`);
  } else if (options.private_key) {
    // Use explicitly provided private key path
    config.ssh_private_key = options.private_key;
    config.ssh_common_args = '-o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null';
    console.log(`[SSH Connection] 🔑 Using explicit SSH key: ${options.private_key}`);
  } else if (options.password) {
    // Fall back to password authentication
    config.password = options.password;
    console.log(`[SSH Connection] 🔐 Using password authentication for ${user}@${host}:${config.port}`);
  } else {
    console.warn(`[SSH Connection] ⚠️  No authentication method provided for ${user}@${host}:${config.port}`);
  }
  
  // Allow custom SSH args to override defaults
  if (options.common_args) {
    config.ssh_common_args = options.common_args;
  }
  
  return config;
}


