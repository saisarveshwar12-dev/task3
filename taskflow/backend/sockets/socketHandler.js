const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Project = require('../models/Project');
const { setSocketIO } = require('../services/notificationService');

function initSockets(io) {
  setSocketIO(io);

  io.use(async (socket, next) => {
    try {
      const rawToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization || '').replace('Bearer ', '');

      if (!rawToken) {
        return next(new Error('Authentication token required for Socket.IO'));
      }

      const decoded = jwt.verify(rawToken, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('-password');
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid Socket.IO authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);

    socket.on('project:join', async (projectId, callback) => {
      try {
        if (!projectId) {
          if (callback) callback({ ok: false, error: 'Project ID required' });
          return;
        }

        const project = await Project.findById(projectId).select('ownerId members');
        if (!project) {
          if (callback) callback({ ok: false, error: 'Project not found' });
          return;
        }

        const isAuthorized =
          project.ownerId.toString() === userId ||
          project.members.some((m) => m.toString() === userId) ||
          socket.user.role === 'admin';

        if (!isAuthorized) {
          if (callback) callback({ ok: false, error: 'Unauthorized to join this project room' });
          return;
        }

        socket.join(`project:${projectId}`);
        if (callback) callback({ ok: true, room: `project:${projectId}` });
      } catch (err) {
        if (callback) callback({ ok: false, error: 'Failed to join project room' });
      }
    });

    socket.on('project:leave', (projectId) => {
      if (projectId) {
        socket.leave(`project:${projectId}`);
      }
    });
  });
}

module.exports = { initSockets };
