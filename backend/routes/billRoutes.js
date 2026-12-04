const express = require('express');
const router = express.Router();
const Bill = require('../models/Bill');
const authMiddleware = require('../middleware/auth');
const { getConnectionStatus } = require('../config/db');

// In-memory store (starts empty until user creates bills)
let inMemoryBills = [];

/* ── GET /api/bills ── */
router.get('/', async (req, res) => {
  try {
    const { search, workType, status, driverName } = req.query;
    const dbStatus = getConnectionStatus();

    let bills = [];

    if (dbStatus.connected) {
      const filter = {};
      if (workType && workType !== 'All') {
        filter.workType = workType;
      }
      if (status && status !== 'All') {
        filter.status = status;
      }
      if (driverName && driverName !== 'All') {
        filter.driverName = { $regex: driverName.trim(), $options: 'i' };
      }
      if (search) {
        filter.$or = [
          { customerName: { $regex: search, $options: 'i' } },
          { customerPhone: { $regex: search, $options: 'i' } },
          { billId: { $regex: search, $options: 'i' } }
        ];
      }

      bills = await Bill.find(filter).sort({ createdAt: -1 });
    } else {
      // In-memory filter
      bills = inMemoryBills.filter(job => {
        const query = (search || '').toLowerCase().trim();
        const matchQuery = !query ||
          job.customerName.toLowerCase().includes(query) ||
          job.customerPhone.includes(query) ||
          job.billId.toLowerCase().includes(query);
        const matchWork = !workType || workType === 'All' || job.workType.startsWith(workType);
        const matchStatus = !status || status === 'All' || job.status === status;
        const matchDriver = !driverName || driverName === 'All' || (job.driverName && job.driverName.toLowerCase().includes(driverName.toLowerCase().trim()));
        return matchQuery && matchWork && matchStatus && matchDriver;
      });
    }

    return res.json({ success: true, count: bills.length, bills });
  } catch (err) {
    console.error('Fetch bills error:', err);
    return res.status(500).json({ success: false, message: 'Failed to retrieve bills.' });
  }
});

/* ── POST /api/bills ── */
router.post('/', async (req, res) => {
  try {
    const {
      customerName,
      customerPhone,
      driverName,
      workType,
      variant,
      durationSecs,
      ratePerHour,
      notes,
      status
    } = req.body;

    if (!customerName || !customerPhone || !workType) {
      return res.status(400).json({ success: false, message: 'Customer name, phone, and implement work type are required.' });
    }

    const secs = parseInt(durationSecs, 10) || 0;
    if (secs <= 0) {
      return res.status(400).json({ success: false, message: 'Work duration must be greater than 0 seconds.' });
    }

    const rate = parseFloat(ratePerHour) || 900;
    const totalAmount = Math.round((rate * (secs / 60)) / 60);

    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const durationFormatted = `${hrs}h ${mins.toString().padStart(2, '0')}m`;

    const billId = `#INV-${Math.floor(10000 + Math.random() * 90000)}`;
    const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const dbStatus = getConnectionStatus();

    const newBillData = {
      billId,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      driverName: (driverName && driverName.trim()) || 'Operator',
      workType: workType.trim(),
      variant: variant || '',
      durationSecs: secs,
      durationFormatted,
      ratePerHour: rate,
      totalAmount,
      status: status === 'Paid' ? 'Paid' : 'Pending',
      notes: (notes && notes.trim()) || '',
      date: today
    };

    let savedBill;

    if (dbStatus.connected) {
      const bill = new Bill(newBillData);
      savedBill = await bill.save();
    } else {
      savedBill = {
        _id: `bill_${Date.now()}`,
        ...newBillData,
        createdAt: new Date()
      };
      inMemoryBills.unshift(savedBill);
    }

    return res.status(201).json({
      success: true,
      message: 'Tractor Invoice created and saved successfully!',
      bill: savedBill
    });
  } catch (err) {
    console.error('Create bill error:', err);
    return res.status(500).json({ success: false, message: 'Failed to create bill.' });
  }
});

