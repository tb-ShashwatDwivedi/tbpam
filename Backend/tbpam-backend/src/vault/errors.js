export class VaultBrokerError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'VaultBrokerError';
    this.status = status;
  }
}

export default VaultBrokerError;
