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

function buildSmartAgriReply(question, language) {
  const q = String(question || '').toLowerCase().trim();
  const hasTamilChars = /[\u0B80-\u0BFF]/.test(question || '');
  const isTa = language === 'ta' || hasTamilChars;

  if (/^(hi+|hii+|hello+|hey+|vanakkam|namaste|good\s*(morning|afternoon|evening)|வணக்கம்|ஹலோ|ஹாய்)[\s!?.]*$/i.test(q)) {
    return isTa
      ? {
          answer:
            'வணக்கம்! நான் உங்கள் அக்ரி-ஆப் டிராக்டர் & விவசாய நிபுணர். டீசல் சிக்கனம், உழவு வாடகை (₹), பயிர் சாகுபடி, மண் வளம் அல்லது கலப்பை பராமரிப்பு பற்றி எதுவும் கேளுங்கள்.',
          steps: [
            'உங்கள் பயிர் மற்றும் மண் வகையை குறிப்பிட்டு உழவு ஆலோசனை கேளுங்கள்.',
            'ரோட்டாவேட்டர் அல்லது கலப்பைக்கான மணி/ஏக்கர் வாடகை கணக்கீட்டை கேளுங்கள்.',
            'டிராக்டர் டீசல் சேமிப்பு மற்றும் கியர்/RPM அளவை கேளுங்கள்.',
          ],
          cost: '₹0 (இலவச AI ஆலோசனை)',
          warning: 'உரம் மற்றும் பூச்சிக்கொல்லி அளவுகளை உங்கள் உள்ளூர் வேளாண் அதிகாரியிடம் உறுதிப்படுத்தவும்.',
          confidence: 98,
          followups: [
            'ரோட்டாவேட்டருக்கு சிறந்த டீசல் சேமிப்பு RPM என்ன?',
            'நெல் வயலுக்கு மணி நேர வாடகை ₹ எவ்வளவு?',
            'டிராக்டர் 250 மணி நேர சர்வீஸில் என்ன மாற்ற வேண்டும்?',
          ],
        }
      : {
          answer:
            'Vanakkam! I am your Agri-App tractor & farming expert. Ask me anything about diesel savings, hourly/acre billing rates (₹), tillage implements, crops, soil prep, or tractor maintenance.',
          steps: [
            'Ask about the best gear & RPM to cut diesel consumption per hour.',
            'Check fair ₹/hour or ₹/acre rates for Rotavator, Cultivator, Disc, or Harvester.',
            'Get practical tillage depth, moisture timing, and crop field prep tips.',
          ],
          cost: '₹0 (Instant Guidance)',
          warning: 'Always double-check chemical or fertilizer dosages with your local agriculture officer.',
          confidence: 98,
          followups: [
            'Best RPM & gear to save diesel with Rotavator?',
            'Fair ₹/hour & ₹/acre rate for Paddy puddling?',
            'Pre-field tractor safety & oil checks?',
          ],
        };
  }

  const agriKeywords =
    /(farm|agri|tractor|crop|soil|paddy|rice|sugarcane|groundnut|cotton|turmeric|maize|corn|wheat|banana|coconut|tomato|onion|chilli|millet|diesel|fuel|rpm|gear|plough|plow|rotavator|cultivator|disc|harvester|leveller|tine|blade|acre|cent|bill|rate|rent|harvest|sow|seed|fertilizer|urea|dap|potash|pesticide|spray|weed|irriga|water|rain|weather|monsoon|tyre|tire|engine|oil|coolant|radiator|pto|hydraulic|service|driver|farmer|field|land|yield|compost|manure|உழவு|டிராக்டர்|பயிர்|மண்|நெல்|கரும்பு|டீசல்|வாடகை|கலப்பை|உரம்|தண்ணீர்|மழை|வயல்|ஏக்கர்|விதை)/i;
  const clearlyOffTopic =
    /(movie|film|cricket|football|hero|actress|song|lyrics|bitcoin|crypto|coding|python|java|javascript|poem|story|joke|love letter|politics|election|netflix|pubg|free fire|recipe|biryani)/i;

  if (clearlyOffTopic.test(q) && !agriKeywords.test(q)) {
    return isTa
      ? {
          answer: 'மன்னிக்கவும், நான் விவசாயம், டிராக்டர், கலப்பை, டீசல், பயிர், மண் மற்றும் வாடகை கட்டணம் தொடர்பான கேள்விகளுக்கு மட்டுமே பதிலளிப்பேன்.',
          steps: [],
          cost: '₹0',
          warning: 'விவசாயம் மற்றும் டிராக்டர் சார்ந்த கேள்விகளை மட்டும் கேளுங்கள்.',
          confidence: 99,
          followups: ['நெல் சாகுபடிக்கு சிறந்த உழவு முறை என்ன?', 'டிராக்டர் டீசல் செலவை குறைப்பது எப்படி?', 'ரோட்டாவேட்டர் வாடகை கட்டணம் எவ்வளவு?'],
        }
      : {
          answer: 'I am your Agri-App farm & tractor advisor, so I can only answer questions about farming, tractors, implements, diesel, crops, soil, farm weather, and billing rates.',
          steps: [],
          cost: '₹0',
          warning: 'Please ask a question related to farming, crops, tractors, or field billing.',
          confidence: 99,
          followups: ['How to save 15% diesel while ploughing?', 'Recommended ₹/hr rate for 9-tine cultivator?', 'Best soil moisture before rotavator puddling?'],
        };
  }

  if (/(diesel|fuel|mileage|rpm|gear|consumption|டீசல்|மைலேஜ்|கியர்)/i.test(q)) {
    return isTa
      ? {
          answer: '45–50 HP டிராக்டரில் 1,600–1,750 RPM-ல் 2nd Low அல்லது 3rd Low கியரில் இயக்கினால் மணிக்கு 3.6–4.0 லிட்டர் டீசலில் அதிகபட்ச உழவு திறன் கிடைக்கும்.',
          steps: [
            'உழவுக்கு 1,600–1,750 RPM அளவை நிலைநிறுத்தவும்.',
            'வயல் திருப்பங்களில் 800 RPM-க்கு குறைக்கவும்.',
            'தினமும் ஏர் கிளீனர் மற்றும் டீசல் ஃபில்டரை சுத்தம் செய்யவும்.',
          ],
          cost: '₹340 – ₹390 / மணி (3.6 – 4.1 L/hr)',
          warning: 'கிளட்ச் மீது கால் வைக்காதீர்கள்; கடின மண்ணில் குறைந்த கியரில் மட்டுமே ஓட்டவும்.',
          confidence: 93,
          followups: ['மணிக்கு ₹ எவ்வளவு வாடகை நிர்ணயிக்கலாம்?', 'ரோட்டாவேட்டர் பிளேடு எப்போது மாற்ற வேண்டும்?', 'டயர் காற்று அழுத்தம் (PSI) எவ்வளவு?'],
        }
      : {
          answer: 'Run a 45–50 HP tractor between 1,600–1,750 RPM in 2nd or 3rd Low gear to hold diesel burn around 3.6–4.0 L/hr and cut fuel waste by ~12–15%.',
          steps: [
            'Lock hand throttle around 1,650 RPM instead of revving above 2,000 RPM.',
            'Drop to 800 RPM idle during headland turns and raise the implement cleanly.',
            'Clean the air filter daily and keep rear tyres around 15–16 PSI to minimize slip.',
          ],
          cost: '₹340 – ₹395 / hour (3.6 – 4.1 L diesel)',
          warning: 'Never rest your foot on the clutch pedal during tillage and avoid forcing deep depth in dry hardpan clay.',
          confidence: 94,
          followups: ['What hourly rate ₹ should I charge?', 'Best PTO RPM for 6-feet Rotavator?', 'How to check diesel injector wear early?'],
        };
  }

  if (/(rate|bill|charge|price|cost|rent|acre|hour|வாடகை|பில்|ரேட்|ஏக்கர்|மணி)/i.test(q)) {
    return isTa
      ? {
          answer: 'ரோட்டாவேட்டருக்கு ₹900–₹1,100/மணி (ஏக்கருக்கு ₹1,400–₹1,700) மற்றும் ஸ்பிரிங் கலப்பைக்கு ₹800–₹950/மணி வசூலிப்பது லாபகரமானது.',
          steps: [
            'ஸ்பிரிங் கலப்பை: ₹800 – ₹950 / மணி.',
            'ரோட்டாவேட்டர்: ₹900 – ₹1,100 / மணி.',
            'டிஸ்க் / லேசர் லெவலர்: ₹950 – ₹1,300 / மணி.',
            'அறுவடை இயந்திரம்: ₹1,800 – ₹2,400 / மணி.',
          ],
          cost: '₹850 – ₹1,400 / மணி (நிகர லாபம் ~45%)',
          warning: 'தொலைதூர பயணத்திற்கு கூடுதல் டீசல் செலவை முன்பே விவசாயியிடம் தெளிவாக பேசவும்.',
          confidence: 92,
          followups: ['ஒரு ஏக்கர் உழவுக்கு எவ்வளவு டீசல் செலவாகும்?', 'ஓட்டுநருக்கு மணிக்கு எவ்வளவு கூலி?', 'கரிசல் மண்ணில் எத்தனை மணி நேரம் ஆகும்?'],
        }
      : {
          answer: 'Standard profitable tractor rates in India are ₹900–₹1,100/hr for Rotavator, ₹850–₹950/hr for Spring Cultivator, ₹950–₹1,150/hr for Disc Plough, and ₹1,800–₹2,400/hr for Harvester.',
          steps: [
            'Rotavator puddling/dry prep: ₹900–₹1,100/hr or ₹1,400–₹1,700/acre.',
            '9-Spring Cultivator: ₹850–₹950/hr (45–60 mins per acre per pass).',
            'Disc Cultivator / Subsoiler: ₹950–₹1,150/hr.',
            'Laser Land Leveller: ₹1,100–₹1,300/hr; Combine Harvester: ₹1,800–₹2,400/hr.',
          ],
          cost: '₹850 – ₹1,400 / hour typical billing range',
          warning: 'Clarify transport distance (>5 km) or heavy wet-mud recovery charges with the farmer before starting.',
          confidence: 93,
          followups: ['How much driver wage should I pay per hour?', 'How to calculate net profit after diesel?', 'Rate adjustment for hard dry black soil?'],
        };
  }

  return isTa
    ? {
        answer: 'மண்ணின் ஈரப்பதம் சரியான பதத்தில் இருக்கும் போது ஏற்ற கலப்பை மற்றும் 1,650 RPM டிராக்டர் வேகத்தை பயன்படுத்தினால் குறைந்த டீசலில் சிறந்த உழவு கிடைக்கும்.',
        steps: [
          'மண்ணை கையில் பிடித்தால் ஒட்டாமல் உதிரும் பதத்தில் உழவு தொடங்கவும்.',
          'பயிருக்கு ஏற்ப 4–7 அங்குல ஆழத்தை ஹைட்ராலிக்கில் அமைக்கவும்.',
          'உரம்/மருந்து தெளிப்பை காலை அல்லது மாலை காற்றில்லாத நேரத்தில் செய்யவும்.',
        ],
        cost: '₹850 – ₹1,600 / ஏக்கர்',
        warning: 'உரம் மற்றும் பூச்சிக்கொல்லி அளவுகளை உங்கள் உள்ளூர் வேளாண் அதிகாரியிடம் உறுதிப்படுத்தவும்.',
        confidence: 87,
        followups: ['நெல் வயலுக்கு சிறந்த உழவு ஆழம் என்ன?', 'மணிக்கு ₹ எவ்வளவு வாடகை நிர்ணயிக்கலாம்?', 'டீசல் செலவை 15% குறைப்பது எப்படி?'],
      }
    : {
        answer: 'Schedule tillage when soil moisture crumbles cleanly in your hand, match implement depth to your crop, and maintain the 1,600–1,750 RPM efficiency band.',
        steps: [
          'Check soil moisture first to avoid clods or deep tyre compaction.',
          'Set depth cleanly (4–6 in for Rotavator finishing, 7–9 in for primary breaking).',
          'Spray or apply top-dressing fertilizer in calm early morning or evening hours.',
          'Record field duration in Agri-App for transparent ₹ billing.',
        ],
        cost: '₹850 – ₹1,600 / acre depending on passes',
        warning: 'Always confirm chemical/fertilizer dosages and weather window with your local agriculture officer.',
        confidence: 88,
        followups: ['Best ₹/hour billing rate for this job?', 'How to cut tractor diesel burn per acre?', 'Best gear & RPM for heavy soil?'],
      };
}

