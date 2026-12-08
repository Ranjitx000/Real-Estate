import express from "express";
import rateLimit from "express-rate-limit";
import {
  register,
  verifyOtp,
  resendVerificationOtp,
  Login,
  forgotPassword,
  resetPassword,
} from "../controller/authController.js";

const authRoutesrouter = express.Router();

// Rate limiting for OTP verification attempts to prevent brute force
const verifyOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 verify attempts per window
  message: { message: "Too many verification attempts from this IP. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting for OTP resend
const resendOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 resend requests per window
  message: { message: "Too many OTP resend requests. Please wait a few minutes before trying again." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting for forgot password & reset password to prevent abuse & brute forcing
const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 OTP requests per window
  message: { message: "Too many password reset requests from this IP. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 attempts per window
  message: { message: "Too many reset attempts from this IP. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting for login & registration to prevent brute-force and spam
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { message: "Too many login attempts from this IP. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { message: "Too many registration attempts from this IP. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

authRoutesrouter.post("/register", registerLimiter, register);
authRoutesrouter.post("/verify-otp", verifyOtpLimiter, verifyOtp);
authRoutesrouter.post("/resend-verification-otp", resendOtpLimiter, resendVerificationOtp);
authRoutesrouter.post("/login", loginLimiter, Login);
authRoutesrouter.post("/forgot-password", forgotPasswordLimiter, forgotPassword);
authRoutesrouter.post("/reset-password", resetPasswordLimiter, resetPassword);

export default authRoutesrouter;
