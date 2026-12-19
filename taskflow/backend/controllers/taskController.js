const Task = require('../models/Task');
const Project = require('../models/Project');
const Comment = require('../models/Comment');
const { createNotification, getSocketIO } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');

function isProjectMember(project, userId) {
  const uid = userId.toString();
  if (project.ownerId.toString() === uid) return true;
  return project.members.some((m) => m.toString() === uid);
}

async function populateTask(taskId) {
  const task = await Task.findById(taskId)
    .populate('assignedTo', 'name username email profilePicture jobTitle')
    .populate('createdBy', 'name username email profilePicture')
    .populate('projectId', 'name color columns');
  if (!task) return null;
  const commentCount = await Comment.countDocuments({ taskId: task._id });
  const obj = task.toObject();
  obj.commentCount = commentCount;
  return obj;
}

async function createTask(req, res, next) {
  try {
    const { projectId, title, description, assignedTo, status, priority, dueDate, labels } = req.body;

    if (!projectId || !title || !title.trim()) {
      return res.status(400).json({ message: 'projectId and task title are required.' });
    }

    const project = await Project.findById(projectId);
    if (!project) return res.status(404).json({ message: 'Project not found.' });

    if (!isProjectMember(project, req.user._id)) {
      return res.status(403).json({ message: 'Only project members can create tasks.' });
    }

    let validAssignee = null;
    if (assignedTo) {
      if (!isProjectMember(project, assignedTo)) {
        return res.status(400).json({ message: 'Assigned user must be a member of this project.' });
      }
      validAssignee = assignedTo;
    }

    const targetStatus = status && project.columns.includes(status) ? status : project.columns[0] || 'To Do';
    const taskCountInCol = await Task.countDocuments({ projectId, status: targetStatus });

    const task = await Task.create({
      projectId,
      title: title.trim(),
      description: description ? description.trim() : '',
      assignedTo: validAssignee,
      createdBy: req.user._id,
      status: targetStatus,
      priority: priority || 'Medium',
      dueDate: dueDate || null,
      labels: Array.isArray(labels) ? labels.map((l) => String(l).trim()).filter(Boolean) : [],
      order: taskCountInCol
    });

    const populated = await populateTask(task._id);

    if (validAssignee) {
      await createNotification({
        recipientId: validAssignee,
        senderId: req.user._id,
        projectId: project._id,
        taskId: task._id,
        type: 'task_assigned',
        message: `${req.user.name} assigned you to "${task.title}" in ${project.name}`
      });
    }

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      taskId: task._id,
      action: 'task_created',
      details: `${req.user.name} created task "${task.title}"`
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('task:created', populated);
    }

    res.status(201).json({ message: 'Task created.', task: populated });
  } catch (err) {
    next(err);
  }
}

async function getProjectTasks(req, res, next) {
  try {
    const project = await Project.findById(req.params.projectId);
    if (!project) return res.status(404).json({ message: 'Project not found.' });

    if (!isProjectMember(project, req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'You are not authorized to view tasks in this project.' });
    }

    const { priority, assignedTo, search, status } = req.query;
    const query = { projectId: project._id };
    if (priority) query.priority = priority;
    if (assignedTo) query.assignedTo = assignedTo === 'unassigned' ? null : assignedTo;
    if (status) query.status = status;
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { labels: { $regex: search, $options: 'i' } }
      ];
    }

    const tasks = await Task.find(query)
      .populate('assignedTo', 'name username email profilePicture jobTitle')
      .populate('createdBy', 'name username email profilePicture')
      .sort({ order: 1, createdAt: -1 });

    const taskIds = tasks.map((t) => t._id);
    const commentCounts = await Comment.aggregate([
      { $match: { taskId: { $in: taskIds } } },
      { $group: { _id: '$taskId', count: { $sum: 1 } } }
    ]);
    const countMap = new Map(commentCounts.map((c) => [c._id.toString(), c.count]));

    const enriched = tasks.map((t) => {
      const obj = t.toObject();
      obj.commentCount = countMap.get(t._id.toString()) || 0;
      return obj;
    });

    res.json({ tasks: enriched });
  } catch (err) {
    next(err);
  }
}