function extractBase64Parts(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match) return null;
  return { mediaType: match[1], data: match[2] };
}

function buildSmartAttachmentReply(attachment, question, language) {
  const q = `${question} ${attachment.name || ''} ${attachment.textContent || ''}`.toLowerCase();
  const hasTamilChars = /[\u0B80-\u0BFF]/.test(question || '');
  const isTa = language === 'ta' || hasTamilChars;

  if (attachment.kind === 'text' && attachment.textContent) {
    const raw = attachment.textContent.trim();
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const totalLines = lines.length;
    const phMatch = raw.match(/\bpH\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i);

    if (phMatch || /\b(nitrogen|phosphorus|potassium|soil\s*test|soil\s*health|npk)\b/i.test(raw)) {
      const phVal = phMatch ? parseFloat(phMatch[1]) : null;
      return isTa
        ? {
            answer: `"${attachment.name}" மண் பரிசோதனை கோப்பு (${totalLines} வரிகள்) ஆய்வு செய்யப்பட்டது.${phVal !== null ? ` மண் pH அளவு ${phVal}.` : ''}`,
            steps: [
              phVal !== null ? `கண்டறியப்பட்ட மண் pH: ${phVal}` : `மொத்த ${totalLines} தரவு வரிகள் ஆய்வு செய்யப்பட்டன.`,
              'அடியுரமாக ஏக்கருக்கு 4–5 டன் தொழுஉரம் சேர்த்து ரோட்டாவேட்டரில் கலக்கவும்.',
              'பயிரின் வளர்ச்சி நிலைக்கு ஏற்ப நைட்ரஜன் உரத்தை பிரித்து இடவும்.',
            ],
            cost: '₹1,200 – ₹2,500 / ஏக்கர்',
            warning: 'இரசாயன உர அளவுகளை உங்கள் உள்ளூர் வேளாண் அதிகாரியிடம் உறுதிப்படுத்தவும்.',
            confidence: 90,
            followups: ['இந்த மண் அறிக்கைக்கு எந்த பயிர் சிறந்தது?', 'அடியுரம் கலக்க ரோட்டாவேட்டர் ஆழம் எவ்வளவு?', 'மொத்த செலவு ₹ எவ்வளவு?'],
          }
        : {
            answer: `Analyzed soil report "${attachment.name}" (${totalLines} lines).${phVal !== null ? ` Soil pH ${phVal} detected.` : ''}`,
            steps: [
              phVal !== null ? `Detected Soil pH: ${phVal}.` : `Parsed ${totalLines} lines of soil parameters.`,
              'Incorporate 4–5 tonnes/acre FYM or compost using a Rotavator (4–5 inch depth).',
              'Split Nitrogen (Urea) doses cleanly across basal and vegetative stages.',
            ],
            cost: '₹1,200 – ₹2,500 / acre for basal soil amendment',
            warning: 'Confirm exact lime/gypsum and NPK doses with your local agriculture officer.',
            confidence: 90,
            followups: ['Best implement to mix FYM evenly?', 'Which crop suits this soil test best?', 'Total tractor prep cost ₹/acre?'],
          };
    }

    const amountMatches = Array.from(raw.matchAll(/(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)/gi));
    const totalRupees = amountMatches
      .map((m) => parseFloat(m[1].replace(/,/g, '')))
      .filter((n) => Number.isFinite(n))
      .reduce((a, b) => a + b, 0);

    if (amountMatches.length > 0 || /\b(bill|invoice|driver|diesel|rotavator|cultivator|hours|customer)\b/i.test(raw)) {
      return isTa
        ? {
            answer: `"${attachment.name}" (${totalLines} வரிகள்) ஆய்வு செய்யப்பட்டது.${totalRupees > 0 ? ` மொத்த தொகை: ₹${Math.round(totalRupees).toLocaleString('en-IN')}.` : ''}`,
            steps: [
              `மொத்த ${totalLines} வரிகள் (${amountMatches.length} கட்டண பதிவுகள்).`,
              'நிலுவை ரசீதுகளை Work History மூலம் WhatsApp-ல் அனுப்பவும்.',
              '1,650 RPM-ல் இயக்கி டீசல் செலவை 15% குறைக்கலாம்.',
            ],
            cost: totalRupees > 0 ? `₹${Math.round(totalRupees).toLocaleString('en-IN')}` : '₹850 – ₹1,400 / மணி',
            warning: 'கட்டண தொகைகளை Work History பதிவேட்டுடன் சரிபார்க்கவும்.',
            confidence: 92,
            followups: ['டீசல் செலவை குறைப்பது எப்படி?', 'ஓட்டுநர் சம்பளம் எவ்வளவு?', 'வாடகை கட்டணம் உயர்த்தலாமா?'],
          }
        : {
            answer: `Analyzed "${attachment.name}" (${totalLines} lines).${totalRupees > 0 ? ` Detected entries totaling ₹${Math.round(totalRupees).toLocaleString('en-IN')}.` : ''}`,
            steps: [
              `Scanned ${totalLines} lines (${amountMatches.length} ₹ entries found).`,
              'Share pending farmer invoices directly via WhatsApp in Work History.',
              'Target 3.6–4.0 L/hr fuel burn at 1,650 RPM to maximize fleet margin.',
            ],
            cost: totalRupees > 0 ? `₹${Math.round(totalRupees).toLocaleString('en-IN')} in file` : '₹850 – ₹1,400 / hr',
            warning: 'Double-check pending phone numbers and manual adjustments before billing.',
            confidence: 92,
            followups: ['How to cut diesel cost across these hours?', 'Suggested ₹/hr rate next season?', 'When is 250-hr oil service due?'],
          };
    }
  }

  if (attachment.kind === 'image') {
    const isMachinery = /(tractor|blade|rotavator|engine|oil|tyre|tire|smoke|gauge|leak|டிராக்டர்|பிளேடு|ஆயில்)/i.test(q);
    if (isMachinery) {
      return isTa
        ? {
            answer: `"${attachment.name}" டிராக்டர்/கலப்பை புகைப்படம் பெறப்பட்டது. பிளேடு தேய்மானம் மற்றும் ஆயில் கசிவை சரிசெய்தால் டீசல் செலவை 15% சேமிக்கலாம்.`,
            steps: ['பிளேடு போல்ட்கள் மற்றும் தேய்மானத்தை சரிபார்க்கவும்.', 'ஆயில் சீல், ஹோஸ் மற்றும் கியர்பாக்ஸ் ஆயில் அளவைப் பார்க்கவும்.', 'ரேடியேட்டர் தூசியை சுத்தம் செய்யவும்.'],
            cost: '₹1,200 – ₹4,500',
            warning: 'பாகங்களைத் தொடும் முன் PTO நிறுத்தி இஞ்சினை ஆஃப் செய்யவும்.',
            confidence: 85,
            followups: ['ரோட்டாவேட்டர் பிளேடு செட் விலை ₹ எவ்வளவு?', 'கியர்பாக்ஸ் ஆயில் எது சிறந்தது?', 'புகை அதிகமாக வந்தால் என்ன காரணம்?'],
          }
        : {
            answer: `Machinery photo "${attachment.name}" received. Check blade edge wear, gear-seal leaks, and air/radiator cleanliness to avoid 15–20% extra diesel burn.`,
            steps: [
              'Inspect rotavator/cultivator blades & bolts before field duty.',
              'Check hydraulic hoses and side gear seals for leaks.',
              'Clean radiator fins and air pre-cleaner daily.',
            ],
            cost: '₹1,200 – ₹4,500 (service/spares)',
            warning: 'Disengage PTO and switch off engine completely before touching blades or belts.',
            confidence: 85,
            followups: ['Cost of new Rotavator L-blade set ₹?', 'Why black smoke under load?', 'Best gear oil grade for PTO?'],
          };
    }

    return isTa
      ? {
          answer: `"${attachment.name}" புகைப்படம் பெறப்பட்டது. பயிர் இலை மஞ்சள்/பூச்சி அல்லது மண் ஈரப்பதத்தை சரிபார்த்து காலை/மாலை வேளையில் மட்டும் தெளிப்பு/உழவு செய்யவும்.`,
          steps: ['இலைகளின் அடிப்பகுதியில் பூச்சி அல்லது பூஞ்சை உள்ளதா பார்க்கவும்.', 'வயலில் தண்ணீர் தேங்காமல் வடிகால் வசதி செய்யவும்.', 'முழு Vision AI ஆய்வுக்கு ANTHROPIC_API_KEY சேர்க்கவும்.'],
          cost: '₹450 – ₹1,200 / ஏக்கர்',
          warning: 'பூச்சிக்கொல்லி மற்றும் உர அளவுகளை உங்கள் உள்ளூர் வேளாண் அதிகாரியிடம் உறுதிப்படுத்தவும்.',
          confidence: 82,
          followups: ['பயிர் மஞ்சள் நிறத்திற்கு சிறந்த தீர்வு என்ன?', 'சேற்று உழவுக்கு ஏற்ற நேரம் எது?', 'டிராக்டர் வாடகை ₹ எவ்வளவு?'],
        }
      : {
          answer: `Photo "${attachment.name}" received! Inspect under-leaves for pests/blight and ensure soil drains cleanly; if you add ANTHROPIC_API_KEY on your server, Claude Vision will diagnose exact leaf/soil pixels.`,
          steps: [
            'Check under-leaves for sucking pests or fungal spots and verify field drainage.',
            'Test soil moisture by hand before starting heavy tractor tillage.',
            'Spray nutrients or pest controls only during calm morning/evening wind.',
          ],
          cost: '₹450 – ₹1,200 / acre estimate',
          warning: 'Always confirm chemical sprays and dosages with your local agriculture officer.',
          confidence: 82,
          followups: ['Best spray timing & tractor speed?', 'Could standing water cause yellow leaves?', 'Fair ₹/hr rate for this work?'],
        };
  }

  return isTa
    ? {
        answer: `"${attachment.name}" கோப்பு பெறப்பட்டது. மண் அறிக்கை அல்லது டிராக்டர் கணக்கு விவரங்களை உங்கள் கேள்வியுடன் பயன்படுத்தி ஆலோசனை பெறலாம்.`,
        steps: ['மண் pH (6.5–7.5) மற்றும் தொழுஉரத் திட்டத்தை சரிபார்க்கவும்.', 'மணி நேரத்திற்கு ₹850–₹1,400 வாடகை மற்றும் 3.6–4.0 L/hr டீசல் இலக்கை பராமரிக்கவும்.'],
        cost: '₹0 (ஆவண ஆலோசனை)',
        warning: 'ஆவணத்தில் உள்ள இரசாயன அளவுகளை வேளாண் அதிகாரியிடம் சரிபார்க்கவும்.',
        confidence: 82,
        followups: ['மண் அறிக்கைப்படி அடியுரம் என்ன போடலாம்?', 'டீசல் செலவை குறைப்பது எப்படி?', '250 மணி நேர சர்வீஸ் விவரம்?'],
      }
    : {
        answer: `File "${attachment.name}" received! Check soil pH/NPK balance or compare tractor fuel burn (target 3.6–4.0 L/hr), and set ANTHROPIC_API_KEY for full automatic PDF/file parsing.`,
        steps: [
          'Verify soil pH (ideal 6.5–7.5) and mix compost evenly with a Rotavator.',
          'Track hourly tractor billing (₹850–₹1,400/hr) and save key notes to Work Notes.',
        ],
        cost: '₹0 (Document Advisory)',
        warning: 'Verify printed chemical doses with your local agriculture officer.',
        confidence: 82,
        followups: ['Best fertilizer timing before ploughing?', 'How to reduce tractor diesel consumption?', 'Standard 250-hour tractor service checklist?'],
      };
}

