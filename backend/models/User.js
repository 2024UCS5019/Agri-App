const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  googleId: {
    type: String,
    unique: true,
    sparse: true,
    index: true,
    trim: true
  },
  name: {
    type: String,
    required: [true, 'Please provide full name'],
    trim: true,
    maxlength: [60, 'Name cannot exceed 60 characters']
  },
  email: {
    type: String,
    required: [true, 'Please provide an email address'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/\S+@\S+\.\S+/, 'Please provide a valid email address']
  },
  picture: {
    type: String,
    default: ''
  },
  password: {
    type: String,
    required: function () {
      // Password is only required for local email/password accounts, NOT Google OAuth
      return !this.googleId;
    },
    minlength: [6, 'Password must be at least 6 characters']
  },
  role: {
    type: String,
    enum: ['Driver', 'Owner', 'Operator', 'Farmer', null],
    default: 'Driver'
  },
  isProvisionedDriver: {
    type: Boolean,
    default: false
  },
  provisionedByOwner: {
    type: String,
    default: ''
  },
  authProvider: {
    type: String,
    enum: ['local', 'google'],
    default: 'local'
  },
  phone: {
    type: String,
    default: '+91 98765 43210'
  },
  tractorModel: {
    type: String,
    default: 'Mahindra 575 DI Sarpanch'
  },
  licenseNumber: {
    type: String,
    default: 'TN-28-2022-0098234'
  }
}, {
  timestamps: true
});

// Hash password before saving to MongoDB (only if password exists and is modified)
userSchema.pre('save', async function (next) {
  if (!this.password || !this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return await bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.models.User || mongoose.model('User', userSchema);

module.exports = User;
