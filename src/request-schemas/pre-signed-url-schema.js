const { Joi, Segments } = require('celebrate');

const preSignedUrlForImageUpload = {
    [Segments.BODY]: Joi.array()
        .items(
            Joi.object().keys({
                name: Joi.string()
                    .pattern(/\.(jpg|jpeg|png|pdf)$/i)
                    .required()
                    .messages({
                        'string.pattern.base': 'Filename must have a valid extension (jpg, jpeg, png, pdf)',
                        'any.required': 'Filename is required'
                    }),
                size: Joi.number()
                    .max(7 * 1024 * 1024) // 7MB limit
                    .required()
                    .messages({
                        'number.max': 'File size must not exceed 7MB',
                        'any.required': 'File size is required'
                    }),
                type: Joi.string().valid('image/jpeg', 'image/png', 'image/jpg', 'application/pdf').required().messages({
                    'any.only': 'Only JPG, JPEG, PNG and PDF file types are allowed',
                    'any.required': 'File type is required'
                })
            })
        )
        .required()
        .messages({
            'any.required': 'An array of file details is required.'
        })
};

module.exports = {
    preSignedUrlForImageUpload
};
