export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || err.status || 500;
  let message = "Internal server error";

  if (err.name === "ValidationError" || err.name === "CastError") {
    statusCode = 400;
    message = "Invalid request data";
  } else if (err.code === 11000) {
    statusCode = 409;
    message = "A user with that email already exists";
  } else if (statusCode < 500) {
    message = err.message;
  }

  console.error(err);

  res.status(statusCode).json({ success: false, message });
};
