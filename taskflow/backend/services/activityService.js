const dayjs = require('dayjs');
const Activity = require('../models/Activity');
const Task = require('../models/Task');
const Notification = require('../models/Notification');
const { createNotification } = require('./notificationService');

async function logActivity({ projectId, userId, taskId = null, action, details = '' }) {
  try {
    return await Activity.create({
      projectId,
      userId,
      taskId,
      action,
      details
    });
  } catch (err) {
    console.error('[Activity Log Error]', err.message);
    return null;
  }
}

/**
 * Check tasks assigned to userId with dueDate within the next 48 hours
 * and generate deadline_approaching notifications if not already notified in the last 24h.
 */
async function checkApproachingDeadlines(userId) {
  try {
    const now = dayjs();
    const soon = now.add(48, 'hour').toDate();
    const tasks = await Task.find({
      assignedTo: userId,
      status: { $ne: 'Done' },
      dueDate: { $gte: now.toDate(), $lte: soon }
    }).populate('projectId', 'name ownerId');

    const oneDayAgo = now.subtract(24, 'hour').toDate();

    for (const task of tasks) {
      const existing = await Notification.findOne({
        recipientId: userId,
        taskId: task._id,
        type: 'deadline_approaching',
        createdAt: { $gte: oneDayAgo }
      });

      if (!existing && task.projectId) {
        await createNotification({
          recipientId: userId,
          senderId: task.createdBy || task.projectId.ownerId,
          projectId: task.projectId._id,
          taskId: task._id,
          type: 'deadline_approaching',
          message: `Deadline approaching for "${task.title}" (${dayjs(task.dueDate).format('MMM D, YYYY')})`
        });
      }
    }
  } catch (err) {
    console.error('[Deadline Check Error]', err.message);
  }
}

module.exports = { logActivity, checkApproachingDeadlines };
