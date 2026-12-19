require('dotenv').config();
process.env.USE_MEMORY_DB = 'true';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret_key';

const assert = require('assert');
const http = require('http');
const { connectDB, disconnectDB } = require('../config/db');
const { app } = require('../server');

// Attach Socket.IO to a dedicated test server
const { Server } = require('socket.io');
const { initSockets } = require('../sockets/socketHandler');

async function runTests() {
  await connectDB();

  const testServer = http.createServer(app);
  const io = new Server(testServer, { cors: { origin: '*' } });
  initSockets(io);

  await new Promise((resolve) => testServer.listen(0, resolve));
  const { port } = testServer.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function req(path, { method = 'GET', token, body } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  }

  let passed = 0;
  function check(name, condition) {
    assert(condition, `Failed: ${name}`);
    passed += 1;
    console.log(`  [PASS] ${name}`);
  }

  try {
    console.log('\nRunning TaskFlow API & Authorization Integration Tests...\n');

    // 1. Auth: Register & Login
    const reg1 = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Owner User', username: 'owner1', email: 'owner1@test.com', password: 'Password123!' }
    });
    check('Register owner returns 201 and token', reg1.status === 201 && Boolean(reg1.data.token));
    check('Password is never exposed in register response', reg1.data.user.password === undefined);

    const reg2 = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Member User', username: 'member1', email: 'member1@test.com', password: 'Password123!' }
    });
    check('Register member returns 201', reg2.status === 201);

    const reg3 = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Outsider User', username: 'outsider1', email: 'outsider1@test.com', password: 'Password123!' }
    });
    check('Register outsider returns 201', reg3.status === 201);

    const loginRes = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'owner1@test.com', password: 'Password123!' }
    });
    check('Login returns 200 and JWT', loginRes.status === 200 && Boolean(loginRes.data.token));

    const ownerToken = loginRes.data.token;
    const memberToken = reg2.data.token;
    const outsiderToken = reg3.data.token;
    const memberId = reg2.data.user._id;
    const outsiderId = reg3.data.user._id;

    const meRes = await req('/api/auth/me', { token: ownerToken });
    check('GET /api/auth/me returns current user', meRes.status === 200 && meRes.data.user.email === 'owner1@test.com');

    // 2. Projects & Membership
    const projRes = await req('/api/projects', {
      method: 'POST',
      token: ownerToken,
      body: { name: 'Alpha Launch', description: 'Core product launch', status: 'Active' }
    });
    check('Create project returns 201', projRes.status === 201);
    const projectId = projRes.data.project._id;

    const outsiderProj = await req(`/api/projects/${projectId}`, { token: outsiderToken });
    check('Outsider cannot access private project (403)', outsiderProj.status === 403);

    const addMemRes = await req(`/api/projects/${projectId}/members`, {
      method: 'POST',
      token: ownerToken,
      body: { userId: memberId }
    });
    check('Owner can add member to project', addMemRes.status === 200 && addMemRes.data.project.members.length === 2);

    const nonOwnerAdd = await req(`/api/projects/${projectId}/members`, {
      method: 'POST',
      token: memberToken,
      body: { userId: outsiderId }
    });
    check('Non-owner cannot add members (403)', nonOwnerAdd.status === 403);

    // 3. Tasks & Assignment
    const badAssign = await req('/api/tasks', {
      method: 'POST',
      token: ownerToken,
      body: { projectId, title: 'Invalid Task', assignedTo: outsiderId }
    });
    check('Cannot assign task to non-member (400)', badAssign.status === 400);

    const taskRes = await req('/api/tasks', {
      method: 'POST',
      token: ownerToken,
      body: {
        projectId,
        title: 'Build Kanban UI',
        description: 'Implement drag and drop',
        assignedTo: memberId,
        priority: 'High',
        labels: ['Frontend']
      }
    });
    check('Create task with valid assignee returns 201', taskRes.status === 201);
    const taskId = taskRes.data.task._id;

    const statusRes = await req(`/api/tasks/${taskId}/status`, {
      method: 'PATCH',
      token: memberToken,
      body: { status: 'In Progress' }
    });
    check('Member can update task status', statusRes.status === 200 && statusRes.data.task.status === 'In Progress');

    const myTasksRes = await req('/api/tasks/my-tasks', { token: memberToken });
    check('GET /api/tasks/my-tasks returns assigned task', myTasksRes.status === 200 && myTasksRes.data.tasks.length === 1);

    // 4. Comments
    const commentRes = await req(`/api/tasks/${taskId}/comments`, {
      method: 'POST',
      token: memberToken,
      body: { text: 'Working on this now!' }
    });
    check('Member can add comment', commentRes.status === 201);
    const commentId = commentRes.data.comment._id;

    const editCommentRes = await req(`/api/comments/${commentId}`, {
      method: 'PUT',
      token: memberToken,
      body: { text: 'Updated comment text' }
    });
    check('Author can edit own comment with history preserved', editCommentRes.status === 200 && editCommentRes.data.comment.editHistory.length === 1);

    const otherEdit = await req(`/api/comments/${commentId}`, {
      method: 'PUT',
      token: ownerToken,
      body: { text: 'Hijack' }
    });
    check('Other user cannot edit someone else comment (403)', otherEdit.status === 403);

    // 5. Notifications
    const notifRes = await req('/api/notifications', { token: memberToken });
    check('Member received project & task notifications', notifRes.status === 200 && notifRes.data.unreadCount >= 2);

    const readAllRes = await req('/api/notifications/read-all', { method: 'PATCH', token: memberToken });
    check('Mark all notifications read works', readAllRes.status === 200 && readAllRes.data.unreadCount === 0);

    // 6. Dashboard & Cleanup
    const dashRes = await req('/api/projects/dashboard/summary', { token: memberToken });
    check('Dashboard summary returns expected stats', dashRes.status === 200 && dashRes.data.stats.totalProjects === 1);

    const delTask = await req(`/api/tasks/${taskId}`, { method: 'DELETE', token: ownerToken });
    check('Owner can delete task', delTask.status === 200);

    const delProj = await req(`/api/projects/${projectId}`, { method: 'DELETE', token: ownerToken });
    check('Owner can delete project', delProj.status === 200);

    console.log(`\nAll ${passed} integration checks passed!\n`);
  } finally {
    io.close();
    testServer.close();
    await disconnectDB();
  }
}

runTests().catch((err) => {
  console.error('\nTest suite failed:', err);
  process.exit(1);
});
