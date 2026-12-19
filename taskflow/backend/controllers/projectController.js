const Project = require('../models/Project');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const User = require('../models/User');
const Activity = require('../models/Activity');
const { createNotification, getSocketIO } = require('../services/notificationService');
const { logActivity, checkApproachingDeadlines } = require('../services/activityService');

function isMemberOrOwner(project, userId) {
  const uid = userId.toString();
  const ownerStr = project.ownerId._id ? project.ownerId._id.toString() : project.ownerId.toString();
  if (ownerStr === uid) return true;
  return project.members.some((m) => (m._id ? m._id.toString() : m.toString()) === uid);
}

function isOwner(project, userId) {
  const uid = userId.toString();
  const ownerStr = project.ownerId._id ? project.ownerId._id.toString() : project.ownerId.toString();
  return ownerStr === uid;
}

async function createProject(req, res, next) {
  try {
    const { name, description, status, visibility, startDate, dueDate, color, members } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Project name is required.' });
    }

    const memberIds = Array.isArray(members) ? [...new Set(members.map(String))] : [];
    if (!memberIds.includes(req.user._id.toString())) {
      memberIds.unshift(req.user._id.toString());
    }

    const project = await Project.create({
      name: name.trim(),
      description: description ? description.trim() : '',
      ownerId: req.user._id,
      members: memberIds,
      status: status || 'Active',
      visibility: visibility || 'private',
      color: color || '#6366f1',
      startDate: startDate || Date.now(),
      dueDate: dueDate || null
    });

    const populated = await Project.findById(project._id)
      .populate('ownerId', 'name username email profilePicture jobTitle')
      .populate('members', 'name username email profilePicture jobTitle');

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      action: 'project_created',
      details: `${req.user.name} created project "${project.name}"`
    });

    for (const mId of memberIds) {
      if (mId !== req.user._id.toString()) {
        await createNotification({
          recipientId: mId,
          senderId: req.user._id,
          projectId: project._id,
          type: 'project_member_added',
          message: `${req.user.name} added you to project "${project.name}"`
        });
      }
    }

    res.status(201).json({ message: 'Project created.', project: populated });
  } catch (err) {
    next(err);
  }
}

async function getProjects(req, res, next) {
  try {
    const projects = await Project.find({
      $or: [{ ownerId: req.user._id }, { members: req.user._id }]
    })
      .populate('ownerId', 'name username email profilePicture jobTitle')
      .populate('members', 'name username email profilePicture jobTitle')
      .sort({ updatedAt: -1 });

    // Attach task counts per project for clean UI cards
    const projectIds = projects.map((p) => p._id);
    const taskStats = await Task.aggregate([
      { $match: { projectId: { $in: projectIds } } },
      {
        $group: {
          _id: '$projectId',
          total: { $sum: 1 },
          done: { $sum: { $cond: [{ $eq: ['$status', 'Done'] }, 1, 0] } }
        }
      }
    ]);

    const statsMap = new Map(taskStats.map((s) => [s._id.toString(), s]));
    const enriched = projects.map((p) => {
      const obj = p.toObject();
      const s = statsMap.get(p._id.toString()) || { total: 0, done: 0 };
      obj.taskCount = s.total;
      obj.completedTaskCount = s.done;
      return obj;
    });

    res.json({ projects: enriched });
  } catch (err) {
    next(err);
  }
}

async function getProjectById(req, res, next) {
  try {
    const project = await Project.findById(req.params.id)
      .populate('ownerId', 'name username email profilePicture jobTitle')
      .populate('members', 'name username email profilePicture jobTitle');

    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    if (!isMemberOrOwner(project, req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'You do not have access to this project.' });
    }

    res.json({ project });
  } catch (err) {
    next(err);
  }
}

