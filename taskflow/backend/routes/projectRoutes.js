const express = require('express');
const router = express.Router();
const projectController = require('../controllers/projectController');
const { protect } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/dashboard/summary', projectController.getDashboardSummary);
router.post('/', projectController.createProject);
router.get('/', projectController.getProjects);
router.get('/:id', projectController.getProjectById);
router.put('/:id', projectController.updateProject);
router.delete('/:id', projectController.deleteProject);
router.post('/:id/members', projectController.addMember);
router.delete('/:id/members/:userId', projectController.removeMember);

router.post('/:id/columns', projectController.addColumn);
router.put('/:id/columns', projectController.renameColumn);
router.delete('/:id/columns/:columnName', projectController.deleteColumn);

module.exports = router;