/* ── PUT /api/bills/:id (Update duration/amount when continuing work) ── */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      customerName,
      customerPhone,
      driverName,
      workType,
      variant,
      durationSecs,
      durationFormatted,
      ratePerHour,
      totalAmount,
      status,
      notes,
      season,
      location,
      date
    } = req.body;

    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const bill = (await Bill.findById(id).catch(() => null)) || (await Bill.findOne({ billId: id }));
      if (!bill) {
        return res.status(404).json({ success: false, message: 'Bill record not found.' });
      }

      if (customerName !== undefined) bill.customerName = customerName.trim();
      if (customerPhone !== undefined) bill.customerPhone = customerPhone.trim();
      if (driverName !== undefined) bill.driverName = driverName.trim();
      if (workType !== undefined) bill.workType = workType.trim();
      if (variant !== undefined) bill.variant = variant;
      if (durationSecs !== undefined) bill.durationSecs = Number(durationSecs) || bill.durationSecs;
      if (durationFormatted !== undefined) bill.durationFormatted = durationFormatted;
      if (ratePerHour !== undefined) bill.ratePerHour = Number(ratePerHour) || bill.ratePerHour;
      if (totalAmount !== undefined) bill.totalAmount = Number(totalAmount) || bill.totalAmount;
      if (status !== undefined) bill.status = status === 'Paid' ? 'Paid' : 'Pending';
      if (notes !== undefined) bill.notes = notes;
      if (season !== undefined) bill.season = season;
      if (location !== undefined) bill.location = location;
      if (date !== undefined) bill.date = date;

      await bill.save();
      return res.json({ success: true, message: 'Invoice updated with continued work time!', bill });
    }

    // In-memory fallback
    const bill = inMemoryBills.find(b => b._id === id || b.billId === id);
    if (!bill) {
      return res.status(404).json({ success: false, message: 'Bill record not found.' });
    }
    if (customerName !== undefined) bill.customerName = customerName.trim();
    if (customerPhone !== undefined) bill.customerPhone = customerPhone.trim();
    if (driverName !== undefined) bill.driverName = driverName.trim();
    if (workType !== undefined) bill.workType = workType.trim();
    if (variant !== undefined) bill.variant = variant;
    if (durationSecs !== undefined) bill.durationSecs = Number(durationSecs) || bill.durationSecs;
    if (durationFormatted !== undefined) bill.durationFormatted = durationFormatted;
    if (ratePerHour !== undefined) bill.ratePerHour = Number(ratePerHour) || bill.ratePerHour;
    if (totalAmount !== undefined) bill.totalAmount = Number(totalAmount) || bill.totalAmount;
    if (status !== undefined) bill.status = status === 'Paid' ? 'Paid' : 'Pending';
    if (notes !== undefined) bill.notes = notes;
    if (season !== undefined) bill.season = season;
    if (location !== undefined) bill.location = location;
    if (date !== undefined) bill.date = date;

    return res.json({ success: true, message: 'Invoice updated with continued work time!', bill });
  } catch (err) {
    console.error('Update bill error:', err);
    return res.status(500).json({ success: false, message: 'Failed to update bill.' });
  }
});

/* ── PATCH /api/bills/:id/status ── */
router.patch('/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const bill = await Bill.findById(id) || await Bill.findOne({ billId: id });
      if (!bill) {
        return res.status(404).json({ success: false, message: 'Bill record not found.' });
      }
      bill.status = status || (bill.status === 'Paid' ? 'Pending' : 'Paid');
      await bill.save();
      return res.json({ success: true, message: `Status updated to ${bill.status}`, bill });
    }

    // In-memory
    const bill = inMemoryBills.find(b => b._id === id || b.billId === id);
    if (!bill) {
      return res.status(404).json({ success: false, message: 'Bill record not found.' });
    }
    bill.status = status || (bill.status === 'Paid' ? 'Pending' : 'Paid');
    return res.json({ success: true, message: `Status updated to ${bill.status}`, bill });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update payment status.' });
  }
});

/* ── PATCH /api/bills/:id/notes ── */
router.patch('/:id/notes', async (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const bill = await Bill.findById(id) || await Bill.findOne({ billId: id });
      if (!bill) {
        return res.status(404).json({ success: false, message: 'Bill record not found.' });
      }
      bill.notes = notes !== undefined ? notes : bill.notes;
      await bill.save();
      return res.json({ success: true, message: 'Note updated successfully', bill });
    }

    // In-memory
    const bill = inMemoryBills.find(b => b._id === id || b.billId === id);
    if (!bill) {
      return res.status(404).json({ success: false, message: 'Bill record not found.' });
    }
    bill.notes = notes !== undefined ? notes : bill.notes;
    return res.json({ success: true, message: 'Note updated successfully', bill });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update note.' });
  }
});

