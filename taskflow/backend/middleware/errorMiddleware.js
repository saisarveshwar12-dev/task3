function notFoundHandler(req, res, next) {
  if (req.originalUrl.startsWith('/api')) {
    return res.status(404).json({ message: `API route not found: ${req.originalUrl}` });
  }
  next();
}

function errorHandler(err, req, res, next) {
  console.error('[Error]', err);

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ message: messages.join(', ') });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    return res.status(409).json({ message: `An account or record with that ${field} already exists.` });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid resource ID format.' });
  }

  if (err.code === 'LIMIT_FILE_SIZE') {
    const maxMb = Number(process.env.MAX_FILE_SIZE_MB) || 5;
    return res.status(400).json({ message: `File size exceeds the ${maxMb}MB limit.` });
  }

  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    message: err.message || 'Internal server error'
  });
}

module.exports = { notFoundHandler, errorHandler };
