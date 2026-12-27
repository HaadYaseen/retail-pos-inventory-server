const archiver = require('archiver');
const { MongoClient } = require('mongodb');
const { PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const Backup = require('../models/backup-model');
const { wrapAsync } = require('../utils/wrapAsync');
const { ErrorHandler } = require('../utils/error-handler');
const { sendResponse } = require('../utils/utils');
const { createS3Client, getS3Config, isS3Configured, getPublicObjectUrl } = require('../utils/s3-client');

function organizationIdFromUser(user) {
    if (!user?.organization) return null;
    return user.organization._id ?? user.organization;
}

const s3 = createS3Client();

class BackupController {
    // Create backup and return immediately (background processing)
    static createBackupWithUpload = wrapAsync(async (req, res) => {
        const orgId = organizationIdFromUser(req.user);
        if (!orgId) {
            throw new ErrorHandler(400, 'Your account must belong to an organization to create a cloud backup.');
        }

        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `database-backup-${timestamp}.zip`;

        // Create backup record in database (schema requires createdBy, addedBy, organization)
        const backupRecord = new Backup({
            filename: filename,
            status: 'pending',
            createdBy: req.user._id,
            addedBy: req.user._id,
            organization: orgId
        });

        await backupRecord.save();

        // Start background processing
        BackupController.processBackupInBackground(backupRecord._id, req.user._id);

        // Return immediately with backup record
        sendResponse(res, {
            success: true,
            message: 'Backup creation started',
            data: {
                backupId: backupRecord._id,
                filename: filename,
                status: 'pending'
            }
        });
    });

    // Background processing method
    static async processBackupInBackground(backupId, userId) {
        try {
            // Update status to uploading
            await Backup.findByIdAndUpdate(backupId, { status: 'uploading' });

            // Connect to MongoDB using the "ayoub" database
            const mongoUrl = process.env.MONGO_DB_URL + '/ayoub';
            const client = new MongoClient(mongoUrl);

            await client.connect();
            const db = client.db('ayoub');

            // Get all collections
            const collections = await db.listCollections().toArray();

            // Create zip archive in memory
            const archive = archiver('zip', {
                zlib: { level: 9 }
            });

            // Create a buffer to store the zip
            const chunks = [];
            archive.on('data', (chunk) => chunks.push(chunk));

            // Add each collection to the zip
            const collectionData = [];
            for (const collection of collections) {
                const collectionName = collection.name;
                const data = await db.collection(collectionName).find({}).toArray();

                // Add JSON data directly to zip
                const jsonData = JSON.stringify(data, null, 2);
                archive.append(jsonData, { name: `${collectionName}.json` });

                // Store collection info
                collectionData.push({
                    name: collectionName,
                    recordCount: data.length
                });
            }

            await client.close();

            // Finalize the archive
            await archive.finalize();

            // Combine chunks into buffer
            const zipBuffer = Buffer.concat(chunks);

            if (!isS3Configured()) {
                throw new Error('Cloud backup is not configured. Set AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.');
            }

            const { bucket } = getS3Config();
            const filename = `database-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.zip`;
            const s3Key = `backups/${backupId}/${filename}`;
            const uploadParams = {
                Bucket: bucket,
                Key: s3Key,
                Body: zipBuffer,
                ContentType: 'application/zip'
            };

            const uploadCommand = new PutObjectCommand(uploadParams);
            await s3.send(uploadCommand);

            const downloadUrl = getPublicObjectUrl(s3Key);

            // Update backup record
            await Backup.findByIdAndUpdate(backupId, {
                status: 'completed',
                fileSize: zipBuffer.length,
                s3Key: s3Key,
                s3Url: downloadUrl,
                downloadUrl: downloadUrl,
                completedAt: new Date(),
                collections: collectionData
            });
        } catch (error) {
            console.error('Background backup processing error:', error);

            // Update backup record with error
            await Backup.findByIdAndUpdate(backupId, {
                status: 'failed',
                errorMessage: error.message
            });
        }
    }

    // Get all backups
    static getAllBackups = wrapAsync(async (req, res) => {
        const orgId = organizationIdFromUser(req.user);
        const filter = orgId ? { organization: orgId } : {};
        const backups = await Backup.find(filter).populate('createdBy', 'name email').sort({ createdAt: -1 });

        sendResponse(res, {
            success: true,
            data: backups
        });
    });

    // Get backup by ID
    static getBackupById = wrapAsync(async (req, res) => {
        const orgId = organizationIdFromUser(req.user);
        const backup = await Backup.findOne({
            _id: req.params.id,
            ...(orgId ? { organization: orgId } : {})
        }).populate('createdBy', 'name email');

        if (!backup) {
            throw new ErrorHandler(404, 'Backup not found');
        }

        sendResponse(res, {
            success: true,
            data: backup
        });
    });

    // Delete backup
    static deleteBackup = wrapAsync(async (req, res) => {
        const orgId = organizationIdFromUser(req.user);
        const backup = await Backup.findOne({
            _id: req.params.id,
            ...(orgId ? { organization: orgId } : {})
        });

        if (!backup) {
            throw new ErrorHandler(404, 'Backup not found');
        }

        // Delete from S3 if exists
        if (backup.s3Key) {
            try {
                const { bucket } = getS3Config();
                const deleteCommand = new DeleteObjectCommand({
                    Bucket: bucket,
                    Key: backup.s3Key
                });
                await s3.send(deleteCommand);
            } catch (s3Error) {
                console.error('S3 delete error:', s3Error);
            }
        }

        // Delete from database
        await Backup.findByIdAndDelete(req.params.id);

        sendResponse(res, {
            success: true,
            message: 'Backup deleted successfully'
        });
    });

    // Original create backup method (for direct download)
    static createBackup = wrapAsync(async (req, res) => {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

        // Connect to MongoDB using the "ayoub" database
        const mongoUrl = process.env.MONGO_DB_URL + '/ayoub';
        const client = new MongoClient(mongoUrl);

        await client.connect();
        const db = client.db('ayoub');

        // Get all collections
        const collections = await db.listCollections().toArray();

        // Set headers for file download
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', `attachment; filename=database-backup-${timestamp}.zip`);

        // Create zip archive in memory
        const archive = archiver('zip', {
            zlib: { level: 9 } // Sets the compression level
        });

        // Pipe archive directly to response
        archive.pipe(res);

        // Add each collection to the zip
        for (const collection of collections) {
            const collectionName = collection.name;
            const data = await db.collection(collectionName).find({}).toArray();

            // Add JSON data directly to zip without creating files
            const jsonData = JSON.stringify(data, null, 2);
            archive.append(jsonData, { name: `${collectionName}.json` });
        }

        await client.close();

        // Finalize the archive
        await archive.finalize();
    });
}

module.exports = BackupController;
