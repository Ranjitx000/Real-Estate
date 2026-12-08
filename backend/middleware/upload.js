import multer from "multer";
const storage = multer.memoryStorage();
const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const fileFilter = (req, file, cb) => {
  // Restrict to safe raster image types (blocks SVG which can contain scripts)
  if (ALLOWED_IMAGE_MIMES.has(file.mimetype)) cb(null, true);
  else cb(new Error("Only JPEG, PNG, WebP, and GIF image files are allowed"), false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // 5MB limit each
});

export default upload;