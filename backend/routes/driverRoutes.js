const express = require('express');
const router = express.Router();
const Driver = require('../models/Driver');
const User = require('../models/User');
const { getConnectionStatus } = require('../config/db');

// In-memory store (starts empty until Owner adds drivers)
let inMemoryDrivers = [];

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
    };

    // If owner opted to create login account for the driver
    if (createLoginAccount && driverEmail && driverPassword) {
      try {
        const dbStatus = getConnectionStatus();
        if (dbStatus.connected) {
          const existingUser = await User.findOne({ email: driverEmail.trim().toLowerCase() });
          if (!existingUser) {
            const driverUser = new User({
              name: name.trim(),
              email: driverEmail.trim().toLowerCase(),
              password: driverPassword,
              role: 'Driver',
              phone: phone.trim(),
              tractorModel: assignedTractor || 'Mahindra 575 DI Sarpanch',
              licenseNumber: licenseNumber.trim().toUpperCase(),
            });
            await driverUser.save();
          }
        }
      } catch (authErr) {
        console.warn('Driver user account creation skipped/failed:', authErr.message);
      }
    }

    const dbStatus = getConnectionStatus();
    if (dbStatus.connected) {
      const driver = new Driver(newDriverData);
      await driver.save();
      return res.status(201).json({
        success: true,
        message: `Driver ${driver.name} successfully registered to fleet!`,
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
      message: `Driver ${fallbackDriver.name} successfully registered to fleet (Local)!`,
      driver: fallbackDriver,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to add driver' });
  }
});

// PUT /api/drivers/:id - Update driver details or status
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const updated = await Driver.findByIdAndUpdate(id, req.body, { new: true });
      if (updated) {
        return res.json({ success: true, message: 'Driver details updated', driver: updated });
      }
    }

    // In-memory update
    const idx = inMemoryDrivers.findIndex((d) => d._id === id || d.id === id);
    if (idx !== -1) {
      inMemoryDrivers[idx] = { ...inMemoryDrivers[idx], ...req.body };
      return res.json({ success: true, message: 'Driver details updated', driver: inMemoryDrivers[idx] });
    }

    return res.status(404).json({ success: false, message: 'Driver not found' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update driver' });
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
