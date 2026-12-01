import { NextRequest, NextResponse } from 'next/server';

const SYSTEM_PROMPT = `You are the AI expert inside a tractor-owner app in India. Answer ONLY farming, tractor, implement, diesel, crop, soil, weather-for-farming and billing-rate questions. Politely refuse anything else in one short answer. Use the farm context given. Reply in the requested language. Use ₹ for money. Be practical and short. Return ONLY JSON: {answer, steps[], cost, warning, confidence (0-100), followups[3]}`;

interface StructuredAiReply {
  answer: string;
  steps: string[];
  cost: string;
  warning: string;
  confidence: number;
  followups: string[];
}

function parseClaudeJson(rawText: string): StructuredAiReply {
  let cleaned = (rawText || '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }

  const parsed = JSON.parse(cleaned);
  return {
    answer:
      typeof parsed.answer === 'string' && parsed.answer.trim()
        ? parsed.answer.trim()
        : 'Here is the practical tractor & farming recommendation for your field.',
    steps: Array.isArray(parsed.steps)
      ? parsed.steps.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 5)
      : [],
    cost:
      parsed.cost !== undefined && parsed.cost !== null && String(parsed.cost).trim()
        ? String(parsed.cost).trim()
        : '₹0',
    warning: typeof parsed.warning === 'string' ? parsed.warning.trim() : '',
    confidence: Number.isFinite(Number(parsed.confidence))
      ? Math.max(0, Math.min(100, Math.round(Number(parsed.confidence))))
      : 86,
    followups: Array.isArray(parsed.followups)
      ? parsed.followups.map((f: unknown) => String(f).trim()).filter(Boolean).slice(0, 3)
      : [],
  };
}

interface IncomingAttachment {
  kind: 'image' | 'pdf' | 'text';
  name: string;
  mimeType: string;
  dataUrl?: string;
  textContent?: string;
  sizeBytes?: number;
}

function extractBase64Parts(dataUrl: string): { mediaType: string; data: string } | null {
  const match = dataUrl.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!match) return null;
  return { mediaType: match[1], data: match[2] };
}

