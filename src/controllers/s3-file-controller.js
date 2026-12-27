const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { wrapAsync } = require('../utils/wrapAsync');
const { ErrorHandler } = require('../utils/error-handler');
const { createS3Client, getS3Config, isS3Configured } = require('../utils/s3-client');

const s3 = createS3Client();

class S3FileController {
    /**
     * Delete a single file from S3
     * @param {string} fileUrl - The full S3 URL of the file to delete
     * @returns {Promise<boolean>} - True if deletion was successful
     */
    static deleteFileFromS3 = wrapAsync(async (fileUrl) => {
        try {
            if (!fileUrl) {
                console.log('No file URL provided for deletion');
                return true;
            }

            // Extract the key from the S3 URL
            // URL format: https://bucket-name.s3.region.amazonaws.com/key
            const urlParts = fileUrl.split('.com/');
            if (urlParts.length !== 2) {
                console.error('Invalid S3 URL format:', fileUrl);
                return false;
            }

            const key = urlParts[1];
            
            if (!isS3Configured()) {
                console.warn('S3 is not configured; skipping file deletion');
                return true;
            }

            const { bucket } = getS3Config();
            const deleteCommand = new DeleteObjectCommand({
                Bucket: bucket,
                Key: key
            });

            await s3.send(deleteCommand);
            console.log(`Successfully deleted file: ${key}`);
            return true;
        } catch (error) {
            console.error('Error deleting file from S3:', error);
            return false;
        }
    });

    /**
     * Delete multiple files from S3
     * @param {string[]} fileUrls - Array of S3 URLs to delete
     * @returns {Promise<{success: string[], failed: string[]}>} - Results of deletion
     */
    static deleteMultipleFilesFromS3 = wrapAsync(async (fileUrls) => {
        if (!fileUrls || !Array.isArray(fileUrls) || fileUrls.length === 0) {
            return { success: [], failed: [] };
        }

        const results = await Promise.allSettled(
            fileUrls.map(url => S3FileController.deleteFileFromS3(url))
        );

        const success = [];
        const failed = [];

        results.forEach((result, index) => {
            if (result.status === 'fulfilled' && result.value) {
                success.push(fileUrls[index]);
            } else {
                failed.push(fileUrls[index]);
            }
        });

        console.log(`S3 deletion results: ${success.length} successful, ${failed.length} failed`);
        return { success, failed };
    });

    /**
     * Delete old media files when updating variants
     * @param {string[]} oldMediaUrls - Array of old media URLs to delete
     * @param {string[]} newMediaUrls - Array of new media URLs to keep
     * @returns {Promise<boolean>} - True if cleanup was successful
     */
    static cleanupOldMediaFiles = wrapAsync(async (oldMediaUrls, newMediaUrls) => {
        if (!oldMediaUrls || !Array.isArray(oldMediaUrls) || oldMediaUrls.length === 0) {
            return true;
        }

        // Find URLs that are in oldMediaUrls but not in newMediaUrls
        const urlsToDelete = oldMediaUrls.filter(url => !newMediaUrls.includes(url));
        
        if (urlsToDelete.length === 0) {
            return true;
        }

        const result = await S3FileController.deleteMultipleFilesFromS3(urlsToDelete);
        return result.failed.length === 0;
    });
}

module.exports = S3FileController;