async function getMyTasks(req, res, next) {
  try {
    const tasks = await Task.find({ assignedTo: req.user._id })
      .populate('projectId', 'name color status')
      .populate('assignedTo', 'name username email profilePicture')
      .populate('createdBy', 'name username profilePicture')
      .sort({ dueDate: 1, createdAt: -1 });

    const taskIds = tasks.map((t) => t._id);
    const commentCounts = await Comment.aggregate([
      { $match: { taskId: { $in: taskIds } } },
      { $group: { _id: '$taskId', count: { $sum: 1 } } }
    ]);
    const countMap = new Map(commentCounts.map((c) => [c._id.toString(), c.count]));

    const enriched = tasks.map((t) => {
      const obj = t.toObject();
      obj.commentCount = countMap.get(t._id.toString()) || 0;
      return obj;
    });

    res.json({ tasks: enriched });
  } catch (err) {
    next(err);
  }
}

async function getTaskById(req, res, next) {
  try {
    const task = await populateTask(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId._id || task.projectId);
    if (!project || (!isProjectMember(project, req.user._id) && req.user.role !== 'admin')) {
      return res.status(403).json({ message: 'You are not authorized to view this task.' });
    }

    res.json({ task });
  } catch (err) {
    next(err);
  }
}

async function updateTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId);
    if (!project || !isProjectMember(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized to edit this task.' });
    }

    const previousAssignee = task.assignedTo ? task.assignedTo.toString() : null;
    const previousStatus = task.status;

    const { title, description, assignedTo, status, priority, dueDate, labels } = req.body;
    if (title !== undefined) task.title = title.trim();
    if (description !== undefined) task.description = description.trim();
    if (priority !== undefined) task.priority = priority;
    if (dueDate !== undefined) task.dueDate = dueDate || null;
    if (labels !== undefined) {
      task.labels = Array.isArray(labels) ? labels.map((l) => String(l).trim()).filter(Boolean) : [];
    }

    if (status !== undefined && status !== task.status) {
      task.status = status;
    }

    if (assignedTo !== undefined) {
      if (assignedTo === null || assignedTo === '') {
        task.assignedTo = null;
      } else {
        if (!isProjectMember(project, assignedTo)) {
          return res.status(400).json({ message: 'Assigned user must be a member of this project.' });
        }
        task.assignedTo = assignedTo;
      }
    }

    await task.save();
    const populated = await populateTask(task._id);

    const newAssignee = task.assignedTo ? task.assignedTo.toString() : null;
    if (newAssignee && newAssignee !== previousAssignee) {
      await createNotification({
        recipientId: newAssignee,
        senderId: req.user._id,
        projectId: project._id,
        taskId: task._id,
        type: previousAssignee ? 'task_reassigned' : 'task_assigned',
        message: `${req.user.name} ${previousAssignee ? 'reassigned' : 'assigned'} "${task.title}" to you`
      });
    }

    if (status && status !== previousStatus) {
      const notifyTargets = new Set();
      if (task.assignedTo) notifyTargets.add(task.assignedTo.toString());
      if (task.createdBy) notifyTargets.add(task.createdBy.toString());
      for (const uid of notifyTargets) {
        await createNotification({
          recipientId: uid,
          senderId: req.user._id,
          projectId: project._id,
          taskId: task._id,
          type: 'task_status_changed',
          message: `${req.user.name} moved "${task.title}" from ${previousStatus} to ${status}`
        });
      }
    }

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      taskId: task._id,
      action: 'task_updated',
      details: `${req.user.name} updated task "${task.title}"`
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('task:updated', populated);
    }

    res.json({ message: 'Task updated.', task: populated });
  } catch (err) {
    next(err);
  }
}

