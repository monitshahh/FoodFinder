// Errors that are safe to show to the browser. Anything else becomes a generic 500.
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

module.exports = { ApiError };
