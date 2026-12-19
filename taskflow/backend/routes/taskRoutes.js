const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const commentController = require('../controllers/commentController');
const { protect } = require('../middleware/authMiddleware');
const { uploadAttachment } = require('../middleware/uploadMiddleware');

router.use(protect);

router.post('/', taskController.createTask);
router.get('/my-tasks', taskController.getMyTasks);
router.get('/project/:projectId', taskController.getProjectTasks);
router.get('/:id', taskController.getTaskById);
router.put('/:id', taskController.updateTask);
router.delete('/:id', taskController.deleteTask);
router.patch('/:id/status', taskController.updateTaskStatus);
router.patch('/:id/assign', taskController.assignTask);
router.post('/:id/attachments', uploadAttachment.single('file'), taskController.uploadTaskAttachment);

// Nested comment routes on tasks
router.post('/:id/comments', commentController.addComment);
router.get('/:id/comments', commentController.getTaskComments);

module.exports = router;