async function deleteTask(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId);
    if (!project || !isProjectMember(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized to delete this task.' });
    }

    const isCreator = task.createdBy.toString() === req.user._id.toString();
    const isProjectOwner = project.ownerId.toString() === req.user._id.toString();
    if (!isCreator && !isProjectOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the task creator or project owner can delete this task.' });
    }

    await Comment.deleteMany({ taskId: task._id });
    await Task.deleteOne({ _id: task._id });

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      action: 'task_deleted',
      details: `${req.user.name} deleted task "${task.title}"`
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('task:deleted', { taskId: task._id.toString() });
    }

    res.json({ message: 'Task deleted.' });
  } catch (err) {
    next(err);
  }
}

async function updateTaskStatus(req, res, next) {
  try {
    const { status, order } = req.body;
    if (!status) return res.status(400).json({ message: 'Status is required.' });

    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId);
    if (!project || !isProjectMember(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized to move this task.' });
    }

    const previousStatus = task.status;
    task.status = status;
    if (typeof order === 'number') task.order = order;
    await task.save();

    const populated = await populateTask(task._id);

    if (previousStatus !== status) {
      const notifyTargets = new Set();
      if (task.assignedTo) notifyTargets.add(task.assignedTo.toString());
      if (task.createdBy) notifyTargets.add(task.createdBy.toString());
      for (const uid of notifyTargets) {
        await createNotification({
          recipientId: uid,
          senderId: req.user._id,
          projectId: project._id,
          taskId: task._id,
          type: 'task_status_changed',
          message: `${req.user.name} moved "${task.title}" to ${status}`
        });
      }

      await logActivity({
        projectId: project._id,
        userId: req.user._id,
        taskId: task._id,
        action: 'task_status_changed',
        details: `${req.user.name} moved "${task.title}" from ${previousStatus} to ${status}`
      });
    }

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('task:statusChanged', populated);
    }

    res.json({ message: 'Task status updated.', task: populated });
  } catch (err) {
    next(err);
  }
}

async function assignTask(req, res, next) {
  try {
    const { assignedTo } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId);
    if (!project || !isProjectMember(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized to assign this task.' });
    }

    const previousAssignee = task.assignedTo ? task.assignedTo.toString() : null;

    if (!assignedTo) {
      task.assignedTo = null;
    } else {
      if (!isProjectMember(project, assignedTo)) {
        return res.status(400).json({ message: 'Assigned user must be a member of this project.' });
      }
      task.assignedTo = assignedTo;
    }

    await task.save();
    const populated = await populateTask(task._id);

    if (assignedTo && assignedTo.toString() !== previousAssignee) {
      await createNotification({
        recipientId: assignedTo,
        senderId: req.user._id,
        projectId: project._id,
        taskId: task._id,
        type: previousAssignee ? 'task_reassigned' : 'task_assigned',
        message: `${req.user.name} ${previousAssignee ? 'reassigned' : 'assigned'} "${task.title}" to you`
      });

      await logActivity({
        projectId: project._id,
        userId: req.user._id,
        taskId: task._id,
        action: 'task_assigned',
        details: `${req.user.name} assigned "${task.title}"`
      });
    }

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('task:assigned', populated);
    }

    res.json({ message: 'Task assignment updated.', task: populated });
  } catch (err) {
    next(err);
  }
}

async function uploadTaskAttachment(req, res, next) {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ message: 'Task not found.' });

    const project = await Project.findById(task.projectId);
    if (!project || !isProjectMember(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized to attach files to this task.' });
    }

    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded.' });
    }

    task.attachments.push({
      filename: req.file.filename,
      originalName: req.file.originalname,
      url: `/uploads/${req.file.filename}`,
      mimetype: req.file.mimetype,
      size: req.file.size,
      uploadedBy: req.user._id
    });

    await task.save();
    const populated = await populateTask(task._id);

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('task:updated', populated);
    }

    res.status(201).json({ message: 'File attached.', task: populated });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createTask,
  getProjectTasks,
  getMyTasks,
  getTaskById,
  updateTask,
  deleteTask,
  updateTaskStatus,
  assignTask,
  uploadTaskAttachment
};
