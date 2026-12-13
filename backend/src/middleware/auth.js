const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'lydia_tuition_super_secret_key_change_in_production';

/**
 * Verify JWT token and attach user to request
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

  if (!token) {
    return res.status(401).json({ success: false, message: 'Access denied. No token provided.' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Invalid or expired token.' });
    }
    req.user = user;
    next();
  });
}

/**
 * Role-based access control middleware
 * Usage: router.get('/path', authenticateToken, authorizeRoles('admin','teacher'))
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Not authenticated.' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Required roles: ${allowedRoles.join(', ')}. Your role: ${req.user.role}`
      });
    }
    next();
  };
}

/**
 * Check if user owns the resource or is admin/teacher
 */
function authorizeOwnerOrAdmin(req, res, next) {
  const resourceUserId = parseInt(req.params.userId) || parseInt(req.body.userId);
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authenticated.' });
  }
  if (req.user.role === 'admin' || req.user.id === resourceUserId) {
    return next();
  }
  // Teachers can access their own students
  if (req.user.role === 'teacher') {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Access denied.' });
}

module.exports = { authenticateToken, authorizeRoles, authorizeOwnerOrAdmin };
