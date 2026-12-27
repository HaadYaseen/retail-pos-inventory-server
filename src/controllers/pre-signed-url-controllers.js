const { wrapAsync } = require('../utils/wrapAsync');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { PutObjectCommand } = require('@aws-sdk/client-s3');
const { ErrorHandler } = require('../utils/error-handler');
const { sendResponse } = require('../utils/utils');
const { createS3Client, getS3Config, isS3Configured, getPublicObjectUrl } = require('../utils/s3-client');

const getPreSignedUrlsForMultipleImageUpload = wrapAsync(async (req, res) => {
    const files = res.locals.jsonReq;
    const results = [];
    if (!Array.isArray(files)) {
        throw new ErrorHandler(400, 'Expected an array of files.');
    }
    if (!isS3Configured()) {
        throw new ErrorHandler(503, 'File uploads are not configured. Set AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY.');
    }

    const s3 = createS3Client();
    const { bucket } = getS3Config();

    try {
        const promises = files.map(async (file) => {
            const key = `uploads/${Date.now()}-${file.name}`;
            const fileUrl = getPublicObjectUrl(key);
            const params = {
                Bucket: bucket,
                Key: key,
                ContentType: file.type
            };
            const command = new PutObjectCommand(params);
            const preSignedUrl = await getSignedUrl(s3, command, {
                expiresIn: 60
            });

            return {
                preSignedUrl: preSignedUrl,
                fileUrl: fileUrl,
                fileName: file.name
            };
        });
        results.push(...(await Promise.all(promises)));
        sendResponse(res, { results });
    } catch (error) {
        console.error('Error generating pre-signed URLs:', error);
        throw new ErrorHandler(500, 'Failed to generate pre-signed URLs');
    }
});

module.exports = {
    getPreSignedUrlsForMultipleImageUpload
};
