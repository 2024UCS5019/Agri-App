const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const validator = require('validator');
const Driver = require('../models/Driver');
const User = require('../models/User');
const { getConnectionStatus } = require('../config/db');
const { inMemoryUsers } = require('../utils/memoryStore');

// In-memory store (starts empty until Owner adds drivers)
let inMemoryDrivers = [];

/**
 * Provision or enforce a Driver-only login account for a Fleet Owner's driver.
 * Guarantees role is strictly 'Driver' (never 'Owner') across all devices.
 */
async function provisionDriverLoginAccount({
  name,
  phone,
  licenseNumber,
  assignedTractor,
  ownerEmail,
  driverEmail,
  driverPassword,
  requirePassword = true,
}) {
  const cleanEmail = (driverEmail || '').trim().toLowerCase();
  if (!cleanEmail || !validator.isEmail(cleanEmail)) {
    const err = new Error('Please provide a valid driver login email address.');
    err.statusCode = 400;
    throw err;
  }

  if (ownerEmail && cleanEmail === ownerEmail.trim().toLowerCase()) {
    const err = new Error('Cannot use your own Owner email as a Driver login. Please enter the driver’s separate email.');
    err.statusCode = 400;
    throw err;
  }

  const dbStatus = getConnectionStatus();
  let existingUser = null;
  if (dbStatus.connected) {
    existingUser = await User.findOne({ email: cleanEmail });
  }
  const existingMemUser = inMemoryUsers.get(cleanEmail);

  const needsPassword = requirePassword || (!existingUser && !existingMemUser);
  if (needsPassword && (!driverPassword || driverPassword.length < 6)) {
    const err = new Error('Driver login password must be at least 6 characters.');
    err.statusCode = 400;
    throw err;
  }
  if (driverPassword && driverPassword.length < 6) {
    const err = new Error('Driver login password must be at least 6 characters.');
    err.statusCode = 400;
    throw err;
  }

  const cleanName = (name || '').trim() || cleanEmail.split('@')[0];
  const cleanPhone = (phone || '').trim() || '+91 98765 43210';
  const cleanLicense = (licenseNumber || '').trim().toUpperCase() || 'TN-28-2022-0098234';
  const cleanTractor = assignedTractor || 'Mahindra 575 DI Sarpanch';
  const cleanOwnerEmail = (ownerEmail || '').trim().toLowerCase();

  if (dbStatus.connected) {
    if (existingUser) {
      existingUser.name = cleanName;
      existingUser.role = 'Driver';
      existingUser.isProvisionedDriver = true;
      existingUser.provisionedByOwner = cleanOwnerEmail || existingUser.provisionedByOwner || '';
      existingUser.phone = cleanPhone;
      existingUser.tractorModel = cleanTractor;
      existingUser.licenseNumber = cleanLicense;
      if (driverPassword) {
        existingUser.password = driverPassword;
      }
      await existingUser.save();
    } else {
      const driverUser = new User({
        name: cleanName,
        email: cleanEmail,
        password: driverPassword,
        role: 'Driver',
        isProvisionedDriver: true,
        provisionedByOwner: cleanOwnerEmail,
        authProvider: 'local',
        phone: cleanPhone,
        tractorModel: cleanTractor,
        licenseNumber: cleanLicense,
      });
      await driverUser.save();
    }
  }

  let passwordHash = existingMemUser?.passwordHash;
  if (driverPassword) {
    const salt = await bcrypt.genSalt(12);
    passwordHash = await bcrypt.hash(driverPassword, salt);
  }
  inMemoryUsers.set(cleanEmail, {
    id: existingMemUser?.id || `usr_${Date.now()}`,
    name: cleanName,
    email: cleanEmail,
    passwordHash,
    role: 'Driver',
    isProvisionedDriver: true,
    provisionedByOwner: cleanOwnerEmail,
    phone: cleanPhone,
    tractorModel: cleanTractor,
    licenseNumber: cleanLicense,
    createdAt: existingMemUser?.createdAt || new Date(),
  });

  return cleanEmail;
}

// GET /api/drivers - Get all fleet drivers
router.get('/', async (req, res) => {
  try {
    const dbStatus = getConnectionStatus();
    if (dbStatus.connected) {
      const drivers = await Driver.find().sort({ createdAt: -1 });
      return res.json({ success: true, count: drivers.length, drivers });
    }
    return res.json({ success: true, count: inMemoryDrivers.length, drivers: inMemoryDrivers });
  } catch (err) {
    return res.json({ success: true, count: inMemoryDrivers.length, drivers: inMemoryDrivers });
  }
});