async function updateProject(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    if (!isOwner(project, req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the project owner can edit project details.' });
    }

    const { name, description, status, visibility, startDate, dueDate, color, ownerId } = req.body;
    if (name !== undefined) project.name = name.trim();
    if (description !== undefined) project.description = description.trim();
    if (status !== undefined) project.status = status;
    if (visibility !== undefined) project.visibility = visibility;
    if (startDate !== undefined) project.startDate = startDate;
    if (dueDate !== undefined) project.dueDate = dueDate || null;
    if (color !== undefined) project.color = color;

    if (ownerId && ownerId.toString() !== project.ownerId.toString()) {
      const newOwner = await User.findById(ownerId);
      if (!newOwner) {
        return res.status(404).json({ message: 'New project owner user not found.' });
      }
      project.ownerId = newOwner._id;
    }

    await project.save();
    const populated = await Project.findById(project._id)
      .populate('ownerId', 'name username email profilePicture jobTitle')
      .populate('members', 'name username email profilePicture jobTitle');

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      action: 'project_updated',
      details: `${req.user.name} updated project "${project.name}"`
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('project:updated', populated);
    }

    res.json({ message: 'Project updated.', project: populated });
  } catch (err) {
    next(err);
  }
}

async function deleteProject(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    if (!isOwner(project, req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the project owner can delete this project.' });
    }

    const tasks = await Task.find({ projectId: project._id }).select('_id');
    const taskIds = tasks.map((t) => t._id);
    await Comment.deleteMany({ taskId: { $in: taskIds } });
    await Task.deleteMany({ projectId: project._id });
    await Activity.deleteMany({ projectId: project._id });
    await Project.deleteOne({ _id: project._id });

    res.json({ message: 'Project and all associated tasks deleted.' });
  } catch (err) {
    next(err);
  }
}

async function addMember(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    if (!isOwner(project, req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the project owner can manage project membership.' });
    }

    const { userId, email, username } = req.body;
    let user = null;
    if (userId) {
      user = await User.findById(userId);
    } else if (email || username) {
      const identifier = (email || username).trim().toLowerCase();
      user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] });
    }

    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    const alreadyMember = project.members.some((m) => m.toString() === user._id.toString());
    if (alreadyMember) {
      return res.status(409).json({ message: `${user.name} is already a member of this project.` });
    }

    project.members.push(user._id);
    await project.save();

    const populated = await Project.findById(project._id)
      .populate('ownerId', 'name username email profilePicture jobTitle')
      .populate('members', 'name username email profilePicture jobTitle');

    await createNotification({
      recipientId: user._id,
      senderId: req.user._id,
      projectId: project._id,
      type: 'project_member_added',
      message: `${req.user.name} added you to project "${project.name}"`
    });

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      action: 'member_added',
      details: `${req.user.name} added ${user.name} to "${project.name}"`
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('project:updated', populated);
    }

    res.json({ message: `${user.name} added to project.`, project: populated });
  } catch (err) {
    next(err);
  }
}

async function removeMember(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found.' });
    }

    if (!isOwner(project, req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only the project owner can remove members.' });
    }

    const targetUserId = req.params.userId;
    if (project.ownerId.toString() === targetUserId) {
      return res.status(400).json({ message: 'Cannot remove the project owner. Transfer ownership first.' });
    }

    project.members = project.members.filter((m) => m.toString() !== targetUserId);
    await project.save();

    // Unassign tasks assigned to the removed member
    await Task.updateMany(
      { projectId: project._id, assignedTo: targetUserId },
      { $set: { assignedTo: null } }
    );

    const populated = await Project.findById(project._id)
      .populate('ownerId', 'name username email profilePicture jobTitle')
      .populate('members', 'name username email profilePicture jobTitle');

    await logActivity({
      projectId: project._id,
      userId: req.user._id,
      action: 'member_removed',
      details: `${req.user.name} removed a member from "${project.name}"`
    });

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('project:updated', populated);
    }

    res.json({ message: 'Member removed from project.', project: populated });
  } catch (err) {
    next(err);
  }
}

