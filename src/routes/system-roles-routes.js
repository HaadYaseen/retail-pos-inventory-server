const express = require('express');
const router = express.Router();
const {
    getAllRoles,
    getRoleById,
    createRole,
    updateRole,
    deleteRole,
    getAvailablePermissions
} = require('../controllers/system-roles-controllers');
const checkAuth = require('../middleware/check-auth');
const authorizedRoles = require('../middleware/authorized-roles');

// All routes require authentication
router.use(checkAuth);

// Get available permissions (no specific role required)
router.get('/permissions', getAvailablePermissions);

// All other routes require admin role
router.use(authorizedRoles(['admin']));

// CRUD operations
router.get('/', getAllRoles);
router.get('/:id', getRoleById);
router.post('/', createRole);
router.put('/:id', updateRole);
router.delete('/:id', deleteRole);

module.exports = router; 