const mongoose = require('mongoose');
const CONSTANT_ENUM = require('../helpers/constant-enums');
const bcrypt = require('bcrypt');
// const formatRole = require('../utils/formatRole');

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },
        username: {
            type: String
        },
        email: {
            type: String,
            lowercase: true,
            trim: true,
            set: function (value) {
                if (!value) {
                    // returning undefined removes the field entirely
                    return undefined;
                }
                return value.toLowerCase().trim();
            }
        },
        phoneNumber: {
            type: String,
            trim: true,
            set: function (value) {
                if (!value) {
                    return undefined;
                }
                return value.trim();
            }
        },
        password: {
            type: String,
            required: true
        },
        plainPassword: {
            type: String,
            required: false
        },
        // branch: {
        //     type: mongoose.Schema.Types.ObjectId,
        //     ref: 'Branch',
        //     required: false
        // },
        role: {
            type: String,
            enum: Object.values(CONSTANT_ENUM.USER_ROLE),
            default: CONSTANT_ENUM.USER_ROLE.USER,
            required: false // Now optional since we use systemRole
        },
        systemRole: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'SystemRoles',
            required: function () {
                // System role is required for all users except admin
                // return this.role !== CONSTANT_ENUM.USER_ROLE.ADMIN && this.role !== CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN;
            }
        },
        // warehouse: {
        //     type: mongoose.Schema.Types.ObjectId,
        //     ref: 'Warehouse',
        //     required: false
        // },
        profileImage: {
            type: String,
            default: ''
        },
        isVerified: {
            type: Boolean,
            default: true
        },
        lastVisit: {
            type: Date,
            default: null
        },
        isDeleted: {
            type: Boolean,
            default: false
        },
        addedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: function () {
                return this.role !== CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN;
            }
        },
        organization: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Organization',
            required: function () {
                return this.role !== CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN;
            }
        },
        isSeedUser: {
            type: Boolean,
            default: false
        },
        isActive: {
            type: Boolean,
            default: true
        },
        // Additional soft deletion fields
        deletedAt: {
            type: Date,
            default: null
        },
        deletedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        }
    },
    {
        timestamps: true,
        toJSON: { virtuals: true },
        toObject: { virtuals: true }
    }
);

// Virtuals
// userSchema.virtual('branchInventory', {
//     ref: 'BranchInventory',
//     localField: 'branch',
//     foreignField: 'branch'
// });

// userSchema.virtual('warehouseInventory', {
//     ref: 'WarehouseInventory',
//     localField: 'warehouse',
//     foreignField: 'warehouse'
// });

// Generate unique username
const generateUniqueUsername = async (name) => {
    const cleanName = name.toLowerCase().replace(/[^a-z0-9]/g, ''); // Remove special characters
    let username = `${cleanName}-${Math.floor(Math.random() * 9000) + 1000}`; // Generate 4-digit number

    // Check if username exists, if yes, generate a new one
    let exists = await mongoose.model('User').findOne({ username });
    let attempts = 0;

    while (exists && attempts < 10) {
        username = `${cleanName}-${Math.floor(Math.random() * 9000) + 1000}`;
        exists = await mongoose.model('User').findOne({ username });
        attempts++;
    }

    if (attempts >= 10) {
        // If still not unique after 10 attempts, add timestamp
        username = `${cleanName}-${Date.now().toString().slice(-4)}`;
    }

    return username;
};

