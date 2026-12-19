require('dotenv').config();
const dayjs = require('dayjs');
const { connectDB, disconnectDB } = require('./config/db');
const User = require('./models/User');
const Project = require('./models/Project');
const Task = require('./models/Task');
const Comment = require('./models/Comment');
const Notification = require('./models/Notification');
const Activity = require('./models/Activity');

async function seedData({ skipIfExists = false } = {}) {
  const existingUsers = await User.countDocuments();
  if (skipIfExists && existingUsers > 0) {
    return;
  }

  await Promise.all([
    User.deleteMany({}),
    Project.deleteMany({}),
    Task.deleteMany({}),
    Comment.deleteMany({}),
    Notification.deleteMany({}),
    Activity.deleteMany({})
  ]);

  const users = await User.create([
    {
      name: 'Alex Morgan',
      username: 'alex',
      email: 'alex@taskflow.io',
      password: 'Password123!',
      role: 'manager',
      jobTitle: 'Product Lead',
      bio: 'Leading product strategy and sprint execution at TaskFlow.'
    },
    {
      name: 'Maya Lin',
      username: 'maya',
      email: 'maya@taskflow.io',
      password: 'Password123!',
      role: 'member',
      jobTitle: 'Senior Frontend Engineer',
      bio: 'Design systems, accessibility, and interactive Kanban workflows.'
    },
    {
      name: 'Liam Patel',
      username: 'liam',
      email: 'liam@taskflow.io',
      password: 'Password123!',
      role: 'member',
      jobTitle: 'Backend Architect',
      bio: 'APIs, database modeling, and real-time Socket.IO infrastructure.'
    },
    {
      name: 'Sofia Reyes',
      username: 'sofia',
      email: 'sofia@taskflow.io',
      password: 'Password123!',
      role: 'member',
      jobTitle: 'UI/UX Designer',
      bio: 'Crafting clean SaaS interfaces and user flows.'
    }
  ]);

  const [alex, maya, liam, sofia] = users;

  const projects = await Project.create([
    {
      name: 'TaskFlow Web Platform v2',
      description: 'Core SaaS launch roadmap including real-time Kanban boards, notifications, and mobile responsiveness.',
      ownerId: alex._id,
      members: [alex._id, maya._id, liam._id, sofia._id],
      status: 'Active',
      visibility: 'private',
      color: '#6366f1',
      startDate: dayjs().subtract(14, 'day').toDate(),
      dueDate: dayjs().add(21, 'day').toDate()
    },
    {
      name: 'Mobile Companion App',
      description: 'Cross-platform push notifications and offline task sync for iOS and Android.',
      ownerId: maya._id,
      members: [maya._id, alex._id, sofia._id],
      status: 'Active',
      visibility: 'private',
      color: '#0ea5e9',
      startDate: dayjs().subtract(5, 'day').toDate(),
      dueDate: dayjs().add(35, 'day').toDate()
    },
    {
      name: 'Q4 Security & Compliance Audit',
      description: 'JWT rotation, RBAC verification, and penetration testing checklist.',
      ownerId: liam._id,
      members: [liam._id, alex._id],
      status: 'Completed',
      visibility: 'private',
      color: '#10b981',
      startDate: dayjs().subtract(45, 'day').toDate(),
      dueDate: dayjs().subtract(3, 'day').toDate()
    }
  ]);

  const [webProj, mobileProj, secProj] = projects;

  const tasks = await Task.create([
    {
      projectId: webProj._id,
      title: 'Design Kanban drag-and-drop card interactions',
      description: 'Implement smooth HTML5 drag-and-drop across columns with optimistic UI updates and instant persistence.',
      assignedTo: maya._id,
      createdBy: alex._id,
      status: 'In Progress',
      priority: 'High',
      dueDate: dayjs().add(2, 'day').toDate(),
      labels: ['Frontend', 'UX']
    },
    {
      projectId: webProj._id,
      title: 'Implement Socket.IO project room authorization',
      description: 'Verify project membership in MongoDB before allowing any socket to join a project room.',
      assignedTo: liam._id,
      createdBy: alex._id,
      status: 'Review',
      priority: 'Urgent',
      dueDate: dayjs().add(1, 'day').toDate(),
      labels: ['Backend', 'Security']
    },
    {
      projectId: webProj._id,
      title: 'Create empty state illustrations and dark mode tokens',
      description: 'Ensure light and dark mode contrast ratios meet WCAG AA across all cards and modals.',
      assignedTo: sofia._id,
      createdBy: alex._id,
      status: 'To Do',
      priority: 'Medium',
      dueDate: dayjs().add(5, 'day').toDate(),
      labels: ['Design', 'UI']
    },
    {
      projectId: webProj._id,
      title: 'Set up Multer file upload validation',
      description: 'Restrict file extensions and enforce 5MB size limit for task attachments.',
      assignedTo: alex._id,
      createdBy: liam._id,
      status: 'Done',
      priority: 'Low',
      dueDate: dayjs().subtract(2, 'day').toDate(),
      labels: ['Backend']
    },
    {
      projectId: webProj._id,
      title: 'Audit overdue task badge & dashboard metrics',
      description: 'Ensure overdue tasks are highlighted on My Tasks and Dashboard.',
      assignedTo: alex._id,
      createdBy: maya._id,
      status: 'To Do',
      priority: 'High',
      dueDate: dayjs().subtract(1, 'day').toDate(),
      labels: ['Dashboard', 'QA']
    },
    {
      projectId: mobileProj._id,
      title: 'Wireframe push notification preferences screen',
      description: 'Allow users to toggle task assignment and comment notifications.',
      assignedTo: sofia._id,
      createdBy: maya._id,
      status: 'In Progress',
      priority: 'Medium',
      dueDate: dayjs().add(7, 'day').toDate(),
      labels: ['Mobile', 'Design']
    },
    {
      projectId: secProj._id,
      title: 'Verify bcrypt password hashing and JWT expiry',
      description: 'Confirm password field is never serialized in any API response.',
      assignedTo: liam._id,
      createdBy: liam._id,
      status: 'Done',
      priority: 'High',
      dueDate: dayjs().subtract(5, 'day').toDate(),
      labels: ['Security']
    }
  ]);

  await Comment.create([
    {
      taskId: tasks[0]._id,
      userId: alex._id,
      text: 'Make sure column counts update immediately when a card is dropped!'
    },
    {
      taskId: tasks[0]._id,
      userId: maya._id,
      text: 'Already wired up with optimistic DOM updates and Socket.IO broadcast.'
    },
    {
      taskId: tasks[1]._id,
      userId: liam._id,
      text: 'Socket middleware verifies the JWT and checks Project.members before joining.'
    }
  ]);

  await Notification.create([
    {
      recipientId: alex._id,
      senderId: maya._id,
      projectId: webProj._id,
      taskId: tasks[4]._id,
      type: 'task_assigned',
      message: 'Maya Lin assigned you to "Audit overdue task badge & dashboard metrics" in TaskFlow Web Platform v2',
      isRead: false
    },
    {
      recipientId: alex._id,
      senderId: liam._id,
      projectId: webProj._id,
      taskId: tasks[1]._id,
      type: 'task_status_changed',
      message: 'Liam Patel moved "Implement Socket.IO project room authorization" to Review',
      isRead: false
    },
    {
      recipientId: maya._id,
      senderId: alex._id,
      projectId: webProj._id,
      taskId: tasks[0]._id,
      type: 'comment_added',
      message: 'Alex Morgan commented on "Design Kanban drag-and-drop card interactions"',
      isRead: false
    }
  ]);

  await Activity.create([
    {
      projectId: webProj._id,
      userId: alex._id,
      taskId: tasks[0]._id,
      action: 'task_created',
      details: 'Alex Morgan created task "Design Kanban drag-and-drop card interactions"'
    },
    {
      projectId: webProj._id,
      userId: liam._id,
      taskId: tasks[1]._id,
      action: 'task_status_changed',
      details: 'Liam Patel moved "Implement Socket.IO project room authorization" from In Progress to Review'
    },
    {
      projectId: webProj._id,
      userId: maya._id,
      taskId: tasks[0]._id,
      action: 'comment_added',
      details: 'Maya Lin commented on "Design Kanban drag-and-drop card interactions"'
    }
  ]);

  console.log('Sample seed data inserted successfully.');
}

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      await seedData({ skipIfExists: false });
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('Seed failed:', err);
      process.exit(1);
    }
  })();
}

module.exports = { seedData };
