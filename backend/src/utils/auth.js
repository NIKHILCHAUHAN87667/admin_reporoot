const jwt = require('jsonwebtoken');
const User = require('../models/User.model');
const AuditLog = require('../models/AuditLog.model');

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

async function authenticate(email, password) {
  try {
    const user = await User.findOne({ email, isActive: true });
    if (!user) {
      throw new Error('User not found');
    }

    const isValid = await user.comparePassword(password);
    if (!isValid) {
      throw new Error('Invalid password');
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Create JWT token
    const token = jwt.sign(
      {
        userId: user._id,
        email: user.email,
        role: user.role,
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    return {
      token,
      user: {
        id: user._id,
        email: user.email,
        role: user.role,
        name: user.name,
      },
    };
  } catch (error) {
    throw new Error(`Authentication failed: ${error.message}`);
  }
}

function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    throw new Error('Invalid token');
  }
}

async function requireAuth(req, res, next) {
  try {
    // Try header first
    let token = null;
    if (req.headers && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    }

    // Fallback: query param ?token=...
    if (!token && req.query && req.query.token) {
      token = req.query.token;
    }

    // Fallback: cookie named token
    if (!token && req.cookies && req.cookies.token) {
      token = req.cookies.token;
    }

    if (!token) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const decoded = verifyToken(token);

    // Check if user still exists and is active
    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User no longer active' });
    }

    req.user = {
      id: user._id,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

async function logAudit(req, action, resourceType, resourceId, detail = {}) {
  try {
    // safe extraction of actor info
    const actor = req && (req.user?.email || req.actor) ? (req.user?.email || req.actor) : 'system';
    const actorId = req && (req.user?.id || req.actorId) ? (req.user?.id || req.actorId) : undefined;

    // safe extraction of ip and userAgent — handle plain objects or real req
    const ipAddress = (req && req.ip) || detail.ipAddress || (req && req.headers && req.headers['x-forwarded-for']) || 'unknown';
    const userAgent = (req && typeof req.get === 'function' && req.get('user-agent'))
      || (req && req.headers && (req.headers['user-agent'] || req.headers['User-Agent']))
      || detail.userAgent
      || 'unknown';

    await AuditLog.create({
      actor,
      actorId,
      action,
      resourceType,
      resourceId,
      detail,
      ipAddress,
      userAgent,
    });
  } catch (error) {
    console.error('Failed to log audit:', error);
  }
}


module.exports = {
  authenticate,
  verifyToken,
  requireAuth,
  requireRole,
  logAudit,
};