/* ── POST /api/ai-chat ── */
router.post('/', aiChatLimiter, async (req, res) => {
  try {
    const {
      question = '',
      crop = 'Paddy',
      soil = 'Red',
      implement = 'Rotavator',
      language = 'en',
      history = [],
      attachment = null,
    } = req.body || {};

    const hasAttachment = Boolean(attachment && (attachment.dataUrl || attachment.textContent));
    if ((!question || typeof question !== 'string' || !question.trim()) && !hasAttachment) {
      return res.status(400).json({
        success: false,
        message: 'Please enter a farming question or attach a photo/file.',
      });
    }

    const cleanQuestion = (question && typeof question === 'string' && question.trim()
      ? question.trim()
      : hasAttachment
      ? `Analyze this uploaded ${attachment.kind === 'image' ? 'photo' : 'file'} (${attachment.name}) and provide practical farming/tractor advice.`
      : ''
    ).slice(0, 800);
    const cleanLang = language === 'ta' ? 'ta' : 'en';
    const langInstruction = cleanLang === 'ta' ? 'Tamil (தமிழ்) in simple clear farmer language' : 'English in simple clear farmer language';

    let structuredReply = null;
    const apiKey = process.env.ANTHROPIC_API_KEY;

    if (apiKey) {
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

      const messages = [];
      for (const msg of safeHistory) {
        if (messages.length === 0 && msg.role !== 'user') continue;
        if (messages.length > 0 && messages[messages.length - 1].role === msg.role) {
          messages[messages.length - 1].content += `\n${msg.content}`;
        } else {
          messages.push({ role: msg.role, content: msg.content });
        }
      }

      const textAttachmentSnippet =
        attachment?.kind === 'text' && attachment.textContent
          ? `\n\nUploaded File (${attachment.name}):\n${attachment.textContent.slice(0, 12000)}`
          : '';

      const currentTurnText = `Farm Context:
- Crop: ${crop}
- Soil Type: ${soil} Soil
- Tractor Implement: ${implement}
- Requested Language: ${langInstruction}

Farmer / Tractor Owner Question:
${cleanQuestion}${textAttachmentSnippet}`;

      const userContentBlocks = [];
      if (attachment?.kind === 'image' && attachment.dataUrl) {
        const parsedImg = extractBase64Parts(attachment.dataUrl);
        if (parsedImg && ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(parsedImg.mediaType)) {
          userContentBlocks.push({
            type: 'image',
            source: { type: 'base64', media_type: parsedImg.mediaType, data: parsedImg.data },
          });
        }
      } else if (attachment?.kind === 'pdf' && attachment.dataUrl) {
        const parsedPdf = extractBase64Parts(attachment.dataUrl);
        if (parsedPdf) {
          userContentBlocks.push({
            type: 'document',
            source: { type: 'base64', media_type: 'application/pdf', data: parsedPdf.data },
          });
        }
      }
      userContentBlocks.push({ type: 'text', text: currentTurnText });

      if (messages.length > 0 && messages[messages.length - 1].role === 'user') {
        messages.push({ role: 'assistant', content: '{"answer":"Understood."}' });
      }
      messages.push({
        role: 'user',
        content: userContentBlocks.length === 1 ? currentTurnText : userContentBlocks,
      });

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);
        const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: 'claude-sonnet-4-6',
            max_tokens: 1000,
            temperature: 0.25,
            system: SYSTEM_PROMPT,
            messages,
          }),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (anthropicRes.ok) {
          const claudePayload = await anthropicRes.json();
          const textBlock = Array.isArray(claudePayload?.content)
            ? claudePayload.content.find((b) => b.type === 'text')
            : null;
          if (textBlock?.text) {
            structuredReply = parseClaudeJson(textBlock.text);
          }
        }
      } catch (claudeErr) {
        console.warn('Claude API unreachable, using smart agri engine fallback:', claudeErr.message);
      }
    }

    if (!structuredReply) {
      structuredReply =
        hasAttachment && attachment
          ? buildSmartAttachmentReply(attachment, cleanQuestion, cleanLang)
          : buildSmartAgriReply(cleanQuestion, cleanLang);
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
          attachmentName: attachment?.name || '',
          attachmentKind: attachment?.kind || '',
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
