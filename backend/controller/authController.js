import crypto from "crypto";
import User from "../models/User.js";
import { generateToken } from "../utils/generateToken.js";
import { sendOtpSMS } from "../utils/sms.js";
import { sendPasswordResetOtpEmail, sendVerificationOtpEmail } from "../utils/email.js";

// 1. User / Agent Registration with Email OTP Verification
export const register = async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;

    // 1️ Basic validation
    if (!name || !email || !phone || !password) {
      return res.status(400).json({
        message: "Name, email, phone, and password are required",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const normalizedPhone = phone.trim();

    // Email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      return res.status(400).json({ message: "Please provide a valid email address" });
    }

    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters long" });
    }

    // 2️ Check phone & email for verified accounts
    const existingUserByEmail = await User.findOne({ email: normalizedEmail });
    if (existingUserByEmail && existingUserByEmail.isVerified) {
      return res.status(400).json({ message: "An account with this email is already registered. Please sign in." });
    }

    const existingUserByPhone = await User.findOne({ phone: normalizedPhone });
    if (existingUserByPhone && existingUserByPhone.isVerified) {
      return res.status(400).json({ message: "An account with this phone number is already registered. Please sign in." });
    }

    // 3️ ROLE MANAGEMENT (Security Critical)
    // We allow users to sign up as 'agent' or 'owner', but NEVER 'admin' directly.
    let userRole = "user"; // Default
    if (role && (role === "agent" || role === "owner")) {
      userRole = role;
    }
    // If someone tries to send "admin", we ignore it and set them as "user"
    if (role === "admin") {
      console.warn(`Security Alert: ${normalizedEmail} tried to register as Admin.`);
      userRole = "user"; 
    }

    // 4️ Generate cryptographically secure 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpExpiry = Date.now() + 10 * 60 * 1000; // 10 minutes

    let user = null;
    if (existingUserByEmail && existingUserByPhone) {
      if (existingUserByEmail._id.toString() !== existingUserByPhone._id.toString()) {
        return res.status(400).json({ message: "Email or phone is already associated with another pending registration." });
      }
      user = existingUserByEmail;
    } else if (existingUserByEmail) {
      if (existingUserByEmail.phone !== normalizedPhone) {
        return res.status(400).json({ message: "An unverified registration already exists for this email. Please verify or resend OTP." });
      }
      user = existingUserByEmail;
    } else if (existingUserByPhone) {
      return res.status(400).json({ message: "This phone number is already associated with a pending registration." });
    }

    if (user) {
      // Prior unverified registration: update details & refresh OTP
      user.name = name.trim();
      user.email = normalizedEmail;
      user.phone = normalizedPhone;
      user.password = password; // triggers bcrypt hash in pre-save hook
      user.role = userRole;
      user.isVerified = false;
      user.verificationOtp = otp;
      user.verificationOtpExpiry = otpExpiry;
      await user.save();
    } else {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        password,
        phone: normalizedPhone,
        role: userRole, 
        isVerified: false,
        verificationOtp: otp,
        verificationOtpExpiry: otpExpiry,
      });
    }

    // 5️ Send verification OTP via email
    try {
      await sendVerificationOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        role: user.role,
      });
    } catch (mailError) {
      console.error("Failed to send verification email:", mailError.message);
      return res.status(500).json({
        message: "Account created but failed to send verification OTP email. Please try again or check email settings.",
      });
    }

    res.status(201).json({
      success: true,
      requiresOtp: true,
      message: `A verification OTP has been sent to ${user.email}. Please verify to activate your ${user.role} account.`,
      email: user.email,
      role: user.role,
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({
      message: error.message || "Something went wrong during registration",
    });
  }
};

// 2. Verify Registration OTP
export const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: "Email and verification OTP are required" });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const cleanOtp = otp.toString().trim();

    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(404).json({ message: "No account found with this email" });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "Your account is deactivated. Please contact support." });
    }

    if (user.isVerified) {
      return res.status(200).json({
        success: true,
        message: "Account is already verified. You can now log in.",
        isVerified: true,
      });
    }

    if (
      !user.verificationOtp ||
      user.verificationOtp !== cleanOtp ||
      !user.verificationOtpExpiry ||
      user.verificationOtpExpiry < Date.now()
    ) {
      return res.status(400).json({
        message: "Invalid or expired verification code. Please check your code or request a new one.",
      });
    }

    user.isVerified = true;
    user.verificationOtp = undefined;
    user.verificationOtpExpiry = undefined;
    await user.save();

    const token = generateToken(user._id);

    res.status(200).json({
      success: true,
      message: "Email verified successfully! Welcome to EstateVault.",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    console.error("Verify OTP error:", error);
    res.status(500).json({ message: error.message || "Failed to verify OTP" });
  }
};

// 3. Resend Registration Verification OTP
export const resendVerificationOtp = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email address is required" });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      return res.status(404).json({ message: "No registration found with this email." });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: "Account is already verified. Please sign in." });
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    user.verificationOtp = otp;
    user.verificationOtpExpiry = Date.now() + 10 * 60 * 1000;
    await user.save();

    try {
      await sendVerificationOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        role: user.role,
      });
    } catch (mailError) {
      console.error("Failed to resend verification email:", mailError.message);
      return res.status(500).json({
        message: "Failed to send verification email. Please try again shortly.",
      });
    }

    res.status(200).json({
      success: true,
      message: `A fresh verification OTP has been sent to ${user.email}. (Valid for 10 minutes)`,
    });
  } catch (error) {
    console.error("Resend OTP error:", error);
    res.status(500).json({ message: error.message || "Failed to resend OTP" });
  }
};

