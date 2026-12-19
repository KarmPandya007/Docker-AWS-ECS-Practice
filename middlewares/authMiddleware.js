import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) => {
    if (
        !req.headers.authorization ||
        !req.headers.authorization.startsWith("Bearer ")
    ) {
        return res.status(401).json({
            message: "No token, access denied",
        });
    }

    let decoded;
    try {
        const token = req.headers.authorization.split(" ")[1];
        decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
        return res.status(401).json({
            message: "Token is not valid",
        });
    }

    const user = await User.findById(decoded.id).select("_id role");
    if (!user) {
        return res.status(401).json({ message: "Account is no longer available" });
    }
    req.user = { id: user._id.toString(), role: user.role };
    next();
};

export const requireAdmin = (req, res, next) => {
    if (req.user?.role !== "admin") {
        return res.status(403).json({ message: "Administrator access required" });
    }
    next();
};

export const requireSelfOrAdmin = (req, res, next) => {
    if (req.user?.role !== "admin" && req.user?.id !== req.params.id) {
        return res.status(403).json({ message: "You can only access your own account" });
    }
    next();
};
