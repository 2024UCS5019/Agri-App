const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const AiChat = require('../models/AiChat');
const WorkNote = require('../models/WorkNote');
const { getConnectionStatus } = require('../config/db');

const JWT_SECRET =
  process.env.JWT_SECRET || 'agri_super_secret_jwt_key_2060_enterprise_secure_token_9918237';

// In-memory fallback stores if MongoDB Atlas is disconnected
const inMemoryChats = [];
const inMemoryWorkNotes = [];

// Dedicated Rate Limiter for AI Chat calls (protect Claude API quota)
const aiChatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // max 30 AI queries per 15 mins per IP
  standardHeaders: true,
  legacyHeaders: false,
  validate: { xForwardedForHeader: false, default: true },
  message: {
    success: false,
    message: 'Too many AI questions right now. Please wait a few minutes and try again.',
  },
});

const SYSTEM_PROMPT = `You are the AI expert inside a tractor-owner app in India. Answer ONLY farming, tractor, implement, diesel, crop, soil, weather-for-farming and billing-rate questions. Politely refuse anything else in one short answer. Use the farm context given. Reply in the requested language. Use ₹ for money. Be practical and short. Return ONLY JSON: {answer, steps[], cost, warning, confidence (0-100), followups[3]}`;

/**
 * Resolve authenticated user ID from JWT cookie/Bearer token, falling back cleanly
 * to client-supplied session identifier when running in standalone/hybrid demo mode.
 */
function resolveUserContext(req) {
  let token = null;
  if (req.cookies && req.cookies.agri_token) {
    token = req.cookies.agri_token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (token && token !== 'local_dev_token' && token !== 'google_mock_token') {
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      return {
        userId: String(decoded.id || decoded.email || 'operator'),
        userEmail: String(decoded.email || '').toLowerCase(),
      };
    } catch {
      // Fall through to header/body fallback if token expired or unsigned local session
    }
  }

  const headerId = req.headers['x-user-id'];
  const headerEmail = req.headers['x-user-email'];
  const bodyUserId = req.body && req.body.userId;
  const queryUserId = req.query && req.query.userId;

  const userId = String(headerId || bodyUserId || queryUserId || headerEmail || 'agri_operator');
  const userEmail = String(headerEmail || '').toLowerCase();

  return { userId, userEmail };
}

/**
 * Safely strip markdown code fences and parse Claude JSON response.
 */
function parseClaudeJson(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty response received from AI.');
  }

  let cleaned = rawText.trim();
  // Remove ```json ... ``` or ``` ... ``` wrappers
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // Extract outermost JSON object if extra text surrounded it
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  const parsed = JSON.parse(cleaned);

  const answer =
    typeof parsed.answer === 'string' && parsed.answer.trim()
      ? parsed.answer.trim()
      : 'Here is the practical tractor & farming recommendation based on your selected field setup.';

  const steps = Array.isArray(parsed.steps)
    ? parsed.steps
        .map((s) => String(s).trim())
        .filter(Boolean)
        .slice(0, 5)
    : [];

  const cost =
    parsed.cost !== undefined && parsed.cost !== null && String(parsed.cost).trim()
      ? String(parsed.cost).trim()
      : '₹0 (Depends on local diesel rate)';

  const warning =
    typeof parsed.warning === 'string' ? parsed.warning.trim() : '';

  const rawConf = Number(parsed.confidence);
  const confidence = Number.isFinite(rawConf)
    ? Math.max(0, Math.min(100, Math.round(rawConf)))
    : 85;

  const followups = Array.isArray(parsed.followups)
    ? parsed.followups
        .map((f) => String(f).trim())
        .filter(Boolean)
        .slice(0, 3)
    : [];

  return { answer, steps, cost, warning, confidence, followups };
}

