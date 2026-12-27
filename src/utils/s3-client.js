const { S3Client } = require('@aws-sdk/client-s3');

const getS3Config = () => {
    const bucket = String(process.env.AWS_S3_BUCKET || '').trim();
    const region = String(process.env.AWS_REGION || 'us-east-1').trim();
    const accessKeyId = String(process.env.AWS_ACCESS_KEY_ID || '').trim();
    const secretAccessKey = String(process.env.AWS_SECRET_ACCESS_KEY || '').trim();

    return { bucket, region, accessKeyId, secretAccessKey };
};

const isS3Configured = () => {
    const { bucket, accessKeyId, secretAccessKey } = getS3Config();
    return Boolean(bucket && accessKeyId && secretAccessKey);
};

const createS3Client = () => {
    const { region, accessKeyId, secretAccessKey } = getS3Config();
    return new S3Client({
        region,
        credentials: accessKeyId && secretAccessKey ? { accessKeyId, secretAccessKey } : undefined,
        ChecksumAlgorithm: undefined
    });
};

const getPublicObjectUrl = (key) => {
    const { bucket, region } = getS3Config();
    return `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
};

module.exports = {
    getS3Config,
    isS3Configured,
    createS3Client,
    getPublicObjectUrl
};