// Validation helper for system roles
const validateSystemRoleAssignment = async (userData, isUpdate = false, session = null) => {
    // Skip validation for admin users as they don't need system roles
    if (
        userData.role === CONSTANT_ENUM.USER_ROLE.SUPER_ADMIN ||
        userData.role === CONSTANT_ENUM.USER_ROLE.ADMIN ||
        userData.role === CONSTANT_ENUM.USER_ROLE.CUSTOMER ||
        userData.role === CONSTANT_ENUM.USER_ROLE.SALESMAN
    ) {
        return;
    }

    // Validate that systemRole exists and belongs to the same organization
    if (userData.systemRole) {
        const SystemRoles = mongoose.model('SystemRoles');
        const query = SystemRoles.findById(userData.systemRole);

        // Use session if provided (for transaction support)
        if (session) {
            query.session(session);
        }

        const systemRole = await query;

        if (!systemRole) {
            throw new Error('Invalid system role provided');
        }

        if (systemRole.isDeleted) {
            throw new Error('Cannot assign a deleted system role');
        }

        // Check organization match if user has organization
        if (userData.organization && systemRole.organization.toString() !== userData.organization.toString()) {
            throw new Error('System role must belong to the same organization as the user');
        }
    } else {
        throw new Error('System role is required for non-admin users');
    }
};

// Pre-save hook
userSchema.pre('save', async function (next) {
    const user = this;
    try {
        // Generate unique username for new users
        if (user.isNew && !user.username) {
            user.username = await generateUniqueUsername(user.name);
        }

        // Get session from the document if available
        const session = user.$session();

        // Validate system role assignment
        await validateSystemRoleAssignment(user, false, session);

        // Password hashing and plain password storage
        if (user.isModified('password')) {
            // Store the plain password before hashing
            user.plainPassword = user.password;
            const salt = await bcrypt.genSalt(10);
            user.password = await bcrypt.hash(user.password, salt);
        }

        // Prevent role changes
        if (!user.isNew) {
            const original = await mongoose.model('User').findById(user._id);
            if (original && original.role !== user.role) {
                throw new Error('User role cannot be changed once set');
            }
        }
        next();
    } catch (err) {
        next(err);
    }
});

// Update hooks
const updateHooks = ['updateOne', 'findByIdAndUpdate', 'findOneAndUpdate'];

updateHooks.forEach((method) => {
    userSchema.pre(method, async function (next) {
        const update = this.getUpdate();
        const $set = update.$set || {};
        const query = this.getQuery();

        try {
            const user = await this.model.findOne(query);
            if (!user) return next();

            // Create merged data
            const mergedData = {
                ...user.toObject(),
                ...update,
                ...$set
            };

            // Get session from the query if available
            const session = this.getOptions().session;

            // Validate system role assignment
            await validateSystemRoleAssignment(mergedData, true, session);

            // Prevent role changes
            if ($set.role && $set.role !== user.role) {
                throw new Error('User role cannot be changed once set');
            }

            // Password hashing and plain password storage
            if ($set.password) {
                // Store the plain password before hashing
                $set.plainPassword = $set.password;
                const salt = await bcrypt.genSalt(10);
                $set.password = await bcrypt.hash($set.password, salt);
            }

            next();
        } catch (err) {
            next(err);
        }
    });
});

// Password comparison method
userSchema.methods.matchPassword = async function (enteredPassword) {
    if (!enteredPassword || !this.password) {
        throw new Error('Missing data for password comparison');
    }
    return await bcrypt.compare(enteredPassword, this.password);
};

// Indexes for better query performance and organization-scoped uniqueness
userSchema.index({ organization: 1 });
userSchema.index({ role: 1 });
userSchema.index({ isActive: 1 });
userSchema.index({ isDeleted: 1 });

// Compound indexes for organization-scoped uniqueness
userSchema.index(
    { organization: 1, username: 1 },
    {
        sparse: true
    }
);
userSchema.index(
    { organization: 1, email: 1 },
    {
        unique: true,
        sparse: true,
        partialFilterExpression: { email: { $exists: true, $nin: [null, ''] } }
    }
);
userSchema.index(
    { organization: 1, phoneNumber: 1 },
    {
        unique: true,
        sparse: true,
        partialFilterExpression: { phoneNumber: { $exists: true, $nin: [null, ''] } }
    }
);

const User = mongoose.model('User', userSchema);
module.exports = User;