// POST /api/drivers - Owner adds a new driver
router.post('/', async (req, res) => {
  try {
    const {
      name,
      phone,
      licenseNumber,
      assignedTractor,
      experienceYears,
      hourlyWage,
      dailyWage,
      status,
      address,
      specialty,
      ownerEmail,
      createLoginAccount,
      driverEmail,
      driverPassword,
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, message: 'Driver name is required.' });
    }
    if (!phone || !phone.trim()) {
      return res.status(400).json({ success: false, message: 'Driver contact phone is required.' });
    }
    if (!licenseNumber || !licenseNumber.trim()) {
      return res.status(400).json({ success: false, message: 'Driving license number is required.' });
    }

    let provisionedEmail = '';
    let hasLoginAccount = false;

    // If owner opted to create login account for the driver, enforce Driver-only role
    if (createLoginAccount) {
      provisionedEmail = await provisionDriverLoginAccount({
        name,
        phone,
        licenseNumber,
        assignedTractor,
        ownerEmail,
        driverEmail,
        driverPassword,
        requirePassword: true,
      });
      hasLoginAccount = true;
    } else if (driverEmail && driverEmail.trim()) {
      provisionedEmail = driverEmail.trim().toLowerCase();
    }

    const newDriverData = {
      name: name.trim(),
      phone: phone.trim(),
      licenseNumber: licenseNumber.trim().toUpperCase(),
      assignedTractor: assignedTractor || 'Mahindra 575 DI (45 HP)',
      experienceYears: Number(experienceYears) || 3,
      hourlyWage: Number(hourlyWage) || 150,
      dailyWage: Number(dailyWage) || 1000,
      status: status || 'Available',
      address: address ? address.trim() : '',
      specialty: Array.isArray(specialty) && specialty.length > 0 ? specialty : ['Rotavator', 'Cultivator'],
      totalTrips: 0,
      totalHours: 0,
      joinedDate: new Date().toISOString().split('T')[0],
      ownerEmail: ownerEmail || 'owner@agri.in',
      driverEmail: provisionedEmail,
      hasLoginAccount,
    };

    const dbStatus = getConnectionStatus();
    if (dbStatus.connected) {
      const driver = new Driver(newDriverData);
      await driver.save();
      return res.status(201).json({
        success: true,
        message: hasLoginAccount
          ? `Driver ${driver.name} added & Driver Login Account (${provisionedEmail}) provisioned!`
          : `Driver ${driver.name} successfully registered to fleet!`,
        driver,
      });
    }

    // In-memory fallback
    const fallbackId = `drv_${Date.now()}`;
    const fallbackDriver = {
      ...newDriverData,
      _id: fallbackId,
      id: fallbackId,
      createdAt: new Date().toISOString(),
    };
    inMemoryDrivers.unshift(fallbackDriver);

    return res.status(201).json({
      success: true,
      message: hasLoginAccount
        ? `Driver ${fallbackDriver.name} added & Driver Login Account (${provisionedEmail}) provisioned (Local)!`
        : `Driver ${fallbackDriver.name} successfully registered to fleet (Local)!`,
      driver: fallbackDriver,
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message || 'Failed to add driver' });
  }
});

// PUT /api/drivers/:id - Update driver details or status (and optionally provision/update Driver login)
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      createLoginAccount,
      driverEmail,
      driverPassword,
      ownerEmail,
      ...driverUpdates
    } = req.body;

    const dbStatus = getConnectionStatus();
    let existingDriver = null;
    if (dbStatus.connected) {
      existingDriver = await Driver.findById(id).catch(() => null);
    } else {
      existingDriver = inMemoryDrivers.find((d) => d._id === id || d.id === id) || null;
    }

    if (createLoginAccount && (driverEmail || existingDriver?.driverEmail)) {
      const targetEmail = (driverEmail || existingDriver?.driverEmail || '').trim().toLowerCase();
      const provisionedEmail = await provisionDriverLoginAccount({
        name: driverUpdates.name || existingDriver?.name,
        phone: driverUpdates.phone || existingDriver?.phone,
        licenseNumber: driverUpdates.licenseNumber || existingDriver?.licenseNumber,
        assignedTractor: driverUpdates.assignedTractor || existingDriver?.assignedTractor,
        ownerEmail: ownerEmail || existingDriver?.ownerEmail,
        driverEmail: targetEmail,
        driverPassword,
        requirePassword: false,
      });
      driverUpdates.driverEmail = provisionedEmail;
      driverUpdates.hasLoginAccount = true;
    }

    if (dbStatus.connected) {
      const updated = await Driver.findByIdAndUpdate(id, driverUpdates, { new: true });
      if (updated) {
        return res.json({ success: true, message: 'Driver details updated', driver: updated });
      }
    }

    // In-memory update
    const idx = inMemoryDrivers.findIndex((d) => d._id === id || d.id === id);
    if (idx !== -1) {
      inMemoryDrivers[idx] = { ...inMemoryDrivers[idx], ...driverUpdates };
      return res.json({ success: true, message: 'Driver details updated', driver: inMemoryDrivers[idx] });
    }

    return res.status(404).json({ success: false, message: 'Driver not found' });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ success: false, message: err.message || 'Failed to update driver' });
  }
});

// DELETE /api/drivers/:id - Remove driver from fleet
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      await Driver.findByIdAndDelete(id);
      return res.json({ success: true, message: 'Driver removed from fleet' });
    }

    inMemoryDrivers = inMemoryDrivers.filter((d) => d._id !== id && d.id !== id);
    return res.json({ success: true, message: 'Driver removed from fleet' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete driver' });
  }
});

module.exports = router;
