const Comment = require('../models/Comment');
const Task = require('../models/Task');
const Project = require('../models/Project');
const { createNotification, getSocketIO } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');

function isProjectMember(project, userId) {
  const uid = userId.toString();
  if (project.ownerId.toString() === uid) return true;
  return project.members.some((m) => m.toString() === uid);
}

async function addComment(req, res, next) {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Comment text is required.' });
    }

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId);
    if (!project || !isProjectMember(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized to comment on this task.' });
    }

    const comment = await Comment.create({
      taskId: task._id,
      userId: req.user._id,
      text: text.trim()
    });

    const populated = await Comment.findById(comment._id).populate(
      'userId',
      'name username email profilePicture jobTitle'
    );

    const notifyTargets = new Set();
    if (task.assignedTo) notifyTargets.add(task.assignedTo.toString());
    if (task.createdBy) notifyTargets.add(task.createdBy.toString());

    for (const uid of notifyTargets) {
      await createNotification({
        recipientId: uid,
        senderId: req.user._id,
        projectId: project._id,
        taskId: task._id,
        type: 'comment_added',
        message: `${req.user.name} commented on "${task.title}"`
      });
    }

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      taskId: task._id,
      action: 'comment_added',
      details: `${req.user.name} commented on "${task.title}"`
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('comment:added', {
        taskId: task._id.toString(),
        comment: populated
      });
    }

    res.status(201).json({ message: 'Comment added.', comment: populated });
  } catch (err) {
    next(err);
  }
}

async function getTaskComments(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId);
    if (!project || (!isProjectMember(project, req.user._id) && req.user.role !== 'admin')) {
      return res.status(403).json({ message: 'Not authorized to view comments on this task.' });
    }

    const comments = await Comment.find({ taskId: task._id })
      .populate('userId', 'name username email profilePicture jobTitle')
      .sort({ createdAt: 1 });

    res.json({ comments });
  } catch (err) {
    next(err);
  }
}

async function updateComment(req, res, next) {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Comment text cannot be empty.' });
    }

    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Comment not found.' });

    if (comment.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'You can only edit your own comments.' });
    }

    const task = await Task.findById(comment.taskId);

    comment.editHistory.push({ text: comment.text, editedAt: new Date() });
    comment.text = text.trim();
    comment.isEdited = true;
    await comment.save();

    const populated = await Comment.findById(comment._id).populate(
      'userId',
      'name username email profilePicture jobTitle'
    );

    const io = getSocketIO();
    if (io && task) {
      io.to(`project:${task.projectId.toString()}`).emit('comment:updated', {
        taskId: task._id.toString(),
        comment: populated
      });
    }

    res.json({ message: 'Comment updated.', comment: populated });
  } catch (err) {
    next(err);
  }
}

async function deleteComment(req, res, next) {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) return res.status(404).json({ message: 'Comment not found.' });

    if (comment.userId.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'You can only delete your own comments.' });
    }

    const task = await Task.findById(comment.taskId);
    await Comment.deleteOne({ _id: comment._id });

    const io = getSocketIO();
    if (io && task) {
      io.to(`project:${task.projectId.toString()}`).emit('comment:deleted', {
        taskId: task._id.toString(),
        commentId: comment._id.toString()
      });
    }

    res.json({ message: 'Comment deleted.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  addComment,
  getTaskComments,
  updateComment,
  deleteComment
};
