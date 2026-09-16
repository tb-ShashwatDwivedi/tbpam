const { validationResult } = require('express-validator');
const httpStatus = require('http-status');
const ApiError = require('../utils/ApiError');

const validate = (validations) => {
  return async (req, res, next) => {
    // Run validations
    await Promise.all(validations.map(validation => validation.run(req)));

    const errors = validationResult(req);
    if (errors.isEmpty()) {
      return next();
    }

    const errorMessages = errors.array().map(error => ({
      field: error.param,
      message: error.msg,
      value: error.value
    }));

    const error = new ApiError(httpStatus.BAD_REQUEST, 'Validation Error');
    error.errors = errorMessages;
    
    return next(error);
  };
};

module.exports = validate;
