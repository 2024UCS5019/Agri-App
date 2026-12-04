package com.agriapp.fleet.util;

import java.util.HashMap;
import java.util.Map;

/**
 * Lightweight multi-language helper (English, Tamil, Telugu, Kannada)
 * for pure offline Android navigation labels and core headings.
 */
public class AppLang {

    private static final Map<String, String[]> LABELS = new HashMap<>();

    static {
        // Order: { en, ta, te, kn }
        LABELS.put("nav_new_bill", new String[]{"New Bill", "புதிய பில்", "కొత్త బిల్లు", "ಹೊಸ ಬಿಲ್"});
        LABELS.put("nav_manual_bill", new String[]{"Manual Bill", "கைமுறை பில்", "మాన్యువల్ బిల్లు", "ಮ್ಯಾನುಯಲ್ ಬಿಲ್"});
        LABELS.put("nav_work_history", new String[]{"Work History", "வேலை வரலாறு", "పని చరిత్ర", "ಕೆಲಸದ ಇತಿಹಾಸ"});
        LABELS.put("nav_analytics", new String[]{"Analytics & Charts", "பகுப்பாய்வு", "విశ్లేషణ & చార్ట్‌లు", "ವಿಶ್ಲೇಷಣೆ ಮತ್ತು ಚಾರ್ಟ್"});
        LABELS.put("nav_profile_fleet", new String[]{"Profile & Fleet", "சுயவிவரம் & டிராக்டர்", "ప్రొఫైల్ & ఫ్లీట్", "ಪ್ರೊಫೈಲ್ ಮತ್ತು ಫ್ಲೀಟ್"});
        LABELS.put("nav_manage_drivers", new String[]{"Manage Drivers", "ஓட்டுநர்கள்", "డ్రైవర్లను నిర్వహించు", "ಚಾಲಕರ ನಿರ್ವಹಣೆ"});
        LABELS.put("nav_ai_chat", new String[]{"AI Chat", "AI ஆலோசகர்", "AI చాట్", "AI ಚಾಟ್"});
        LABELS.put("nav_owner_ai_hub", new String[]{"Owner AI Hub", "உரிமையாளர் AI மையம்", "ఓనర్ AI హబ్", "ಮಾಲೀಕರ AI ಹಬ್"});
        LABELS.put("nav_settings", new String[]{"Settings", "அமைப்புகள்", "సెట్టింగ్‌లు", "ಸೆಟ್ಟಿಂಗ್‌ಗಳು"});
        LABELS.put("login_title", new String[]{"Tractor Fleet Sign In", "டிராக்டர் உள்நுழைவு", "ట్రాక్టర్ ఫ్లీట్ సైన్ ఇన్", "ಟ್ರಾಕ್ಟರ್ ಫ್ಲೀಟ್ ಸೈನ್ ಇನ್"});
        LABELS.put("login_sub", new String[]{"Access your driver ledger & bills", "உங்கள் ஓட்டுநர் கணக்கு மற்றும் பில்கள்", "మీ డ్రైవర్ లెడ్జర్ & బిల్లులను చూడండి", "ನಿಮ್ಮ ಡ್ರೈವರ್ ಲೆಡ್ಜರ್ ಮತ್ತು ಬಿಲ್‌ಗಳು"});
        LABELS.put("register_title", new String[]{"Register Operator Profile", "புதிய கணக்கு பதிவு", "కొత్త ఆపరేటర్ నమోదు", "ಹೊಸ ಆಪರೇಟರ್ ನೋಂದಣಿ"});
        LABELS.put("register_sub", new String[]{"Join Agri-App Cloud Network", "அக்ரி-ஆப் நெட்வொர்க்கில் இணையுங்கள்", "అగ్రి-యాప్ క్లౌడ్ నెట్‌వర్క్‌లో చేరండి", "ಅಗ್ರಿ-ಆಪ್ ಕ್ಲೌಡ್ ನೆಟ್‌ವರ್ಕ್‌ಗೆ ಸೇರಿ"});
    }

    public static String t(String langCode, String key) {
        String[] entry = LABELS.get(key);
        if (entry == null) return key;
        if ("ta".equals(langCode)) return entry[1];
        if ("te".equals(langCode)) return entry[2];
        if ("kn".equals(langCode)) return entry[3];
        return entry[0];
    }

    public static String displayName(String langCode) {
        if ("ta".equals(langCode)) return "தமிழ்";
        if ("te".equals(langCode)) return "తెలుగు";
        if ("kn".equals(langCode)) return "ಕನ್ನಡ";
        return "English";
    }
}