async function addColumn(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    if (!isMemberOrOwner(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized for this project.' });
    }

    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ message: 'Column name is required.' });
    if (project.columns.includes(name)) {
      return res.status(409).json({ message: 'Column already exists.' });
    }

    project.columns.push(name);
    await project.save();

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('project:columns', { columns: project.columns });
    }

    res.json({ message: 'Column added.', columns: project.columns });
  } catch (err) {
    next(err);
  }
}

async function renameColumn(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    if (!isMemberOrOwner(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized for this project.' });
    }

    const { oldName, newName } = req.body;
    const trimmedNew = (newName || '').trim();
    if (!oldName || !trimmedNew) {
      return res.status(400).json({ message: 'Both oldName and newName are required.' });
    }

    const idx = project.columns.indexOf(oldName);
    if (idx === -1) return res.status(404).json({ message: 'Column not found.' });
    if (oldName !== trimmedNew && project.columns.includes(trimmedNew)) {
      return res.status(409).json({ message: 'A column with that name already exists.' });
    }

    project.columns[idx] = trimmedNew;
    await project.save();

    await Task.updateMany(
      { projectId: project._id, status: oldName },
      { $set: { status: trimmedNew } }
    );

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('project:columns', { columns: project.columns });
    }

    res.json({ message: 'Column renamed.', columns: project.columns });
  } catch (err) {
    next(err);
  }
}

async function deleteColumn(req, res, next) {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    if (!isMemberOrOwner(project, req.user._id)) {
      return res.status(403).json({ message: 'Not authorized for this project.' });
    }

    const columnName = decodeURIComponent(req.params.columnName);
    if (!project.columns.includes(columnName)) {
      return res.status(404).json({ message: 'Column not found.' });
    }

    const taskCount = await Task.countDocuments({ projectId: project._id, status: columnName });
    if (taskCount > 0) {
      return res.status(400).json({ message: 'Only empty columns can be deleted. Move or delete tasks first.' });
    }

    project.columns = project.columns.filter((c) => c !== columnName);
    await project.save();

    const io = getSocketIO();
    if (io) {
      io.to(`project:${project._id.toString()}`).emit('project:columns', { columns: project.columns });
    }

    res.json({ message: 'Column deleted.', columns: project.columns });
  } catch (err) {
    next(err);
  }
}

async function getDashboardSummary(req, res, next) {
  try {
    // Check approaching deadlines in background
    checkApproachingDeadlines(req.user._id);

    const projects = await Project.find({
      $or: [{ ownerId: req.user._id }, { members: req.user._id }]
    }).select('_id name status color dueDate');

    const projectIds = projects.map((p) => p._id);
    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => p.status === 'Active').length;
    const completedProjects = projects.filter((p) => p.status === 'Completed').length;

    const assignedTasks = await Task.find({ assignedTo: req.user._id })
      .populate('projectId', 'name color')
      .sort({ dueDate: 1 });

    const now = new Date();
    const totalAssignedTasks = assignedTasks.length;
    const pendingTasks = assignedTasks.filter((t) => t.status !== 'Done').length;
    const overdueTasks = assignedTasks.filter(
      (t) => t.status !== 'Done' && t.dueDate && new Date(t.dueDate) < now
    ).length;

    const upcomingDeadlines = await Task.find({
      projectId: { $in: projectIds },
      status: { $ne: 'Done' },
      dueDate: { $ne: null }
    })
      .populate('projectId', 'name color')
      .populate('assignedTo', 'name username profilePicture')
      .sort({ dueDate: 1 })
      .limit(6);

    const recentActivities = await Activity.find({ projectId: { $in: projectIds } })
      .populate('userId', 'name username profilePicture')
      .populate('projectId', 'name color')
      .sort({ createdAt: -1 })
      .limit(10);

    res.json({
      stats: {
        totalProjects,
        activeProjects,
        completedProjects,
        totalAssignedTasks,
        pendingTasks,
        overdueTasks
      },
      upcomingDeadlines,
      recentActivities,
      projects: projects.slice(0, 5)
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject,
  addMember,
  removeMember,
  addColumn,
  renameColumn,
  deleteColumn,
  getDashboardSummary
};
