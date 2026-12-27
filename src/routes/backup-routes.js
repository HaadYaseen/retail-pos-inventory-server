const express = require('express');
const backupRouter = express.Router();
const BackupController = require('../controllers/backup-controllers');
const checkAuth = require('../middleware/check-auth');
const authorizeRoles = require('../middleware/authorized-roles');
const audit = require('../middleware/audit');
const CONSTANT_ENUM = require('../helpers/constant-enums');

const API = {
    CREATE_BACKUP: '/create',
    CREATE_BACKUP_WITH_UPLOAD: '/create-with-upload',
    GET_ALL_BACKUPS: '/',
    GET_BACKUP_BY_ID: '/:id',
    DELETE_BACKUP: '/:id'
};

// Create backup with AWS upload - only admin can access
backupRouter.post(
    API.CREATE_BACKUP_WITH_UPLOAD,
    audit,
    checkAuth,
    authorizeRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]),
    BackupController.createBackupWithUpload
);

// Create backup (direct download) - only admin can access
backupRouter.post(
    API.CREATE_BACKUP,
    audit,
    checkAuth,
    authorizeRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]),
    BackupController.createBackup
);

// Get all backups - only admin can access
backupRouter.get(
    API.GET_ALL_BACKUPS,
    audit,
    checkAuth,
    authorizeRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]),
    BackupController.getAllBackups
);

// Get backup by ID - only admin can access
backupRouter.get(
    API.GET_BACKUP_BY_ID,
    audit,
    checkAuth,
    authorizeRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]),
    BackupController.getBackupById
);

// Delete backup - only admin can access
backupRouter.delete(
    API.DELETE_BACKUP,
    audit,
    checkAuth,
    authorizeRoles([CONSTANT_ENUM.USER_ROLE.ADMIN]),
    BackupController.deleteBackup
);

module.exports = backupRouter;