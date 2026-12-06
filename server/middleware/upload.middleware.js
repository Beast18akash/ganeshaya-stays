import multer from 'multer';

export const fileFilter = (_req, file, callback) => {
    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!allowedTypes.includes(file.mimetype)) {
        const error = new Error("Only JPEG, PNG, and WebP images are allowed.");
        error.status = 400;
        return callback(error);
    }
    callback(null, true);
};

const upload = multer({
    storage: multer.diskStorage({}),
    limits: { fileSize: 5 * 1024 * 1024, files: 4 },
    fileFilter,
});

export const uploadRoomImages = (req, res, next) => {
    upload.array('images', 4)(req, res, (error) => {
        if (!error) {
            return next();
        }
        if (error instanceof multer.MulterError) {
            const message = error.code === "LIMIT_FILE_SIZE"
                ? "Each image must be 5 MB or smaller."
                : error.code === "LIMIT_UNEXPECTED_FILE"
                    ? "No more than 4 images may be uploaded."
                    : "Invalid image upload.";
            return res.status(400).json({ success: false, message });
        }
        if (error.status === 400) {
            return res.status(400).json({ success: false, message: error.message });
        }
        next(error);
    });
};

export default upload;