// 4. User Login
export const Login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    // normalize to lowercase to match the schema's lowercase:true
    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select("+password");

    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "Your account is deactivated. Please contact support." });
    }

    // Require OTP email verification
    if (!user.isVerified) {
      // Send fresh OTP automatically so user can easily verify
      const otp = crypto.randomInt(100000, 1000000).toString();
      user.verificationOtp = otp;
      user.verificationOtpExpiry = Date.now() + 10 * 60 * 1000;
      await user.save();

      try {
        await sendVerificationOtpEmail({
          to: user.email,
          name: user.name,
          otp,
          role: user.role,
        });
      } catch (mailErr) {
        console.error("Failed to send verification OTP on login attempt:", mailErr.message);
      }

      return res.status(403).json({
        message: "Your email is not verified yet. We have sent a verification code to your email. Please verify to continue.",
        isVerified: false,
        email: user.email,
        role: user.role,
      });
    }

    res.json({
      token: generateToken(user._id),
      user: {
        id:    user._id,
        name:  user.name,
        email: user.email,
        role:  user.role,
        phone: user.phone,
        isVerified: user.isVerified,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// 3. Admin Only: Change User Role
// Only an existing Admin can access this via the route: router.put('/update-role', protect, authorize('admin'), updateUserRole)
export const updateUserRole = async (req, res) => {
    try {
        const { userId, newRole } = req.body;
        
        const validRoles = ["user", "agent", "owner", "admin"];
        if (!validRoles.includes(newRole)) {
            return res.status(400).json({ message: "Invalid role provided" });
        }

        const user = await User.findByIdAndUpdate(
            userId, 
            { role: newRole }, 
            { new: true }
        ).select("-password");

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        res.json({ message: `User role updated to ${newRole}`, user });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
}

// 4. Forgot Password (via Email OTP)
export const forgotPassword = async (req, res) => {
  try {
    const { email, phone } = req.body;

    if (!email && !phone) {
      return res.status(400).json({ message: "Email address is required" });
    }

    const query = email ? { email: email.toLowerCase().trim() } : { phone: phone.trim() };
    const user = await User.findOne(query);

    if (!user) {
      return res.status(404).json({ message: "No account found with this email" });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "Your account is deactivated. Please contact support." });
    }

    // Generate cryptographically secure 6-digit OTP
    const otp = crypto.randomInt(100000, 1000000).toString();

    user.resetOtp = otp;
    user.resetOtpExpiry = Date.now() + 10 * 60 * 1000; // 10 minutes
    await user.save();

    let emailSent = false;
    const targetEmail = user.email || (email ? email.toLowerCase().trim() : null);

    // Send reset OTP via Email
    if (targetEmail) {
      try {
        await sendPasswordResetOtpEmail({
          to: targetEmail,
          name: user.name,
          otp,
        });
        emailSent = true;
      } catch (mailError) {
        console.error("Failed to send reset email:", mailError.message);
        return res.status(500).json({
          message: "Failed to send reset OTP email. Please verify mail configuration or try again.",
        });
      }
    } else if (user.phone && process.env.TWILIO_ACCOUNT_SID) {
      // Fallback to SMS if no email is on record
      try {
        await sendOtpSMS(user.phone, otp);
      } catch (smsError) {
        console.error("Failed to send reset SMS:", smsError.message);
        return res.status(500).json({ message: "Failed to send reset OTP SMS. Please try again." });
      }
    }

    // Avoid disclosing user.email when lookup was performed via phone
    const destination = email ? targetEmail : "your registered contact";

    res.status(200).json({ 
      success: true,
      message: `Password reset OTP has been sent to ${destination}. (Valid for 10 minutes)`,
    });
  } catch (error) {
    console.error("Forgot password error:", error);
    res.status(500).json({ message: "Failed to send reset OTP" });
  }
};

// 5. Reset Password (via Email OTP)
export const resetPassword = async (req, res) => {
  try {
    const { email, phone, otp, newPassword } = req.body;

    if ((!email && !phone) || !otp || !newPassword) {
      return res.status(400).json({ message: "Email, OTP, and new password are required" });
    }

    if (typeof newPassword !== "string" || newPassword.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters long" });
    }

    const query = {
      resetOtp: otp.toString().trim(),
      resetOtpExpiry: { $gt: Date.now() },
    };
    if (email) query.email = email.toLowerCase().trim();
    else if (phone) query.phone = phone.trim();

    const user = await User.findOne(query);

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired OTP. Please try again." });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "Your account is deactivated. Please contact support." });
    }

    user.password = newPassword;
    user.resetOtp = undefined;
    user.resetOtpExpiry = undefined;

    await user.save();

    res.json({ success: true, message: "Password reset successful! You can now log in." });
  } catch (error) {
    console.error("Reset password error:", error);
    res.status(500).json({ message: error.message || "Failed to reset password" });
  }
};
