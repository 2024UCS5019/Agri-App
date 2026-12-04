const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const validator = require('validator');
const User = require('../models/User');
const Driver = require('../models/Driver');
const authMiddleware = require('../middleware/auth');
const { getConnectionStatus } = require('../config/db');
const { inMemoryUsers } = require('../utils/memoryStore');

const JWT_SECRET = process.env.JWT_SECRET || 'agri_super_secret_jwt_key_2060_enterprise_secure_token_9918237';

const findProvisionedDriverByEmail = async (cleanEmail) => {
  if (!cleanEmail) return null;
  try {
    const dbStatus = getConnectionStatus();
    if (!dbStatus.connected) return null;
    return await Driver.findOne({ driverEmail: cleanEmail });
  } catch {
    return null;
  }
};

// Helper to sign JWT
const signToken = (payload) => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
};

// Helper to set cookie
const setAuthCookie = (res, token) => {
  res.cookie('agri_token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
  });
};

/* ── POST /api/auth/signup ── */
router.post('/signup', async (req, res) => {
  try {
    const { name, email, password, role, phone, tractorModel } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Please enter your full name.' });
    }

    if (!email || !validator.isEmail(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const dbStatus = getConnectionStatus();

    // Block self-registration as Owner for emails provisioned by a Fleet Owner as Driver
    const provisionedDriver = await findProvisionedDriverByEmail(cleanEmail);
    if (provisionedDriver) {
      return res.status(400).json({
        success: false,
        message: 'This email is provisioned as a Tractor Driver account by your Fleet Owner. Please sign in on the Sign In tab.'
      });
    }

    // 1. If MongoDB Atlas is connected:
    if (dbStatus.connected) {
      const existingUser = await User.findOne({ email: cleanEmail });
      if (existingUser) {
        return res.status(400).json({ success: false, message: 'An account with this email already exists.' });
      }

      const user = new User({
        name: cleanName,
        email: cleanEmail,
        password, // Handled by pre('save') bcrypt hook
        role: role || 'Driver',
        phone: phone || '+91 98765 43210',
        tractorModel: tractorModel || 'Mahindra 575 DI Sarpanch'
      });

      await user.save();

      // For security, do not log in automatically on registration. User must authenticate via sign-in.
      return res.status(201).json({
        success: true,
        message: 'Account created successfully! Please sign in with your credentials.',
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          phone: user.phone,
          tractorModel: user.tractorModel,
          licenseNumber: user.licenseNumber
        }
      });
    }

    // 2. In-memory fallback
    if (inMemoryUsers.has(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'An account with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    const fallbackUser = {
      id: `usr_${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: role || 'Driver',
      phone: phone || '+91 98765 43210',
      tractorModel: tractorModel || 'Mahindra 575 DI Sarpanch',
      licenseNumber: 'TN-28-2022-0098234',
      createdAt: new Date()
    };

    inMemoryUsers.set(cleanEmail, fallbackUser);

    // For security, do not set auth cookie on registration. Require user sign-in.
    return res.status(201).json({
      success: true,
      message: 'Account created successfully! Please sign in with your credentials.',
      user: {
        id: fallbackUser.id,
        name: fallbackUser.name,
        email: fallbackUser.email,
        role: fallbackUser.role,
        phone: fallbackUser.phone,
        tractorModel: fallbackUser.tractorModel,
        licenseNumber: fallbackUser.licenseNumber
      }
    });
  } catch (err) {
    console.error('Signup error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error during registration.' });
  }
});

/* ── POST /api/auth/login ── */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const dbStatus = getConnectionStatus();

    // Constant-time dummy hash comparison against timing attacks
    const dummyHash = '$2a$12$e8q4w2p9XyT3u6r1s8k2veQx4m7l0y3z6b8d9g1h2j3k4l5m6n7o8';

    // 1. If MongoDB Atlas is connected
    if (dbStatus.connected) {
      const user = await User.findOne({ email: cleanEmail });
      if (!user) {
        await bcrypt.compare(password, dummyHash);
        return res.status(401).json({ success: false, message: 'Invalid email or password.' });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({ success: false, message: 'Invalid email or password.' });
      }

      const provisionedDriver = await findProvisionedDriverByEmail(cleanEmail);
      if ((user.isProvisionedDriver || provisionedDriver) && user.role !== 'Driver') {
        user.role = 'Driver';
        user.isProvisionedDriver = true;
        await user.save();
      }

      const effectiveRole = (user.isProvisionedDriver || provisionedDriver) ? 'Driver' : user.role;
      const token = signToken({ id: user._id, email: user.email, name: user.name, role: effectiveRole });
      setAuthCookie(res, token);

      return res.json({
        success: true,
        message: 'Authentication successful!',
        token,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: effectiveRole,
          isProvisionedDriver: Boolean(user.isProvisionedDriver || provisionedDriver),
          phone: user.phone,
          tractorModel: user.tractorModel,
          licenseNumber: user.licenseNumber
        }
      });
    }

    // 2. In-memory fallback
    const user = inMemoryUsers.get(cleanEmail);
    if (!user) {
      await bcrypt.compare(password, dummyHash);
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const effectiveRole = user.isProvisionedDriver ? 'Driver' : user.role;
    const token = signToken({ id: user.id, email: user.email, name: user.name, role: effectiveRole });
    setAuthCookie(res, token);

    return res.json({
      success: true,
      message: 'Authentication successful!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        isProvisionedDriver: Boolean(user.isProvisionedDriver),
        phone: user.phone,
        tractorModel: user.tractorModel,
        licenseNumber: user.licenseNumber
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error during login.' });
  }
});

// Google ID Token verification
const verifyGoogleToken = async (idToken) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID is not configured in server environment.');
  }

  // 1. Try google-auth-library
  try {
    const { OAuth2Client } = require('google-auth-library');
    const client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({
      idToken,
      audience: clientId
    });
    const payload = ticket.getPayload();
    return {
      googleId: payload.sub,
      email: payload.email,
      name: payload.name,
      picture: payload.picture || '',
      emailVerified: Boolean(payload.email_verified)
    };
  } catch (libErr) {
    // 2. Fallback to Google's official tokeninfo endpoint
    try {
      const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
      if (!resp.ok) {
        throw new Error('Invalid or expired Google token.');
      }
      const data = await resp.json();
      if (data.aud !== clientId) {
        throw new Error('Google token audience mismatch.');
      }
      return {
        googleId: data.sub,
        email: data.email,
        name: data.name,
        picture: data.picture || '',
        emailVerified: data.email_verified === 'true' || data.email_verified === true
      };
    } catch (fetchErr) {
      throw new Error(fetchErr.message || 'Google token validation failed.');
    }
  }
};

/* ── POST /api/auth/google (Real Google OAuth 2.0 / GIS) ── */
router.post('/google', async (req, res) => {
  try {
    const { credential, idToken } = req.body;
    const token = credential || idToken;

    if (!token || typeof token !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Google ID token credential is required.'
      });
    }

    const googleProfile = await verifyGoogleToken(token);

    if (!googleProfile.email || !googleProfile.emailVerified) {
      return res.status(401).json({
        success: false,
        message: 'Google email address is unverified.'
      });
    }

    const cleanEmail = googleProfile.email.toLowerCase().trim();
    const cleanName = googleProfile.name ? googleProfile.name.trim() : cleanEmail.split('@')[0];
    const dbStatus = getConnectionStatus();
    const provisionedDriver = await findProvisionedDriverByEmail(cleanEmail);

    let user;
    let isNewUser = false;

    if (dbStatus.connected) {
      // Find existing user by googleId or email
      user = await User.findOne({
        $or: [
          { googleId: googleProfile.googleId },
          { email: cleanEmail }
        ]
      });

      if (!user) {
        if (provisionedDriver) {
          // Email was pre-provisioned by Fleet Owner: lock strictly as Driver
          isNewUser = false;
          user = new User({
            googleId: googleProfile.googleId,
            name: provisionedDriver.name || cleanName,
            email: cleanEmail,
            picture: googleProfile.picture,
            role: 'Driver',
            isProvisionedDriver: true,
            provisionedByOwner: provisionedDriver.ownerEmail || '',
            authProvider: 'google',
            phone: provisionedDriver.phone || '+91 94433 88123',
            tractorModel: provisionedDriver.assignedTractor || 'Mahindra 575 DI Sarpanch',
            licenseNumber: provisionedDriver.licenseNumber || 'TN-28-2022-0098234'
          });
          await user.save();
        } else {
          isNewUser = true;
          user = new User({
            googleId: googleProfile.googleId,
            name: cleanName,
            email: cleanEmail,
            picture: googleProfile.picture,
            role: null, // First-time Google user must choose role (Owner / Driver)
            authProvider: 'google',
            phone: '+91 94433 88123',
            tractorModel: 'Mahindra 575 DI Sarpanch',
            licenseNumber: 'TN-28-2022-0098234'
          });
          await user.save();
        }
      } else {
        // Link googleId and picture if signing into existing email
        let updated = false;
        if (!user.googleId) {
          user.googleId = googleProfile.googleId;
          updated = true;
        }
        if (googleProfile.picture && !user.picture) {
          user.picture = googleProfile.picture;
          updated = true;
        }
        if ((user.isProvisionedDriver || provisionedDriver) && (user.role !== 'Driver' || !user.isProvisionedDriver)) {
          user.role = 'Driver';
          user.isProvisionedDriver = true;
          updated = true;
        }
        if (updated) await user.save();

        if (!user.role) {
          isNewUser = true;
        }
      }
    } else {
      // In-memory fallback
      user = inMemoryUsers.get(cleanEmail);
      if (!user) {
        isNewUser = true;
        user = {
          id: `usr_${Date.now()}`,
          googleId: googleProfile.googleId,
          name: cleanName,
          email: cleanEmail,
          picture: googleProfile.picture,
          role: null,
          authProvider: 'google',
          phone: '+91 94433 88123',
          tractorModel: 'Mahindra 575 DI Sarpanch',
          licenseNumber: 'TN-28-2022-0098234'
        };
        inMemoryUsers.set(cleanEmail, user);
      } else {
        if (user.isProvisionedDriver) {
          user.role = 'Driver';
          isNewUser = false;
        } else if (!user.role) {
          isNewUser = true;
        }
      }
    }

    const sessionPayload = {
      id: user._id || user.id,
      email: user.email,
      name: user.name,
      role: (user.isProvisionedDriver || provisionedDriver) ? 'Driver' : (user.role || 'Driver')
    };

    const sessionToken = signToken(sessionPayload);
    setAuthCookie(res, sessionToken);

    return res.json({
      success: true,
      isNewUser,
      token: sessionToken,
      message: isNewUser ? 'Welcome to Agri-App! Please choose your role.' : `Welcome back, ${user.name}!`,
      user: {
        id: user._id || user.id,
        name: user.name,
        email: user.email,
        picture: user.picture,
        role: user.role,
        googleId: user.googleId,
        phone: user.phone,
        tractorModel: user.tractorModel,
        licenseNumber: user.licenseNumber
      }
    });
  } catch (err) {
    console.error('Google OAuth verification failed:', err);
    return res.status(401).json({
      success: false,
      message: err.message || 'Google authentication failed. Please try again.'
    });
  }
});

/* ── POST /api/auth/set-role ── */
router.post('/set-role', authMiddleware, async (req, res) => {
  try {
    const { role } = req.body;
    if (!role || !['Owner', 'Driver'].includes(role)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid role. Please select either Owner or Driver.'
      });
    }

    const dbStatus = getConnectionStatus();
    const cleanEmail = (req.user.email || '').trim().toLowerCase();
    const provisionedDriver = await findProvisionedDriverByEmail(cleanEmail);
    let updatedUser;

    if (dbStatus.connected) {
      const user = await User.findById(req.user.id);
      if (!user) {
        return res.status(404).json({ success: false, message: 'User not found.' });
      }
      if ((user.isProvisionedDriver || provisionedDriver) && role !== 'Driver') {
        return res.status(403).json({
          success: false,
          message: 'This account was provisioned by a Fleet Owner as a Tractor Driver account and cannot switch to Owner.'
        });
      }
      user.role = (user.isProvisionedDriver || provisionedDriver) ? 'Driver' : role;
      await user.save();

      updatedUser = {
        id: user._id,
        name: user.name,
        email: user.email,
        picture: user.picture,
        role: user.role,
        isProvisionedDriver: Boolean(user.isProvisionedDriver || provisionedDriver),
        phone: user.phone,
        tractorModel: user.tractorModel,
        licenseNumber: user.licenseNumber
      };
    } else {
      const user = inMemoryUsers.get(cleanEmail);
      if (user) {
        if (user.isProvisionedDriver && role !== 'Driver') {
          return res.status(403).json({
            success: false,
            message: 'This account was provisioned by a Fleet Owner as a Tractor Driver account and cannot switch to Owner.'
          });
        }
        user.role = user.isProvisionedDriver ? 'Driver' : role;
        inMemoryUsers.set(cleanEmail, user);
      }
      updatedUser = {
        id: req.user.id,
        name: req.user.name,
        email: req.user.email,
        role: user?.isProvisionedDriver ? 'Driver' : role,
        isProvisionedDriver: Boolean(user?.isProvisionedDriver),
        phone: req.user.phone || '+91 94433 88123',
        tractorModel: req.user.tractorModel || 'Mahindra 575 DI Sarpanch',
        licenseNumber: req.user.licenseNumber || 'TN-28-2022-0098234'
      };
    }

    // Refresh token with chosen role
    const newToken = signToken({
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: updatedUser.role
    });
    setAuthCookie(res, newToken);

    return res.json({
      success: true,
      message: `Your account role has been set to ${role}.`,
      token: newToken,
      user: updatedUser
    });
  } catch (err) {
    console.error('Role update error:', err);
    return res.status(500).json({ success: false, message: 'Failed to set account role.' });
  }
});

/* ── GET /api/auth/me ── */
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const dbStatus = getConnectionStatus();
    if (dbStatus.connected) {
      const user = await User.findById(req.user.id).select('-password');
      if (user) {
        const provisionedDriver = await findProvisionedDriverByEmail((user.email || '').trim().toLowerCase());
        if ((user.isProvisionedDriver || provisionedDriver) && user.role !== 'Driver') {
          user.role = 'Driver';
          user.isProvisionedDriver = true;
          await user.save();
        }
        return res.json({ success: true, user });
      }
    }

    // Fallback lookup
    const inMem = inMemoryUsers.get((req.user.email || '').trim().toLowerCase());
    if (inMem) {
      const { passwordHash, ...safeUser } = inMem;
      if (safeUser.isProvisionedDriver) safeUser.role = 'Driver';
      return res.json({ success: true, user: safeUser });
    }

    return res.json({ success: true, user: req.user });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Error retrieving profile.' });
  }
});

/* ── PUT /api/auth/profile ── */
router.put('/profile', authMiddleware, async (req, res) => {
  try {
    const { name, phone, tractorModel, licenseNumber } = req.body;
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const user = await User.findById(req.user.id);
      if (user) {
        if (name) user.name = name.trim();
        if (phone) user.phone = phone.trim();
        if (tractorModel) user.tractorModel = tractorModel.trim();
        if (licenseNumber) user.licenseNumber = licenseNumber.trim();
        await user.save();

        return res.json({
          success: true,
          message: 'Profile updated in MongoDB Atlas!',
          user: {
            id: user._id,
            name: user.name,
            email: user.email,
            role: user.role,
            phone: user.phone,
            tractorModel: user.tractorModel,
            licenseNumber: user.licenseNumber
          }
        });
      }
    }

    const inMem = inMemoryUsers.get(req.user.email);
    if (inMem) {
      if (name) inMem.name = name.trim();
      if (phone) inMem.phone = phone.trim();
      if (tractorModel) inMem.tractorModel = tractorModel.trim();
      if (licenseNumber) inMem.licenseNumber = licenseNumber.trim();
      inMemoryUsers.set(req.user.email, inMem);

      return res.json({
        success: true,
        message: 'Profile updated successfully!',
        user: inMem
      });
    }

    return res.json({ success: true, message: 'Profile updated.', user: { ...req.user, name, phone, tractorModel, licenseNumber } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update profile.' });
  }
});

/* ── POST /api/auth/logout ── */
router.post('/logout', (req, res) => {
  res.clearCookie('agri_token', {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax'
  });
  return res.json({ success: true, message: 'Logged out successfully.' });
});

module.exports = router;