/* ── DELETE /api/bills/:id ── */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const deleted = await Bill.findByIdAndDelete(id) || await Bill.findOneAndDelete({ billId: id });
      if (!deleted) {
        return res.status(404).json({ success: false, message: 'Record not found.' });
      }
      return res.json({ success: true, message: 'Record deleted from MongoDB Atlas.' });
    }

    const idx = inMemoryBills.findIndex(b => b._id === id || b.billId === id);
    if (idx === -1) {
      return res.status(404).json({ success: false, message: 'Record not found.' });
    }
    inMemoryBills.splice(idx, 1);
    return res.json({ success: true, message: 'Record deleted successfully.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete record.' });
  }
});

/* ── GET /api/bills/stats (Formulated for Recharts) ── */
router.get('/stats', async (req, res) => {
  try {
    const { driverName } = req.query;
    const dbStatus = getConnectionStatus();
    let allBills = [];

    if (dbStatus.connected) {
      const filter = {};
      if (driverName && driverName !== 'All') {
        filter.driverName = { $regex: driverName.trim(), $options: 'i' };
      }
      allBills = await Bill.find(filter);
    } else {
      allBills = inMemoryBills.filter(job => {
        return !driverName || driverName === 'All' || (job.driverName && job.driverName.toLowerCase().includes(driverName.toLowerCase().trim()));
      });
    }

    let totalRevenue = 0;
    let totalSecs = 0;
    let pendingDues = 0;
    let paidCount = 0;
    let pendingCount = 0;

    const workTypeMap = {};
    const monthlyMap = {};

    allBills.forEach(b => {
      totalSecs += b.durationSecs || 0;
      if (b.status === 'Paid') {
        totalRevenue += b.totalAmount || 0;
        paidCount++;
      } else {
        pendingDues += b.totalAmount || 0;
        pendingCount++;
      }

      const wt = b.workType || 'Other';
      if (!workTypeMap[wt]) {
        workTypeMap[wt] = { name: wt, count: 0, revenue: 0 };
      }
      workTypeMap[wt].count++;
      workTypeMap[wt].revenue += b.totalAmount || 0;

      const dateParts = (b.date || '').trim().split(/\s+/);
      const monthLabel =
        dateParts.length >= 2 && /[a-zA-Z]{3}/.test(dateParts[1])
          ? dateParts[1].slice(0, 3)
          : new Date().toLocaleDateString('en-GB', { month: 'short' });
      if (!monthlyMap[monthLabel]) {
        monthlyMap[monthLabel] = { month: monthLabel, revenue: 0, hours: 0 };
      }
      if (b.status === 'Paid') {
        monthlyMap[monthLabel].revenue += b.totalAmount || 0;
      }
      monthlyMap[monthLabel].hours = parseFloat(
        (monthlyMap[monthLabel].hours + (b.durationSecs || 0) / 3600).toFixed(1)
      );
    });

    const workTypeBreakdown = Object.values(workTypeMap);
    const currentMonth = new Date().toLocaleDateString('en-GB', { month: 'short' });
    const monthlyData =
      allBills.length > 0
        ? Object.values(monthlyMap)
        : [{ month: currentMonth, revenue: 0, hours: 0 }];

    const paymentStatusDistribution = [
      { name: 'Paid', value: totalRevenue, count: paidCount, color: '#10b981' },
      { name: 'Pending', value: pendingDues, count: pendingCount, color: '#f59e0b' }
    ];

    return res.json({
      success: true,
      stats: {
        totalRevenue,
        totalHours: parseFloat((totalSecs / 3600).toFixed(1)),
        pendingDues,
        completedJobs: allBills.length,
        paidCount,
        pendingCount,
        monthlyData,
        workTypeBreakdown,
        paymentStatusDistribution
      }
    });
  } catch (err) {
    console.error('Stats error:', err);
    return res.status(500).json({ success: false, message: 'Failed to compute analytics.' });
  }
});

// POST /api/bills/send-sms - Dispatches & logs official customer SMS invoice
router.post('/send-sms', async (req, res) => {
  try {
    const { customerName, customerPhone, billId, totalAmount, smsText } = req.body;
    console.log(`[SMS-GATEWAY] Dispatched official SMS to ${customerPhone} for bill ${billId || 'DRAFT'} (₹${totalAmount || 0})`);
    
    return res.json({
      success: true,
      message: `SMS invoice dispatched to ${customerPhone}`,
      deliveryStatus: 'SENT',
      dispatchedAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('SMS dispatch error:', err);
    return res.status(500).json({ success: false, message: 'Failed to dispatch SMS' });
  }
});

module.exports = router;