/* ── POST /api/ai-chat ── */
router.post('/', aiChatLimiter, async (req, res) => {
  try {
    const {
      question,
      crop = 'Paddy',
      soil = 'Red',
      implement = 'Rotavator',
      language = 'en',
      history = [],
    } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a farming or tractor question.',
      });
    }

    const cleanQuestion = question.trim().slice(0, 800);
    const cleanLang = language === 'ta' ? 'ta' : 'en';
    const langInstruction = cleanLang === 'ta' ? 'Tamil (தமிழ்) in simple clear farmer language' : 'English in simple clear farmer language';

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        message:
          'AI service is not configured yet. Please add ANTHROPIC_API_KEY to backend environment variables.',
      });
    }

    // Build up to last 4 messages of alternating context history
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-4)
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              typeof m.content === 'string' &&
              m.content.trim()
          )
          .map((m) => ({
            role: m.role,
            content: m.content.trim().slice(0, 800),
          }))
      : [];

    // Ensure valid Anthropic message alternation (must start with 'user' and alternate)
    const messages = [];
    for (const msg of safeHistory) {
      if (messages.length === 0 && msg.role !== 'user') continue;
      if (messages.length > 0 && messages[messages.length - 1].role === msg.role) {
        messages[messages.length - 1].content += `\n${msg.content}`;
      } else {
        messages.push({ role: msg.role, content: msg.content });
      }
    }

    const currentTurnContent = `Farm Context:
- Crop: ${crop}
- Soil Type: ${soil} Soil
- Tractor Implement: ${implement}
- Requested Language: ${langInstruction}

Farmer / Tractor Owner Question:
${cleanQuestion}`;

    if (messages.length > 0 && messages[messages.length - 1].role === 'user') {
      messages.push({ role: 'assistant', content: '{"answer":"Understood."}' });
    }
    messages.push({ role: 'user', content: currentTurnContent });

    // Call Anthropic Claude API (claude-sonnet-4-6) with timeout protection
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    let anthropicRes;
    try {
      anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 900,
          temperature: 0.25,
          system: SYSTEM_PROMPT,
          messages,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!anthropicRes.ok) {
      const errText = await anthropicRes.text().catch(() => '');
      console.error('Claude API Error:', anthropicRes.status, errText);

      if (anthropicRes.status === 429) {
        return res.status(429).json({
          success: false,
          message: 'AI is busy right now. Please wait a few seconds and tap Retry.',
        });
      }
      return res.status(502).json({
        success: false,
        message: 'Could not reach the AI assistant right now. Please tap Retry.',
      });
    }

    const claudePayload = await anthropicRes.json();
    const textBlock = Array.isArray(claudePayload?.content)
      ? claudePayload.content.find((b) => b.type === 'text')
      : null;

    let structuredReply;
    try {
      structuredReply = parseClaudeJson(textBlock?.text || '');
    } catch (parseErr) {
      console.error('Failed to parse Claude JSON:', parseErr, textBlock?.text);
      return res.status(502).json({
        success: false,
        message: 'AI returned an unreadable format. Please tap Retry.',
      });
    }

    // Save chat record to MongoDB (collection: aiChats) per user
    const { userId, userEmail } = resolveUserContext(req);
    const dbStatus = getConnectionStatus();
    let savedRecord = null;

    if (dbStatus.connected) {
      try {
        const doc = new AiChat({
          userId,
          userEmail,
          question: cleanQuestion,
          crop,
          soil,
          implement,
          language: cleanLang,
          reply: structuredReply,
        });
        savedRecord = await doc.save();
      } catch (dbErr) {
        console.warn('Could not save aiChat to MongoDB:', dbErr.message);
      }
    } else {
      savedRecord = {
        _id: `chat_${Date.now()}`,
        userId,
        userEmail,
        question: cleanQuestion,
        crop,
        soil,
        implement,
        language: cleanLang,
        reply: structuredReply,
        createdAt: new Date().toISOString(),
      };
      inMemoryChats.unshift(savedRecord);
      if (inMemoryChats.length > 100) inMemoryChats.pop();
    }

    return res.json({
      success: true,
      chatId: savedRecord?._id || `chat_${Date.now()}`,
      reply: structuredReply,
      createdAt: savedRecord?.createdAt || new Date().toISOString(),
    });
  } catch (err) {
    console.error('AI Chat endpoint error:', err);
    const isTimeout = err?.name === 'AbortError';
    return res.status(500).json({
      success: false,
      message: isTimeout
        ? 'AI response timed out. Please tap Retry.'
        : 'Something went wrong getting the AI answer. Please tap Retry.',
    });
  }
});

/* ── GET /api/ai-chat/history ── */
router.get('/history', async (req, res) => {
  try {
    const { userId } = resolveUserContext(req);
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const chats = await AiChat.find({ userId })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean();
      return res.json({ success: true, chats });
    }

    const chats = inMemoryChats.filter((c) => c.userId === userId).slice(0, 40);
    return res.json({ success: true, chats });
  } catch (err) {
    console.error('Fetch AI chat history error:', err);
    return res.status(500).json({ success: false, message: 'Failed to load chat history.' });
  }
});

/* ── DELETE /api/ai-chat/history/:id ── */
router.delete('/history/:id', async (req, res) => {
  try {
    const { userId } = resolveUserContext(req);
    const { id } = req.params;
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      await AiChat.deleteOne({ _id: id, userId });
    } else {
      const idx = inMemoryChats.findIndex((c) => c._id === id && c.userId === userId);
      if (idx !== -1) inMemoryChats.splice(idx, 1);
    }

    return res.json({ success: true, message: 'Chat removed from history.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete chat history item.' });
  }
});

/* ── POST /api/ai-chat/work-notes ── */
router.post('/work-notes', async (req, res) => {
  try {
    const { userId } = resolveUserContext(req);
    const { question, answer, crop = '', soil = '', implement = '', cost = '' } = req.body || {};

    if (!question || !answer) {
      return res.status(400).json({
        success: false,
        message: 'Question and answer are required to save a work note.',
      });
    }

    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const note = new WorkNote({
        userId,
        question: String(question).trim(),
        answer: String(answer).trim(),
        crop: String(crop || ''),
        soil: String(soil || ''),
        implement: String(implement || ''),
        cost: String(cost || ''),
      });
      await note.save();
      return res.status(201).json({
        success: true,
        message: 'Saved to Work Notes!',
        note,
      });
    }

    const fallbackNote = {
      _id: `note_${Date.now()}`,
      userId,
      question: String(question).trim(),
      answer: String(answer).trim(),
      crop: String(crop || ''),
      soil: String(soil || ''),
      implement: String(implement || ''),
      cost: String(cost || ''),
      createdAt: new Date().toISOString(),
    };
    inMemoryWorkNotes.unshift(fallbackNote);
    return res.status(201).json({
      success: true,
      message: 'Saved to Work Notes!',
      note: fallbackNote,
    });
  } catch (err) {
    console.error('Save work note error:', err);
    return res.status(500).json({ success: false, message: 'Failed to save work note.' });
  }
});

/* ── GET /api/ai-chat/work-notes ── */
router.get('/work-notes', async (req, res) => {
  try {
    const { userId } = resolveUserContext(req);
    const dbStatus = getConnectionStatus();

    if (dbStatus.connected) {
      const notes = await WorkNote.find({ userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return res.json({ success: true, notes });
    }

    const notes = inMemoryWorkNotes.filter((n) => n.userId === userId).slice(0, 50);
    return res.json({ success: true, notes });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to fetch work notes.' });
  }
});

module.exports = router;