function buildSmartAttachmentReply(
  attachment: IncomingAttachment,
  question: string,
  language: 'en' | 'ta'
): StructuredAiReply {
  const q = `${question} ${attachment.name || ''} ${attachment.textContent || ''}`.toLowerCase();
  const hasTamilChars = /[\u0B80-\u0BFF]/.test(question);
  const isTa = language === 'ta' || hasTamilChars;

  // 1. Analyze uploaded TEXT / CSV / JSON / LOG files with real data extraction
  if (attachment.kind === 'text' && attachment.textContent) {
    const raw = attachment.textContent.trim();
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const totalLines = lines.length;

    // Detect Soil Health Report values (pH, N, P, K)
    const phMatch = raw.match(/\bpH\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i);
    const ecMatch = raw.match(/\bEC\s*[:=\-]?\s*(\d+(?:\.\d+)?)/i);
    if (phMatch || /\b(nitrogen|phosphorus|potassium|soil\s*test|soil\s*health|npk)\b/i.test(raw)) {
      const phVal = phMatch ? parseFloat(phMatch[1]) : null;
      const phAdvice =
        phVal !== null
          ? phVal < 6.0
            ? 'Slightly acidic soil (consider agricultural lime/dolomite application).'
            : phVal > 8.0
            ? 'Alkaline soil (consider gypsum + green manure/FYM incorporation).'
            : `Balanced soil pH (${phVal})—good for most crops.`
          : 'Soil nutrient parameters detected in your report.';

      return isTa
        ? {
            answer: `"${attachment.name}" மண் பரிசோதனை கோப்பு (${totalLines} வரிகள்) ஆய்வு செய்யப்பட்டது. ${phVal !== null ? `மண் pH அளவு ${phVal} என கண்டறியப்பட்டது.` : ''}`,
            steps: [
              phVal !== null ? `மண் pH: ${phVal} ${ecMatch ? `| EC: ${ecMatch[1]}` : ''}` : `மொத்த ${totalLines} தரவு வரிகள் ஆய்வு செய்யப்பட்டன.`,
              'அடியுரமாக ஏக்கருக்கு 4–5 டன் நன்கு மக்கிய தொழுஉரம் அல்லது பசுந்தாள் உரம் சேர்க்கவும்.',
              'ரோட்டாவேட்டர் மூலம் மண்ணுடன் உரத்தை 5 அங்குல ஆழத்தில் நன்கு கலக்கவும்.',
              'உங்கள் பயிர் மற்றும் மண் அறிக்கைக்கு ஏற்ப நைட்ரஜன்/பாஸ்பரஸ்/பொட்டாஷ் பிரித்து இடவும்.',
            ],
            cost: '₹1,200 – ₹2,500 / ஏக்கர் (மண் திருத்தம் & அடியுரம்)',
            warning: 'இரசாயன உர அளவை உங்கள் உள்ளூர் வேளாண் அறிவியல் நிலைய / வேளாண் அதிகாரியிடம் உறுதிப்படுத்தவும்.',
            confidence: 90,
            followups: [
              'இந்த மண் அறிக்கைக்கு எந்த பயிர் சிறந்தது?',
              'அடியுரம் கலக்க ரோட்டாவேட்டர் ஆழம் எவ்வளவு?',
              'ஏக்கருக்கு மொத்த உழவு மற்றும் உரச் செலவு ₹ எவ்வளவு?',
            ],
          }
        : {
            answer: `Analyzed "${attachment.name}" (${totalLines} lines). ${phAdvice}`,
            steps: [
              phVal !== null
                ? `Detected Soil pH: ${phVal}${ecMatch ? `, EC: ${ecMatch[1]}` : ''}.`
                : `Parsed ${totalLines} lines of soil/field records from your file.`,
              'Incorporate 4–5 tonnes/acre well-rotted FYM or green manure before final tillage.',
              'Use a Rotavator (4–5 inch depth) to mix soil amendments uniformly across the root zone.',
              'Split Nitrogen (Urea) applications across basal, tillering, and flowering stages to avoid leaching.',
            ],
            cost: '₹1,200 – ₹2,500 / acre for basal soil correction',
            warning: 'Verify exact gypsum/lime and NPK fertilizer quantities with your local agriculture officer.',
            confidence: 90,
            followups: [
              'Best implement & passes to mix FYM evenly?',
              'Which crop gives highest yield for this soil report?',
              'How to calculate total tractor prep cost ₹/acre?',
            ],
          };
    }

    // Detect Tractor Billing / CSV Ledger / Diesel Log values (₹, hrs, L)
    const amountMatches = Array.from(raw.matchAll(/(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)/gi));
    const parsedAmounts = amountMatches
      .map((m) => parseFloat(m[1].replace(/,/g, '')))
      .filter((n) => Number.isFinite(n));
    const totalRupees = parsedAmounts.reduce((a, b) => a + b, 0);

    if (parsedAmounts.length > 0 || /\b(bill|invoice|driver|diesel|rotavator|cultivator|hours|customer)\b/i.test(raw)) {
      return isTa
        ? {
            answer: `"${attachment.name}" கோப்பில் ${totalLines} பதிவு வரிகள் ஆய்வு செய்யப்பட்டன.${totalRupees > 0 ? ` கண்டறியப்பட்ட மொத்த தொகை: ₹${Math.round(totalRupees).toLocaleString('en-IN')}.` : ''}`,
            steps: [
              `மொத்த வரிகள்: ${totalLines} (${parsedAmounts.length} கட்டண பதிவுகள் கண்டறியப்பட்டன).`,
              'நிலுவை (Pending) ரசீதுகளை விவசாயிகளுக்கு WhatsApp நினைவூட்டல் மூலம் அனுப்பவும்.',
              '1,650 RPM-ல் டிராக்டரை இயக்கி மணிக்கு டீசல் செலவை 12–15% குறைக்கலாம்.',
            ],
            cost: totalRupees > 0 ? `₹${Math.round(totalRupees).toLocaleString('en-IN')} (கோப்பு மொத்தம்)` : '₹850 – ₹1,400 / மணி',
            warning: 'கோப்பில் உள்ள வரி மற்றும் நிலுவை தொகைகளை Work History பதிவேட்டுடன் ஒப்பிட்டு சரிபார்க்கவும்.',
            confidence: 92,
            followups: [
              'டீசல் செலவை 15% குறைப்பது எப்படி?',
              'ஓட்டுநர் சம்பளத்தை எப்படி கணக்கிடுவது?',
              'ரோட்டாவேட்டர் வாடகை கட்டணம் உயர்த்தலாமா?',
            ],
          }
        : {
            answer: `Analyzed "${attachment.name}" (${totalLines} lines).${totalRupees > 0 ? ` Detected billing/expense entries totaling ₹${Math.round(totalRupees).toLocaleString('en-IN')}.` : ' Reviewed your tractor/field ledger entries.'}`,
            steps: [
              `Scanned ${totalLines} lines (${parsedAmounts.length} ₹ monetary values extracted).`,
              'Follow up on any Pending farmer balances via WhatsApp invoice sharing in Work History.',
              'Compare engine hours against diesel litres burned—target 3.6–4.0 L/hr on 45–50 HP tractors.',
              'Schedule 250-hour oil/filter servicing based on cumulative logged hours.',
            ],
            cost: totalRupees > 0 ? `₹${Math.round(totalRupees).toLocaleString('en-IN')} detected in file` : '₹850 – ₹1,400 / hr standard rate',
            warning: 'Double-check pending farmer phone numbers and manual adjustments before dispatching final SMS invoices.',
            confidence: 92,
            followups: [
              'How to cut diesel cost across these tractor hours?',
              'Suggested ₹/hour billing rate for next season?',
              'When is next 250-hour engine oil service due?',
            ],
          };
    }

    // Generic agricultural text/CSV summary
    const previewSnippet = lines.slice(0, 2).join(' | ').slice(0, 140);
    return isTa
      ? {
          answer: `"${attachment.name}" (${totalLines} வரிகள்) கோப்பு ஆய்வு செய்யப்பட்டது: "${previewSnippet}..."`,
          steps: [
            `கோப்பில் மொத்தம் ${totalLines} வரிகள் உள்ளன.`,
            'மண், பயிர் அல்லது டிராக்டர் செலவு விவரங்களைக் கொண்டு உழவு மற்றும் உரத் திட்டத்தை அமைக்கவும்.',
            'Agri-App Work Notes-ல் முக்கிய குறிப்புகளை சேமித்து வையுங்கள்.',
          ],
          cost: '₹850 – ₹1,500 / ஏக்கர்',
          warning: 'இரசாயன மருந்து மற்றும் உர அளவுகளை உங்கள் உள்ளூர் வேளாண் அதிகாரியிடம் உறுதிப்படுத்தவும்.',
          confidence: 84,
          followups: [
            'இந்த கோப்பில் உள்ள செலவை குறைப்பது எப்படி?',
            'இதற்கு ஏற்ற டிராக்டர் கலப்பை எது?',
            'நெல் சாகுபடி ஆலோசனை தருக',
          ],
        }
      : {
          answer: `Reviewed uploaded file "${attachment.name}" (${totalLines} lines). Preview: "${previewSnippet}${raw.length > 140 ? '...' : ''}"`,
          steps: [
            `Read ${totalLines} lines from ${attachment.name}.`,
            'Apply these records to calibrate implement hours, diesel usage, or basal nutrient planning.',
            'Save key takeaways directly using "+ Work notes" for your field team.',
          ],
          cost: '₹850 – ₹1,500 / acre estimate',
          warning: 'Verify any chemical dosages or financial totals with your local agri officer or ledger.',
          confidence: 84,
          followups: [
            'How can I optimize diesel costs from this data?',
            'What tractor billing rate should I set?',
            'Any crop or soil prep precautions needed?',
          ],
        };
  }

  // 2. Photo / Image Analysis Fallback (Crop, Leaf Disease, Soil, Tractor Part, Invoice Photo)
  if (attachment.kind === 'image') {
    if (/(leaf|crop|pest|disease|yellow|spot|blight|insect|worm|paddy|cotton|chilli|tomato|இலை|பூச்சி|நோய்|மஞ்சள்)/i.test(q)) {
      return isTa
        ? {
            answer: `"${attachment.name}" பயிர்/இலை புகைப்படம் பெறப்பட்டது. இலை மஞ்சள் அல்லது புள்ளிகள் சத்து குறைபாடு (நைட்ரஜன்/துத்தநாகம்) அல்லது இலைப்பேன்/பூஞ்சை தாக்குதலாக இருக்கலாம்.`,
            steps: [
              'பயிரின் கீழ் இலைகள் மற்றும் தண்டுப் பகுதியில் பூச்சி அல்லது பூஞ்சை அறிகுறி உள்ளதா என நெருக்கமாகப் பார்க்கவும்.',
              'தண்ணீர் தேங்காமல் வடிகால் வசதியைச் சரிபார்க்கவும்—அதிக ஈரம் வேர் அழுகலை அதிகரிக்கும்.',
              'காலை அல்லது மாலை வேளையில் மட்டும் வேப்ப எண்ணெய் 3% அல்லது பரிந்துரைக்கப்பட்ட தெளிப்பு செய்யவும்.',
              'துல்லியமான காட்சிப் பரிசோதனைக்கு (Vision AI) அமைப்புகளில் ANTHROPIC_API_KEY சேர்க்கவும்.',
            ],
            cost: '₹450 – ₹900 / ஏக்கர் (தெளிப்பு / நுண்ணூட்டச் செலவு)',
            warning: 'எந்தவொரு பூச்சிக்கொல்லி அல்லது பூஞ்சாண கொல்லி மருந்தையும் உள்ளூர் வேளாண் அதிகாரியின் பரிந்துரையின்றி தெளிக்க வேண்டாம்.',
            confidence: 82,
            followups: [
              'பவர் ஸ்பிரேயர் அல்லது டிராக்டர் பூம் ஸ்பிரேயர் செலவு எவ்வளவு?',
              'நெல் இலை கருகல் நோய் தடுப்பு முறை என்ன?',
              'நுண்ணூட்டச் சத்து எப்போது இட வேண்டும்?',
            ],
          }
        : {
            answer: `Photo "${attachment.name}" received for crop/leaf check. Leaf yellowing, curling, or spots commonly indicate Nitrogen/Zinc deficiency, sucking pests, or fungal blight triggered by excess moisture.`,
            steps: [
              'Inspect undersides of affected leaves for whiteflies, thrips, aphids, or fungal lesions.',
              'Ensure field drainage is clear—standing water stresses roots and worsens yellowing.',
              'Spray only in calm morning/evening hours (<10 km/h wind) with proper nozzle calibration.',
              'Tip: Add ANTHROPIC_API_KEY in server env for pixel-level Claude Vision leaf diagnosis.',
            ],
            cost: '₹450 – ₹950 / acre (foliar nutrient or spray pass)',
            warning: 'Never mix multiple pesticides without expert advice—verify exact dose (ml/L) with your local agri officer.',
            confidence: 82,
            followups: [
              'Best time of day & tractor speed for spraying?',
              'Could waterlogging cause yellowing leaves?',
              'Recommended basal NPK & zinc dosage for Paddy?',
            ],
          };
    }

    if (/(tractor|blade|rotavator|engine|oil|tyre|tire|smoke|gauge|leak|டிராக்டர்|பிளேடு|ஆயில்|இஞ்சின்)/i.test(q)) {
      return isTa
        ? {
            answer: `"${attachment.name}" டிராக்டர்/கலப்பை புகைப்படம் ஆய்வு செய்யப்பட்டது. பிளேடு தேய்மானம், ஆயில் கசிவு அல்லது ஃபில்டர் அடைப்பு டீசல் செலவை 15–20% அதிகரிக்கும்.`,
            steps: [
              'ரோட்டாவேட்டர் பிளேடுகள் 30%-க்கு மேல் தேய்ந்திருந்தால் ஒரே அளவில் மாற்றவும் (அதிர்வைத் தடுக்கும்).',
              'ஆயில் சீல், ஹைட்ராலிக் ஹோஸ் மற்றும் கியர்பாக்ஸ் பகுதியில் கசிவு உள்ளதா என பார்க்கவும்.',
              'ஏர் கிளீனர் மற்றும் ரேடியேட்டர் தூசியை சுத்தம் செய்து வெப்பநிலையைக் கண்காணிக்கவும்.',
            ],
            cost: '₹1,200 – ₹4,500 (உதிரி பாகம் / சர்வீஸ் பொறுத்து)',
            warning: 'இஞ்சின் அல்லது ஹைட்ராலிக் பாகங்களைத் தொடும் முன் PTO-வை நிறுத்தி டிராக்டரை ஆஃப் செய்யவும்.',
            confidence: 85,
            followups: [
              'ரோட்டாவேட்டர் முழு செட் L-பிளேடு விலை ₹ எவ்வளவு?',
              'புகை அதிகமாக வந்தால் என்ன காரணம்?',
              'டிராக்டர் ஹைட்ராலிக் ஆயில் மாற்றும் நேரம் எப்போது?',
            ],
          }
        : {
            answer: `Machinery photo "${attachment.name}" received. Worn rotavator blades, oil-seal leaks, or clogged cooling/air paths quickly increase diesel burn by 15–20% and risk gearbox damage.`,
            steps: [
              'Check blade edge thickness—if worn >30% or bent, replace balanced sets to protect PTO bearings.',
              'Inspect hydraulic quick-couplers, side gear seals, and sump bolts for weeping oil.',
              'Clean radiator fins, fan belt tension, and air pre-cleaner before continuing field work.',
              'Tip: Add ANTHROPIC_API_KEY in server env to enable detailed pixel-by-pixel Claude Vision diagnosis.',
            ],
            cost: '₹1,200 – ₹4,500 depending on seal/blade replacement',
            warning: 'Always disengage PTO, lower implement to ground, and shut off the engine before inspecting blades or belts.',
            confidence: 85,
            followups: [
              'Cost of full 42-blade Rotavator L-blade set ₹?',
              'Why is my tractor emitting black smoke under load?',
              'Best gear oil grade for rotavator gearbox?',
            ],
          };
    }

    return isTa
      ? {
          answer: `"${attachment.name}" புகைப்படம் பெறப்பட்டது! உங்கள் வயல், மண், பயிர் அல்லது டிராக்டர் தொடர்பான துல்லியமான ஆலோசனைக்கு இந்த படத்தில் என்ன பார்க்க வேண்டும் என்பதை ஒரு வரியில் குறிப்பிடுங்கள்.`,
          steps: [
            'மண் படம் எனில் ஈரப்பதத்தில் உருண்டை பிடித்து உதிரும் பதத்தில் உழவு செய்யவும்.',
            'பயிர் படம் எனில் இலை நிற மாற்றம் அல்லது பூச்சி உள்ளதா என குறிப்பிடவும்.',
            'முழு AI புகைப்பட பார்வை பகுப்பாய்வுக்கு Vercel / Backend-ல் ANTHROPIC_API_KEY சேர்க்கவும்.',
          ],
          cost: '₹850 – ₹1,500 / ஏக்கர் (பொது உழவு / பராமரிப்பு)',
          warning: 'மருந்து தெளிப்பு மற்றும் உர அளவுகளை உள்ளூர் வேளாண் அதிகாரியிடம் உறுதிப்படுத்தவும்.',
          confidence: 80,
          followups: [
            'இந்த நிலத்திற்கு சிறந்த உழவு மற்றும் வாடகை ₹ என்ன?',
            'டிராக்டர் டீசல் செலவை குறைப்பது எப்படி?',
            'பயிர் மஞ்சள் நிறத்தை சரிசெய்வது எப்படி?',
          ],
        }
      : {
          answer: `Photo "${attachment.name}" uploaded! For the best recommendation, briefly mention whether this shows a crop issue, soil sample, tractor part, or field receipt (or enable ANTHROPIC_API_KEY for full Claude Vision inspection).`,
          steps: [
            'If checking soil moisture: squeeze a handful—plough only when it crumbles without sticking.',
            'If checking a crop leaf: inspect under-leaves for pests and verify field drainage.',
            'If checking tractor/implement parts: verify blade bolts, gear oil level, and coolant before duty.',
          ],
          cost: '₹850 – ₹1,500 / acre typical field guidance',
          warning: 'Verify any chemical sprays or dosages with your local agriculture officer before application.',
          confidence: 80,
          followups: [
            'This is a crop leaf problem—what should I check?',
            'This is wet soil—can I run a Rotavator now?',
            'What ₹/hr tractor rate applies for this work?',
          ],
        };
  }

  // 3. PDF Document Fallback
  return isTa
    ? {
        answer: `"${attachment.name}" PDF ஆவணம் பெறப்பட்டது. மண் வள அட்டை, உழவு பில் அல்லது டிராக்டர் சர்வீஸ் கையேடு குறித்த உங்களின் குறிப்பிட்ட கேள்வியையும் கீழே கேட்கலாம்.`,
        steps: [
          'மண் பரிசோதனை PDF எனில் pH மற்றும் NPK அளவுகளை உரத் திட்டத்திற்கு பயன்படுத்துங்கள்.',
          'பில்/கணக்கு PDF எனில் மணி நேரத்திற்கு ₹850–₹1,400 வருவாய் மற்றும் 3.6–4.0 L/hr டீசல் இலக்கை ஒப்பிடுங்கள்.',
          'PDF ஆவணத்தை முழுமையாக படிக்க ANTHROPIC_API_KEY சேர்க்கவும்.',
        ],
        cost: '₹0 (ஆவண ஆலோசனை)',
        warning: 'ஆவணத்தில் உள்ள இரசாயன அளவுகளை உள்ளூர் வேளாண் அதிகாரியிடம் சரிபார்க்கவும்.',
        confidence: 82,
        followups: [
          'மண் வள அட்டை அடிப்படையில் அடியுரம் எப்படி இட வேண்டும்?',
          'டீசல் கணக்கை குறைப்பது எப்படி?',
          'டிராக்டர் 250 மணி நேர சர்வீஸ் செலவு ₹ எவ்வளவு?',
        ],
      }
    : {
        answer: `PDF document "${attachment.name}" attached! Share any key numbers (like soil pH/NPK or tractor hours) or set ANTHROPIC_API_KEY for full automatic Claude PDF reading.`,
        steps: [
          'If this is a Soil Health Card PDF: check pH (ideal 6.5–7.5) and balance organic manure before tillage.',
          'If this is a tractor service or billing PDF: compare fuel burn against the 3.6–4.0 L/hr fleet target.',
          'Save important field targets directly with "+ Work notes".',
        ],
        cost: '₹0 (Document Advisory)',
        warning: 'Always verify printed fertilizer/chemical recommendations with your local agriculture officer.',
        confidence: 82,
        followups: [
          'How do I interpret low Nitrogen & Phosphorus?',
          'Target ₹/hour billing rate for 45 HP tractor?',
          'Recommended 250-hour tractor maintenance checklist?',
        ],
      };
}

