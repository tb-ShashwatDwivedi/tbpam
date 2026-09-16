class ApiResponse {
  constructor(statusCode, data = null, message = 'Success', success = null) {
    this.statusCode = statusCode;
    this.data = data;
    this.message = message;
    this.success = success ?? statusCode < 400;
    this.timestamp = new Date().toISOString();
  }
}

module.exports = ApiResponse;
