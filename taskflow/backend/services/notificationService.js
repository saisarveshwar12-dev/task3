const Notification = require('../models/Notification');

let ioInstance = null;

function setSocketIO(io) {
  ioInstance = io;
}

function getSocketIO() {
  return ioInstance;
}

/**
 * Persist a notification in MongoDB and emit it in real time to the recipient's personal room.
 */
async function createNotification({
  recipientId,
  senderId,
  projectId = null,
  taskId = null,
  message,
  type
}) {
  if (!recipientId || !senderId) return null;
  if (recipientId.toString() === senderId.toString()) return null;

  const notification = await Notification.create({
    recipientId,
    senderId,
    projectId,
    taskId,
    message,
    type
  });

  const populated = await Notification.findById(notification._id)
    .populate('senderId', 'name username profilePicture')
    .populate('projectId', 'name')
    .populate('taskId', 'title');

  if (ioInstance) {
    ioInstance.to(`user:${recipientId.toString()}`).emit('notification:new', populated);
  }

  return populated;
}

module.exports = { setSocketIO, getSocketIO, createNotification };