function buildSmartAgriReply(question: string, language: 'en' | 'ta'): StructuredAiReply {
  const q = question.toLowerCase().trim();
  const hasTamilChars = /[\u0B80-\u0BFF]/.test(question);
  const isTa = language === 'ta' || hasTamilChars;

  // 1. Friendly Greetings
  const isGreeting = /^(hi+|hii+|hello+|hey+|vanakkam|namaste|good\s*(morning|afternoon|evening)|வணக்கம்|ஹலோ|ஹாய்)[\s!?.]*$/i.test(
    q
  );
  if (isGreeting) {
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

  // 2. Clear Off-Topic Refusal Check (only refuse if clearly unrelated & zero agri terms)
  const agriKeywords =
    /(farm|agri|tractor|crop|soil|paddy|rice|sugarcane|groundnut|cotton|turmeric|maize|corn|wheat|banana|coconut|tomato|onion|chilli|millet|diesel|fuel|rpm|gear|plough|plow|rotavator|cultivator|disc|harvester|leveller|tine|blade|acre|cent|bill|rate|rent|harvest|sow|seed|fertilizer|urea|dap|potash|pesticide|spray|weed|irriga|water|rain|weather|monsoon|tyre|tire|engine|oil|coolant|radiator|pto|hydraulic|service|driver|farmer|field|land|yield|compost|manure|உழவு|டிராக்டர்|பயிர்|மண்|நெல்|கரும்பு|டீசல்|வாடகை|கலப்பை|உரம்|தண்ணீர்|மழை|வயல்|ஏக்கர்|விதை)/i;
  const clearlyOffTopic =
    /(movie|film|cricket|football|hero|actress|song|lyrics|bitcoin|crypto|coding|python|java|javascript|poem|story|joke|love letter|politics|election|netflix|pubg|free fire|recipe|biryani)/i;

  if (clearlyOffTopic.test(q) && !agriKeywords.test(q)) {
    return isTa
      ? {
          answer:
            'மன்னிக்கவும், நான் விவசாயம், டிராக்டர், கலப்பை, டீசல், பயிர், மண், விவசாய வானிலை மற்றும் வாடகை கட்டணம் தொடர்பான கேள்விகளுக்கு மட்டுமே பதிலளிப்பேன்.',
          steps: [],
          cost: '₹0',
          warning: 'விவசாயம் மற்றும் டிராக்டர் சார்ந்த கேள்விகளை மட்டும் கேளுங்கள்.',
          confidence: 99,
          followups: [
            'நெல் சாகுபடிக்கு சிறந்த உழவு முறை என்ன?',
            'டிராக்டர் டீசல் செலவை குறைப்பது எப்படி?',
            'ரோட்டாவேட்டர் வாடகை கட்டணம் எவ்வளவு?',
          ],
        }
      : {
          answer:
            'I am your Agri-App farm & tractor advisor, so I can only answer questions about farming, tractors, implements, diesel, crops, soil, farm weather, and billing rates.',
          steps: [],
          cost: '₹0',
          warning: 'Please ask a question related to farming, crops, tractors, or field billing.',
          confidence: 99,
          followups: [
            'How to save 15% diesel while ploughing?',
            'Recommended ₹/hr rate for 9-tine cultivator?',
            'Best soil moisture before rotavator puddling?',
          ],
        };
  }

  // 3. Diesel / Fuel / RPM / Gear
  if (/(diesel|fuel|mileage|rpm|gear|consumption|டீசல்|மைலேஜ்|கியர்)/i.test(q)) {
    return isTa
      ? {
          answer:
            '45–50 HP டிராக்டரில் 1,600–1,750 RPM-ல் 2nd Low அல்லது 3rd Low கியரில் இயக்கினால் மணிக்கு 3.6–4.0 லிட்டர் டீசலில் அதிகபட்ச உழவு திறன் கிடைக்கும்.',
          steps: [
            'உழவுக்கு ஏற்ற 1,600–1,750 RPM அளவை நிலைநிறுத்தவும் (அதிகபட்சம் 2,000+ RPM தவிர்க்கவும்).',
            'வயல் திருப்பங்களில் 800 RPM-க்கு குறைத்து தேவையற்ற டீசல் வீணாவதைத் தடுக்கவும்.',
            'தினமும் ஏர் கிளீனர் மற்றும் டீசல் வாட்டர் செப்பரேட்டரை சுத்தம் செய்யவும்.',
            'கடினமான கரிசல் மண்ணில் மழுங்கிய பிளேடுகளை மாற்றவும்.',
          ],
          cost: '₹340 – ₹390 / மணி (3.6 – 4.1 L/hr)',
          warning: 'மண் மிகவும் வறண்டு அல்லது சேற்றில் வழுக்கும் போது குறைந்த கியர் மட்டுமே பயன்படுத்தவும்; கிளட்ச் மீது கால் வைக்காதீர்கள்.',
          confidence: 93,
          followups: [
            'மணிக்கு ₹ எவ்வளவு வாடகை நிர்ணயிக்கலாம்?',
            'ரோட்டாவேட்டர் பிளேடு எப்போது மாற்ற வேண்டும்?',
            'டயர் காற்று அழுத்தம் (PSI) எவ்வளவு இருக்க வேண்டும்?',
          ],
        }
      : {
          answer:
            'Run a 45–50 HP tractor between 1,600–1,750 RPM in 2nd or 3rd Low gear to hold diesel burn around 3.6–4.0 L/hr and cut fuel waste by ~12–15%.',
          steps: [
            'Lock hand throttle around 1,650 RPM for steady PTO torque instead of revving above 2,000 RPM.',
            'Drop to 800 RPM idle during headland turns and lift the implement cleanly.',
            'Clean the dry/oil-bath air filter daily—dusty filters add 0.5 L/hr fuel loss.',
            'Keep rear tyres around 15–16 PSI in field work to minimize wheel slip.',
          ],
          cost: '₹340 – ₹395 / hour (3.6 – 4.1 L diesel)',
          warning: 'Never rest your foot on the clutch pedal during tillage and avoid forcing deep depth in dry hardpan clay.',
          confidence: 94,
          followups: [
            'What hourly rate ₹ should I charge with this fuel burn?',
            'Best PTO RPM for 6-feet Rotavator?',
            'How to check diesel injector wear early?',
          ],
        };
  }

  // 4. Billing Rates / Rent / Charges
  if (/(rate|bill|charge|price|cost|rent|acre|hour|waadai|வாடகை|பில்|ரேட்|ஏக்கர்|மணி)/i.test(q)) {
    return isTa
      ? {
          answer:
            'டீசல் விலையைப் பொறுத்து ரோட்டாவேட்டருக்கு ₹900–₹1,100/மணி (ஏக்கருக்கு ₹1,400–₹1,700) மற்றும் ஸ்பிரிங் கலப்பைக்கு ₹800–₹950/மணி வசூலிப்பது லாபகரமானது.',
          steps: [
            'ஸ்பிரிங் கலப்பை (5/9/13 கொழு): ₹800 – ₹950 / மணி (ஏக்கருக்கு ₹900 – ₹1,200).',
            'ரோட்டாவேட்டர்: ₹900 – ₹1,100 / மணி (சேற்று உழவுக்கு ₹1,400 – ₹1,700 / ஏக்கர்).',
            'டிஸ்க் கலப்பை / லேசர் லெவலர்: ₹950 – ₹1,300 / மணி.',
            'அறுவடை இயந்திரம் (Harvester): ₹1,800 – ₹2,400 / மணி.',
          ],
          cost: '₹850 – ₹1,400 / மணி (நிகர லாபம் ~45%)',
          warning: 'சேற்று வயல் அல்லது தொலைதூர பயணத்திற்கு கூடுதல் டீசல் செலவை முன்பே விவசாயியிடம் தெளிவாக பேசவும்.',
          confidence: 92,
          followups: [
            'ஒரு ஏக்கர் உழவுக்கு எவ்வளவு டீசல் செலவாகும்?',
            'ஓட்டுநருக்கு மணிக்கு அல்லது நாளுக்கு எவ்வளவு கூலி?',
            'கரிசல் மண்ணில் எத்தனை மணி நேரம் ஆகும்?',
          ],
        }
      : {
          answer:
            'Standard profitable tractor rates in India are ₹900–₹1,100/hr for Rotavator, ₹850–₹950/hr for Spring Cultivator, ₹950–₹1,150/hr for Disc Plough, and ₹1,800–₹2,400/hr for Harvester.',
          steps: [
            'Rotavator dry/wet puddling: ₹900–₹1,100/hr or ₹1,400–₹1,700/acre.',
            '9-Spring Cultivator: ₹850–₹950/hr (around 45–60 mins per acre per pass).',
            'Disc Cultivator / Subsoiler: ₹950–₹1,150/hr due to higher draft load.',
            'Laser Land Leveller: ₹1,100–₹1,300/hr; Combine Harvester: ₹1,800–₹2,400/hr.',
          ],
          cost: '₹850 – ₹1,400 / hour typical billing range',
          warning: 'Include transport distance (>5 km) or heavy wet-mud recovery charges clearly in the digital bill before starting.',
          confidence: 93,
          followups: [
            'How much driver wage should I pay per hour?',
            'How to calculate net profit after diesel & wear?',
            'Rate adjustment for hard dry black soil?',
          ],
        };
  }

  // 5. Rotavator / Wet Paddy / Puddling
  if (/(rotavator|puddling|cage wheel|blade|paddy|rice|ரோட்டாவேட்டர்|நெல்|சேறு)/i.test(q)) {
    return isTa
      ? {
          answer:
            'நெல் வயல் சேற்று உழவுக்கு (Puddling) 540 PTO RPM-ல் 4–6 அங்குல ஆழத்தில் 2 முறை ரோட்டாவேட்டர் ஓட்டினால் சமமான சேறும் சிறந்த நாற்று வளர்ச்சியும் கிடைக்கும்.',
          steps: [
            'முதல் சுற்று 2–3 அங்குல ஆழத்திலும், 2–3 நாட்கள் கழித்து இரண்டாவது சுற்று 5 அங்குல ஆழத்திலும் உழவு செய்யவும்.',
            'சேற்றில் வழுக்காமல் இருக்க கேஜ் வீல் (Cage Wheel) மற்றும் சரியான ஹைட்ராலிக் பொசிஷன் செட் செய்யவும்.',
            'வேலை தொடங்கும் முன் ரோட்டாவேட்டர் கியர்பாக்ஸ் (EP-140) மற்றும் சைடு கியர் ஆயில் அளவை சரிபார்க்கவும்.',
            'கழனி முடிந்ததும் சென்டர் ஹப் மற்றும் ஆயில் சீல்களை கழுவி சுத்தம் செய்யவும்.',
          ],
          cost: '₹1,400 – ₹1,750 / ஏக்கர் (₹950 – ₹1,050 / மணி)',
          warning: 'PTO இயங்கும் போது பின்புறம் யாரும் நிற்க அனுமதிக்காதீர்கள்; பிளேடு போல்ட் தளர்ந்தால் உடனே நிறுத்தவும்.',
          confidence: 92,
          followups: [
            'ஒரு ஏக்கர் நெல் சேற்று உழவுக்கு எவ்வளவு நேரம் ஆகும்?',
            'L-பிளேடு vs J-பிளேடு எது சிறந்தது?',
            'கியர்பாக்ஸ் ஆயில் எத்தனை மணிக்கு மாற்ற வேண்டும்?',
          ],
        }
      : {
          answer:
            'For Paddy field prep and puddling with a Rotavator, run at 540 PTO RPM (1,650–1,800 engine RPM) at 4–6 inches depth in 2 passes for smooth leveling and low clods.',
          steps: [
            'Flood the field 24–48 hours prior so standing water sits evenly at 2–3 inches.',
            'Take pass 1 in 2nd Low gear for initial mixing, then pass 2 crosswise for fine puddling.',
            'Check rotavator center gearbox (EP-90/140) and side gear oil seals before entering wet mud.',
            'Clean mud and paddy straw wrapped around the rotor shaft immediately after work.',
          ],
          cost: '₹1,400 – ₹1,700 / acre (or ₹950 – ₹1,050 / hr)',
          warning: 'Keep all bystanders away from the rotating PTO shaft and inspect L-blade bolts before every shift.',
          confidence: 93,
          followups: [
            'L-type vs J-type blades for wet paddy?',
            'How long does 1 acre take with a 6ft rotavator?',
            'Best cage wheel tyre setup for deep clay?',
          ],
        };
  }

  // 6. Cultivator / Disc / Harvester / Other Crops (Sugarcane, Groundnut, Cotton, Turmeric, Maize)
  if (/(sugarcane|groundnut|cotton|turmeric|maize|cultivator|disc|harvester|leveller|soil|red|black|clay|sandy|கரும்பு|நிலக்கடலை|பருத்தி|மஞ்சள்|மக்கா|கலப்பை|மண்)/i.test(q)) {
    return isTa
      ? {
          answer:
            'பயிர் சாகுபடிக்கு முன் மண்ணில் 40–50% ஈரப்பதம் இருக்கும் போது முதலில் டிஸ்க்/ஸ்பிரிங் கலப்பையால் ஆழ உழவு செய்து, பின்னர் ரோட்டாவேட்டர் மூலம் மண்ணை பொலபொலப்பாக்கவும்.',
          steps: [
            'கரும்பு, மஞ்சள், பருத்தி போன்ற ஆழ வேர் பயிர்களுக்கு முதலில் 9/13 கொழு கலப்பை அல்லது டிஸ்க் மூலம் 7–9 அங்குலம் உழவு செய்யவும்.',
            'மண் கட்டிகளை உடைக்க 2–3 நாட்கள் வெயிலில் காயவைத்து பின்னர் ரோட்டாவேட்டர் ஓட்டவும்.',
            'கரிசல் மண்ணில் அதிக ஈரத்தில் உழுதால் கட்டி விழும்; சரியான பதத்தில் மட்டும் உழுவு செய்யவும்.',
            'நிலம் சமன் செய்ய லேசர் லெவலர் பயன்படுத்தினால் 25% பாசன நீர் சேமிக்கலாம்.',
          ],
          cost: '₹1,800 – ₹2,600 / ஏக்கர் (முழு நிலத் தயாரிப்பு)',
          warning: 'மிக அதிக ஈரத்தில் கனரக டிராக்டர் ஓட்டினால் மண் இறுகி (Compaction) வேர் வளர்ச்சி பாதிக்கும்.',
          confidence: 90,
          followups: [
            'இந்த பயிருக்கு ஏற்ற சால் இடைவெளி எவ்வளவு?',
            '9 கொழு vs 13 கொழு கலப்பை எது சிறந்தது?',
            'அடிஉரம் போடும் முறை என்ன?',
          ],
        }
      : {
          answer:
            'For strong crop root establishment (Sugarcane, Cotton, Groundnut, Turmeric, Maize), do primary tillage 7–9 inches deep with a Disc or Spring Cultivator at optimum moisture, followed by 1–2 finishing passes.',
          steps: [
            'Check field moisture: soil should crumble when pressed by hand, not stick to tyres.',
            'Run 1–2 deep cultivator/disc passes crosswise to break subsoil compaction.',
            'Allow 2–3 days of sun exposure to control soil pests and weeds naturally.',
            'Finish with a Rotavator or Laser Leveller before ridge/furrow forming or sowing.',
          ],
          cost: '₹1,800 – ₹2,800 / acre for complete land prep',
          warning: 'Avoid cultivating black or clay soil when too wet—heavy tyre compaction reduces drainage and crop yield.',
          confidence: 91,
          followups: [
            'Should I use 9-tine or 13-tine cultivator for hard soil?',
            'Best time for basal fertilizer before ridging?',
            'How many acres per day with this setup?',
          ],
        };
  }

  // 7. Maintenance / Oil / Radiator / Overheating / Service
  if (/(oil|service|heat|coolant|radiator|brake|clutch|battery|tyre|tire|maintenance|ஆயில்|சர்வீஸ்|இஞ்சின்|டயர்)/i.test(q)) {
    return isTa
      ? {
          answer:
            'டிராக்டரை ஒவ்வொரு 250–300 மணி நேரத்திற்கும் 15W-40 இஞ்சின் ஆயில் மற்றும் ஃபில்டர் மாற்றினால் இஞ்சின் ஆயுள் கூடும் மற்றும் டீசல் சிக்கனம் கிடைக்கும்.',
          steps: [
            'தினமும் காலை ரேடியேட்டர் கூலண்ட் அளவு மற்றும் நெட் தூசி சுத்தம் செய்யவும்.',
            '250–300 மணிக்கு இஞ்சின் ஆயில் (15W-40) மற்றும் டீசல் ஃபில்டர்கள் மாற்றவும்.',
            '600–800 மணிக்கு ஹைட்ராலிக்/டிரான்ஸ்மிஷன் ஆயில் மற்றும் ஸ்ட்ரைனர் சுத்தம் செய்யவும்.',
            'முன் சக்கரம் 28–32 PSI, பின் சக்கரம் 14–18 PSI காற்று அழுத்தம் பராமரிக்கவும்.',
          ],
          cost: '₹2,800 – ₹4,500 / 250 மணி நேர சர்வீஸ்',
          warning: 'இஞ்சின் சூடாக இருக்கும் போது ரேடியேட்டர் மூடியை ஒருபோதும் திறக்காதீர்கள்—ஆவி வெந்துவிடும் அபாயம் உள்ளது.',
          confidence: 94,
          followups: [
            'டிராக்டர் சூடாவதைத் தடுப்பது எப்படி?',
            'ஹைட்ராலிக் லிஃப்ட் மெதுவாக இருந்தால் என்ன செய்ய வேண்டும்?',
            'கிளட்ச் ஃப்ரீ ப்ளே எவ்வளவு இருக்க வேண்டும்?',
          ],
        }
      : {
          answer:
            'Service engine oil (15W-40) and diesel filters every 250–300 working hours, and clean radiator chaff daily to prevent overheating and premature injector wear.',
          steps: [
            'Check engine oil dipstick and radiator coolant reservoir every morning before cranking.',
            'Blow dust/straw out of the radiator screen and air pre-cleaner every 8-hour shift.',
            'Replace engine oil + primary/secondary fuel filters at 250–300 hours.',
            'Clean hydraulic oil strainer and verify front (28–32 PSI) & rear (14–18 PSI) tyre pressure.',
          ],
          cost: '₹2,800 – ₹4,500 per 250-hour scheduled service',
          warning: 'Never open a hot radiator cap while the engine is steaming—let it cool completely first to avoid severe burns.',
          confidence: 95,
          followups: [
            'Why is tractor overheating during heavy rotavator work?',
            'Signs that diesel injectors need calibration?',
            'Recommended gear oil grade for PTO & rear axle?',
          ],
        };
  }

  // 8. Weather / Rain / Spray / Fertilizer / Seeds / General Farming Catch-All
  return isTa
    ? {
        answer:
          'உங்கள் விவசாயப் பணிக்கு மண்ணின் ஈரப்பதத்தை சரிபார்த்து, சரியான கருவி மற்றும் 1,650 RPM டிராக்டர் வேகத்தை தேர்வு செய்தால் குறைந்த டீசலில் அதிக விளைச்சல் பெறலாம்.',
        steps: [
          'மழை அல்லது பாசனத்திற்கு பிறகு மண் சரியான பதத்தில் (stick ஆகாமல் உதிரும் நிலை) உள்ளதா என பார்க்கவும்.',
          'மண்ணிற்கு ஏற்ற கலப்பை/ரோட்டாவேட்டர் ஆழத்தை (4–7 அங்குலம்) அமைக்கவும்.',
          'மருந்து தெளிப்பு மற்றும் உரமிடுதலை காலை அல்லது மாலை காற்றில்லாத நேரத்தில் செய்யவும்.',
          'வேலை முடிந்ததும் Agri-App பில்லிங் டைமர் மூலம் நேரத்தையும் செலவையும் பதிவு செய்யவும்.',
        ],
        cost: '₹850 – ₹1,500 / ஏக்கர் (பணி வகையைப் பொறுத்து)',
        warning: 'உரம் மற்றும் பூச்சிக்கொல்லி மருந்துகளின் சரியான அளவை உங்கள் உள்ளூர் வேளாண் அதிகாரியிடம் கேட்டு உறுதிப்படுத்தவும்.',
        confidence: 86,
        followups: [
          'நெல் மற்றும் கரும்புக்கு சிறந்த உழவு ஆழம் என்ன?',
          'மணிக்கு ₹ எவ்வளவு வாடகை நிர்ணயிக்கலாம்?',
          'டீசல் செலவை 15% குறைப்பது எப்படி?',
        ],
      }
    : {
        answer:
          'Plan your field work when soil moisture is friable (neither bone-dry nor sticky mud), match the implement depth to the crop, and run your tractor in the 1,600–1,750 RPM efficiency band.',
        steps: [
          'Verify soil readiness first by squeezing a handful—it should break apart cleanly without forming wet mud balls.',
          'Set hydraulic draft/depth control smoothly (4–6 inches for finishing, 7–9 inches for primary breaking).',
          'For spraying or top-dressing fertilizer, work early morning or late afternoon when wind is calm.',
          'Log tractor hours and diesel notes directly in Agri-App for accurate farmer invoicing.',
        ],
        cost: '₹850 – ₹1,600 / acre depending on pass & implement',
        warning: 'Always confirm exact chemical/fertilizer dosages and rain-washout safety with your local agriculture officer.',
        confidence: 87,
        followups: [
          'Best ₹/hour billing rate for this field job?',
          'How to reduce tractor diesel burn per acre?',
          'What gear and RPM should the driver maintain?',
        ],
      };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const {
      question = '',
      crop = 'Paddy',
      soil = 'Red',
      implement = 'Rotavator',
      language = 'en',
      history = [],
      attachment = null,
    } = (body || {}) as {
      question?: string;
      crop?: string;
      soil?: string;
      implement?: string;
      language?: 'en' | 'ta';
      history?: any[];
      attachment?: IncomingAttachment | null;
    };

    const hasAttachment = Boolean(attachment && (attachment.dataUrl || attachment.textContent));
    if ((!question || typeof question !== 'string' || !question.trim()) && !hasAttachment) {
      return NextResponse.json(
        { success: false, message: 'Please enter a question or upload a photo/file.' },
        { status: 400 }
      );
    }

    const cleanQuestion = (question && typeof question === 'string' && question.trim()
      ? question.trim()
      : hasAttachment
      ? `Analyze this uploaded ${attachment?.kind === 'image' ? 'photo' : 'file'} (${attachment?.name}) and provide practical farming/tractor advice.`
      : ''
    ).slice(0, 800);

    const cleanLang: 'en' | 'ta' = language === 'ta' ? 'ta' : 'en';
    const apiKey = process.env.ANTHROPIC_API_KEY;

    // 1. If ANTHROPIC_API_KEY is configured, call Claude claude-sonnet-4-6 (with Vision / PDF / Text support)
    if (apiKey) {
      try {
        const safeHistory = Array.isArray(history)
          ? history
              .slice(-4)
              .filter(
                (m: any) =>
                  m &&
                  (m.role === 'user' || m.role === 'assistant') &&
                  typeof m.content === 'string' &&
                  m.content.trim()
              )
              .map((m: any) => ({
                role: m.role as 'user' | 'assistant',
                content: m.content.trim().slice(0, 800),
              }))
          : [];

        const messages: { role: 'user' | 'assistant'; content: any }[] = [];
        for (const msg of safeHistory) {
          if (messages.length === 0 && msg.role !== 'user') continue;
          if (messages.length > 0 && messages[messages.length - 1].role === msg.role) {
            messages[messages.length - 1].content += `\n${msg.content}`;
          } else {
            messages.push(msg);
          }
        }

        const langInstruction =
          cleanLang === 'ta'
            ? 'Tamil (தமிழ்) in simple clear farmer language'
            : 'English in simple clear farmer language';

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

        const userContentBlocks: any[] = [];
        if (attachment?.kind === 'image' && attachment.dataUrl) {
          const parsedImg = extractBase64Parts(attachment.dataUrl);
          if (parsedImg && ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(parsedImg.mediaType)) {
            userContentBlocks.push({
              type: 'image',
              source: {
                type: 'base64',
                media_type: parsedImg.mediaType,
                data: parsedImg.data,
              },
            });
          }
        } else if (attachment?.kind === 'pdf' && attachment.dataUrl) {
          const parsedPdf = extractBase64Parts(attachment.dataUrl);
          if (parsedPdf) {
            userContentBlocks.push({
              type: 'document',
              source: {
                type: 'base64',
                media_type: 'application/pdf',
                data: parsedPdf.data,
              },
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
          const payload = await anthropicRes.json();
          const textBlock = Array.isArray(payload?.content)
            ? payload.content.find((b: any) => b.type === 'text')
            : null;
          if (textBlock?.text) {
            const structuredReply = parseClaudeJson(textBlock.text);
            return NextResponse.json({
              success: true,
              chatId: `chat_${Date.now()}`,
              reply: structuredReply,
              source: 'claude-sonnet-4-6',
              createdAt: new Date().toISOString(),
            });
          }
        }
      } catch (claudeErr) {
        console.warn('Claude API fallback triggered:', claudeErr);
      }
    }

    // 2. Smart built-in Indian Agri & Tractor Knowledge Engine (with attachment analysis!)
    const reply = hasAttachment && attachment
      ? buildSmartAttachmentReply(attachment, cleanQuestion, cleanLang)
      : buildSmartAgriReply(cleanQuestion, cleanLang);
    return NextResponse.json({
      success: true,
      chatId: `chat_${Date.now()}`,
      reply,
      source: 'agri-expert-engine',
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Next.js /api/ai-chat error:', err);
    return NextResponse.json(
      { success: false, message: 'Temporary error processing your farm question. Please retry.' },
      { status: 500 }
    );
  }
}
