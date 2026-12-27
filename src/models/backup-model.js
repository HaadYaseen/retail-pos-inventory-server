const mongoose = require('mongoose');

const backupSchema = new mongoose.Schema({
    filename: {
        type: String,
        required: true,
        trim: true
    },
    status: {
        type: String,
        enum: ['pending', 'uploading', 'completed', 'failed'],
        default: 'pending'
    },
    fileSize: {
        type: Number,
        default: 0
    },
    s3Key: {
        type: String,
        trim: true
    },
    s3Url: {
        type: String,
        trim: true
    },
    downloadUrl: {
        type: String,
        trim: true
    },
    errorMessage: {
        type: String,
        trim: true
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    completedAt: {
        type: Date
    },
    collections: [{
        name: {
            type: String,
            required: true
        },
        recordCount: {
            type: Number,
            default: 0
        }
    }],
    addedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    organization: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        required: true
    },
    // Soft deletion fields
    isDeleted: {
        type: Boolean,
        default: false
    },
    deletedAt: {
        type: Date,
        default: null
    },
    deletedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    }
}, {
    timestamps: true
});

// Index for better query performance
backupSchema.index({ status: 1, createdAt: -1 });
backupSchema.index({ createdBy: 1, createdAt: -1 });

const Backup = mongoose.model('Backup', backupSchema);

module.exports = Backup;