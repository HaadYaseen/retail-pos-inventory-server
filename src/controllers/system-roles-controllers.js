const SystemRoles = require('../models/system-roles');
const { PERMISSION_SCOPES } = require('../utils/common');

// Get all roles for organization
const getAllRoles = async (req, res) => {
    try {
        const organizationId = req?.user?.organization?._id || req?.user?.organization;
        
        if (!organizationId) {
            return res.status(400).json({
                status: false,
                message: 'Organization not found'
            });
        }

        const roles = await SystemRoles.find({
            organization: organizationId,
            isDeleted: false
        }).populate('createdBy', 'name');
        return res.status(200).json({
            status: true,
            message: 'Roles retrieved successfully',
            data: roles
        });
    } catch (error) {
        console.error('Error in getAllRoles:', error);
        return res.status(500).json({
            status: false,
            message: 'Internal server error',
            error: error.message
        });
    }
};

// Get single role by ID
const getRoleById = async (req, res) => {
    try {
        const { id } = req.params;
        const organizationId = req?.user?.organization?._id || req?.user?.organization;

        if (!organizationId) {
            return res.status(400).json({
                status: false,
                message: 'Organization not found'
            });
        }

        const role = await SystemRoles.findOne({
            _id: id,
            organization: organizationId,
            isDeleted: false
        }).populate('createdBy', 'name');

        if (!role) {
            return res.status(404).json({
                status: false,
                message: 'Role not found'
            });
        }

        return res.status(200).json({
            status: true,
            message: 'Role retrieved successfully',
            data: role
        });
    } catch (error) {
        console.error('Error in getRoleById:', error);
        return res.status(500).json({
            status: false,
            message: 'Internal server error',
            error: error.message
        });
    }
};

// Create new role
const createRole = async (req, res) => {
    try {
        const { name, permissions } = req.body;
        const organizationId = req?.user?.organization?._id || req?.user?.organization;
        const createdBy = req?.user?._id || req?.user?.id;

        if (!organizationId) {
            return res.status(400).json({
                status: false,
                message: 'Organization not found'
            });
        }

        if (!name || !permissions || !Array.isArray(permissions)) {
            return res.status(400).json({
                status: false,
                message: 'Name and permissions array are required'
            });
        }

        // Check if role name already exists in organization
        const existingRole = await SystemRoles.findOne({
            name: name,
            organization: organizationId,
            isDeleted: false
        });

        if (existingRole) {
            return res.status(400).json({
                status: false,
                message: 'Role name already exists in this organization'
            });
        }

        // Validate permissions
        const validPermissions = Object.values(PERMISSION_SCOPES);
        const invalidPermissions = permissions.filter(perm => !validPermissions.includes(perm));
        
        if (invalidPermissions.length > 0) {
            return res.status(400).json({
                status: false,
                message: `Invalid permissions: ${invalidPermissions.join(', ')}`
            });
        }

        const newRole = new SystemRoles({
            name,
            permissions,
            organization: organizationId,
            createdBy
        });

        await newRole.save();

        const populatedRole = await SystemRoles.findById(newRole._id)
            .populate('createdBy', 'name');

        return res.status(201).json({
            status: true,
            message: 'Role created successfully',
            data: populatedRole
        });
    } catch (error) {
        console.error('Error in createRole:', error);
        return res.status(500).json({
            status: false,
            message: 'Internal server error',
            error: error.message
        });
    }
};

// Update role
const updateRole = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, permissions } = req.body;
        const organizationId = req?.user?.organization?._id || req?.user?.organization;

        if (!organizationId) {
            return res.status(400).json({
                status: false,
                message: 'Organization not found'
            });
        }

        const role = await SystemRoles.findOne({
            _id: id,
            organization: organizationId,
            isDeleted: false
        });

        if (!role) {
            return res.status(404).json({
                status: false,
                message: 'Role not found'
            });
        }

        // Check if new name already exists (excluding current role)
        if (name && name !== role.name) {
            const existingRole = await SystemRoles.findOne({
                name: name,
                organization: organizationId,
                isDeleted: false,
                _id: { $ne: id }
            });

            if (existingRole) {
                return res.status(400).json({
                    status: false,
                    message: 'Role name already exists in this organization'
                });
            }
        }

        // Validate permissions if provided
        if (permissions && Array.isArray(permissions)) {
            const validPermissions = Object.values(PERMISSION_SCOPES);
            const invalidPermissions = permissions.filter(perm => !validPermissions.includes(perm));
            
            if (invalidPermissions.length > 0) {
                return res.status(400).json({
                    status: false,
                    message: `Invalid permissions: ${invalidPermissions.join(', ')}`
                });
            }
        }

        // Update role
        const updateData = {};
        if (name) updateData.name = name;
        if (permissions) updateData.permissions = permissions;

        const updatedRole = await SystemRoles.findByIdAndUpdate(
            id,
            updateData,
            { new: true }
        ).populate('createdBy', 'name');

        return res.status(200).json({
            status: true,
            message: 'Role updated successfully',
            data: updatedRole
        });
    } catch (error) {
        console.error('Error in updateRole:', error);
        return res.status(500).json({
            status: false,
            message: 'Internal server error',
            error: error.message
        });
    }
};

// Delete role (soft delete)
const deleteRole = async (req, res) => {
    try {
        const { id } = req.params;
        const organizationId = req?.user?.organization?._id || req?.user?.organization;

        if (!organizationId) {
            return res.status(400).json({
                status: false,
                message: 'Organization not found'
            });
        }

        const role = await SystemRoles.findOne({
            _id: id,
            organization: organizationId,
            isDeleted: false
        });

        if (!role) {
            return res.status(404).json({
                status: false,
                message: 'Role not found'
            });
        }

        // Check if role is being used by any users
        const User = require('../models/user-model');
        const usersWithRole = await User.findOne({
            systemRole: id,
            isDeleted: false
        });

        if (usersWithRole) {
            return res.status(400).json({
                status: false,
                message: 'Cannot delete role as it is assigned to users'
            });
        }

        // Soft delete
        await SystemRoles.findByIdAndUpdate(id, { isDeleted: true });

        return res.status(200).json({
            status: true,
            message: 'Role deleted successfully'
        });
    } catch (error) {
        console.error('Error in deleteRole:', error);
        return res.status(500).json({
            status: false,
            message: 'Internal server error',
            error: error.message
        });
    }
};

// Get available permissions
const getAvailablePermissions = async (req, res) => {
    try {
        const permissions = Object.entries(PERMISSION_SCOPES).map(([key, value]) => ({
            value,
            label: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
        }));

        console.log(permissions);

        return res.status(200).json({
            status: true,
            message: 'Permissions retrieved successfully',
            data: permissions
        });
    } catch (error) {
        console.error('Error in getAvailablePermissions:', error);
        return res.status(500).json({
            status: false,
            message: 'Internal server error',
            error: error.message
        });
    }
};

module.exports = {
    getAllRoles,
    getRoleById,
    createRole,
    updateRole,
    deleteRole,
    getAvailablePermissions
}; 