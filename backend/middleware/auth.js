import jwt from "jsonwebtoken";
import User from "../models/User.js";

// 1. Authentication: Verify Token & User
export const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  try {
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = await User.findById(decoded.id).select("-password");

    if (!req.user) {
      return res.status(401).json({ message: "User not found with this token" });
    }

    if (req.user.isBlocked) {
      return res.status(403).json({ message: "Your account has been deactivated." });
    }

    if (!req.user.isVerified) {
      return res.status(403).json({ message: "Account email is not verified." });
    }

    return next();
  } catch (error) {
    console.error("Token verification failed:", error.message);
    return res.status(401).json({ message: "Not authorized, token failed" });
  }
};

// 2. Authorization: Check Role
// Usage: authorize('admin', 'agent')
export const authorize = (...roles) => {
  return (req, res, next) => {
    // req.user comes from the 'protect' middleware above
    if (!req.user) {
        return res.status(401).json({ message: "User not authenticated" });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `User role '${req.user.role}' is not authorized to access this route`,
      });
    }
    
    next();
  };
};

// 3. Optional Authentication: Attaches user if token is valid, doesn't block if missing
export const optionalAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }

  try {
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("-password");
    if (user && !user.isBlocked && user.isVerified) {
      req.user = user;
    }
  } catch (error) {
    // Ignore invalid token for optional auth routes
  }
  next();
};
