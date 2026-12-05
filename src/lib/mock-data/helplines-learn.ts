import type { LocalizedString } from "@/types/domain";

export interface HelplineContact {
  id: string;
  name: LocalizedString;
  number: string;
  scope: string;
  hours: string;
  verifiedAt: string;
  purpose: LocalizedString;
}

export interface GlossaryItem {
  id: string;
  term: LocalizedString;
  plainExplanation: LocalizedString;
  example: LocalizedString;
}

export interface LearnVideoGuide {
  id: string;
  title: LocalizedString;
  duration: string;
  category: "DOCUMENTS" | "FRAUD" | "APPLICATION" | "SCHEMES";
  summary: LocalizedString;
  transcriptSteps: LocalizedString[];
}

export const OFFICIAL_HELPLINES: HelplineContact[] = [
  {
    id: "hlp-kcc",
    name: {
      en: "Kisan Call Centre (National)",
      hi: "किसान कॉल सेंटर (राष्ट्रीय)",
      mr: "किसान कॉल सेंटर (राष्ट्रीय)",
    },
    number: "1800-180-1551",
    scope: "All India · Toll-free in 22 languages",
    hours: "6:00 AM – 10:00 PM (All 7 days)",
    verifiedAt: "2026-11-20",
    purpose: {
      en: "Crop advice, scheme information, and department office queries.",
      hi: "फसल सलाह, सरकारी योजनाओं की जानकारी और कृषि कार्यालय सहायता।",
      mr: "पीक सल्ला, सरकारी योजनांची माहिती आणि कृषी विभाग मार्गदर्शन.",
    },
  },
  {
    id: "hlp-pmkisan",
    name: {
      en: "PM-KISAN Central Helpline",
      hi: "पीएम-किसान केंद्रीय हेल्पलाइन",
      mr: "पीएम-किसान केंद्रीय हेल्पलाइन",
    },
    number: "155261 / 011-24300606",
    scope: "All India",
    hours: "Mon–Fri, 9:30 AM – 6:00 PM",
    verifiedAt: "2026-11-18",
    purpose: {
      en: "Installment status, Aadhaar e-KYC, and land seeding grievance queries.",
      hi: "किस्त स्थिति, आधार ई-केवाईसी और लैंड सीडिंग शिकायतें।",
      mr: "हप्ता स्थिती, आधार e-KYC आणि जमीन पडताळणी समस्या.",
    },
  },
  {
    id: "hlp-pmfby",
    name: {
      en: "PMFBY Crop Insurance Helpline",
      hi: "फसल बीमा (PMFBY) हेल्पलाइन",
      mr: "पीक विमा (PMFBY) हेल्पलाइन",
    },
    number: "14447",
    scope: "All India · Krishi Rakshak Portal",
    hours: "24x7 toll-free",
    verifiedAt: "2026-11-19",
    purpose: {
      en: "Report localized crop loss within 72 hours and check claim status.",
      hi: "72 घंटे के भीतर फसल नुकसान की सूचना और बीमा क्लेम जानकारी।",
      mr: "७२ तासांच्या आत पीक नुकसानीची तक्रार आणि विमा दाव्याची स्थिती.",
    },
  },
  {
    id: "hlp-mahadbt",
    name: {
      en: "Maharashtra Agriculture / MahaDBT Helpline",
      hi: "महाराष्ट्र कृषि / महाडीबीटी हेल्पलाइन",
      mr: "महाराष्ट्र कृषी / महाडीबीटी हेल्पलाइन",
    },
    number: "1800-233-4000",
    scope: "Maharashtra",
    hours: "Mon–Sat, 9:30 AM – 6:00 PM",
    verifiedAt: "2026-11-22",
    purpose: {
      en: "MahaDBT lottery selection, drip irrigation pre-sanction, and Namo Shetkari help.",
      hi: "महाडीबीटी लॉटरी चयन, ड्रिप सिंचाई पूर्व-स्वीकृति और नमो शेतकरी सहायता।",
      mr: "महाडीबीटी निवड यादी, ठिबक सिंचन पूर्वसंमती आणि नमो शेतकरी मदत.",
    },
  },
];

export const AGRICULTURE_GLOSSARY: GlossaryItem[] = [
  {
    id: "gl-712",
    term: {
      en: "7/12 Extract (Satbara) / Khasra-Khatauni",
      hi: "खसरा-खतौनी / 7/12 (सातबारा) उतारा",
      mr: "७/१२ उतारा (सातबारा)",
    },
    plainExplanation: {
      en: "A government revenue page that proves whose name is on the farm land, how big the plot is, and which crop was sown.",
      hi: "सरकारी राजस्व दस्तावेज़ जो बताता है कि ज़मीन किसके नाम पर है, रकबा कितना है और कौन-सी फसल बोई गई है।",
      mr: "महसूल विभागाचा असा उतारा जो जमिनीचा मालक कोण, क्षेत्रफळ किती आणि कोणते पीक घेतले आहे हे दर्शवतो.",
    },
    example: {
      en: "Needed for PM-KISAN, Namo Shetkari, Drip Irrigation, and Crop Insurance.",
      hi: "पीएम-किसान, सिंचाई और फसल बीमा के लिए आवश्यक।",
      mr: "पीएम-किसान, ठिबक सिंचन आणि पीक विम्यासाठी आवश्यक.",
    },
  },
  {
    id: "gl-dbt",
    term: {
      en: "DBT & NPCI Aadhaar Seeding",
      hi: "डीबीटी (DBT) और NPCI आधार सीडिंग",
      mr: "DBT आणि NPCI आधार संलग्नता",
    },
    plainExplanation: {
      en: "Direct Benefit Transfer sends subsidy money straight into the bank account linked on the NPCI mapper—not just any account where you submitted Aadhaar.",
      hi: "सरकारी पैसा सीधे उसी बैंक खाते में जाता है जो NPCI मैपर पर आधार से जुड़ा हो। केवल पासबुक से आधार जोड़ना काफी नहीं होता।",
      mr: "सरकारी अनुदानाचे पैसे फक्त NPCI मॅपरवर आधार जोडलेल्या बँक खात्यातच जमा होतात.",
    },
    example: {
      en: "Ask your bank clerk: 'Please check if my NPCI DBT mapper is active.'",
      hi: "बैंक में पूछें: 'कृपया जांचें कि मेरा NPCI DBT मैपर सक्रिय है या नहीं।'",
      mr: "बँकेत विचारा: 'माझे NPCI DBT मॅपिंग सुरू आहे का ते तपासा.'",
    },
  },
  {
    id: "gl-presanction",
    term: {
      en: "Pre-Sanction (Purva Sanmati)",
      hi: "पूर्व-स्वीकृति (Pre-Sanction)",
      mr: "पूर्वसंमती (Pre-Sanction)",
    },
    plainExplanation: {
      en: "Written permission from the Agriculture Officer BEFORE you buy drip pipes, tractors, or solar pumps. Buying earlier can cancel your subsidy.",
      hi: "ड्रिप पाइप, ट्रैक्टर या सोलर पंप खरीदने से पहले कृषि विभाग की लिखित अनुमति। पहले खरीदने पर सब्सिडी रद्द हो सकती है।",
      mr: "ठिबक संच, ट्रॅक्टर किंवा सोलर पंप खरेदी करण्यापूर्वी कृषी अधिकाऱ्यांची लेखी परवानगी.",
    },
    example: {
      en: "Wait for the MahaDBT selection SMS and Taluka Agriculture Officer letter before paying a dealer.",
      hi: "डीलर को भुगतान करने से पहले पोर्टल पर चयन संदेश और स्वीकृति पत्र की प्रतीक्षा करें।",
      mr: "विक्रेत्याला पैसे देण्यापूर्वी महाडीबीटी निवड संदेश व पूर्वसंमती पत्राची वाट पहा.",
    },
  },
  {
    id: "gl-csc",
    term: {
      en: "CSC (Common Service Centre) & KVK",
      hi: "सीएससी (जनसेवा केंद्र) और कृषि विज्ञान केंद्र (KVK)",
      mr: "CSC (आपले सरकार सेवा केंद्र) आणि कृषी विज्ञान केंद्र (KVK)",
    },
    plainExplanation: {
      en: "Local village/town centers that help upload forms on official portals for a small government-regulated fee. KVKs provide free technical training and soil advice.",
      hi: "गांव-कस्बे के केंद्र जो तय शुल्क पर सरकारी पोर्टल पर फॉर्म भरने में मदद करते हैं। KVK मुफ्त कृषि सलाह देते हैं।",
      mr: "गावातील सेवा केंद्र जिथे शासकीय शुल्कात अधिकृत अर्ज भरता येतात. KVK कडून मोफत शेती मार्गदर्शन मिळते.",
    },
    example: {
      en: "Always take a printed receipt with your application number when applying at a CSC.",
      hi: "CSC से आवेदन करने पर आवेदन संख्या वाली प्रिंटेड रसीद अवश्य लें।",
      mr: "CSC वरून अर्ज केल्यावर अर्जाचा क्रमांक असलेली पावती नक्की घ्या.",
    },
  },
];

export const LEARN_VIDEOS: LearnVideoGuide[] = [
  {
    id: "vid-712",
    title: {
      en: "How to check your 7/12 Extract & 8-A online before applying",
      hi: "आवेदन से पहले ऑनलाइन भूमि अभिलेख (7/12 और 8-A) कैसे जांचें",
      mr: "अर्ज करण्यापूर्वी ऑनलाइन ७/१२ आणि ८-अ उतारा कसा तपासावा",
    },
    duration: "3 min",
    category: "DOCUMENTS",
    summary: {
      en: "Step-by-step walkthrough to verify land area, owner spelling, and survey number without visiting multiple offices.",
      hi: "बिना दफ्तर के चक्कर लगाए खसरा क्षेत्रफल और नाम की वर्तनी जांचने का आसान तरीका।",
      mr: "तलाठी कार्यालयात न जाता क्षेत्रफळ आणि नावातील चुका तपासण्याची सोपी पद्धत.",
    },
    transcriptSteps: [
      {
        en: "1. Open your state Bhulekh portal (for Maharashtra: bhulekh.mahabhumi.gov.in).",
        hi: "1. अपने राज्य का भूलेख पोर्टल खोलें।",
        mr: "१. आपल्या राज्याचे महाभूलेख पोर्टल उघडा.",
      },
      {
        en: "2. Select District, Taluka, and Village, then enter Survey/Gat number.",
        hi: "2. जिला, तहसील और गांव चुनें, फिर खसरा/गट नंबर डालें।",
        mr: "२. जिल्हा, तालुका आणि गाव निवडून गट क्रमांक टाका.",
      },
      {
        en: "3. Check that your name matches your bank passbook before scanning.",
        hi: "3. जांच लें कि आपका नाम बैंक पासबुक से मेल खाता हो।",
        mr: "३. ७/१२ वरील नाव बँक पासबुकशी जुळते का ते तपासा.",
      },
    ],
  },
  {
    id: "vid-fraud",
    title: {
      en: "Spot Fake Scheme Websites & WhatsApp Subsidy Scams",
      hi: "नकली योजना वेबसाइट और व्हाट्सएप सब्सिडी धोखाधड़ी से कैसे बचें",
      mr: "बनावट योजना वेबसाइट आणि WhatsApp फसवणूक कशी ओळखावी",
    },
    duration: "2 min",
    category: "FRAUD",
    summary: {
      en: "Never pay an agent 'registration fee' via UPI or enter bank PINs. Real portals end in .gov.in or .nic.in.",
      hi: "किसी एजेंट को UPI से 'पंजीकरण शुल्क' न दें। असली पोर्टल .gov.in या .nic.in पर खत्म होते हैं।",
      mr: "कोणत्याही एजंटला UPI वरून नोंदणी शुल्क देऊ नका. अधिकृत वेबसाइट .gov.in किंवा .nic.in असतात.",
    },
    transcriptSteps: [
      {
        en: "1. Look at the website address bar: genuine portals use .gov.in or .nic.in.",
        hi: "1. वेबसाइट का पता देखें: असली वेबसाइट .gov.in या .nic.in होती है।",
        mr: "१. वेबसाइटचा पत्ता तपासा: खऱ्या सरकारी वेबसाइट .gov.in किंवा .nic.in असतात.",
      },
      {
        en: "2. No government agriculture subsidy asks for an advance UPI transfer to unlock money.",
        hi: "2. कोई भी सरकारी योजना पैसा पाने के लिए पहले UPI भुगतान नहीं मांगती।",
        mr: "२. कोणतीही सरकारी योजना अनुदान देण्यासाठी आधी UPI पैसे मागत नाही.",
      },
    ],
  },
  {
    id: "vid-npci",
    title: {
      en: "Why PM-KISAN or Subsidy fails: Fixing NPCI Aadhaar Seeding",
      hi: "पीएम-किसान किस्त क्यों रुकती है: NPCI आधार सीडिंग कैसे ठीक करें",
      mr: "अनुदान का अडकते? बँकेत NPCI आधार मॅपिंग कसे तपासावे",
    },
    duration: "4 min",
    category: "APPLICATION",
    summary: {
      en: "Understand the difference between linking Aadhaar at ATM vs activating NPCI DBT mapper at the bank counter.",
      hi: "एटीएम से आधार जोड़ने और बैंक में NPCI DBT सक्रिय करने के बीच का अंतर समझें।",
      mr: "सामान्य आधार लिंक आणि बँक काउंटरवरील NPCI DBT मॅपिंग यातील फरक समजून घ्या.",
    },
    transcriptSteps: [
      {
        en: "1. Visit your bank branch with original Aadhaar and passbook.",
        hi: "1. मूल आधार और पासबुक लेकर बैंक शाखा जाएं।",
        mr: "१. मूळ आधार कार्ड आणि पासबुक घेऊन बँकेत जा.",
      },
      {
        en: "2. Submit the NPCI Aadhaar Mapper Consent form for DBT.",
        hi: "2. DBT के लिए NPCI आधार मैपर सहमति फॉर्म जमा करें।",
        mr: "२. DBT साठी NPCI आधार मॅपर संमती फॉर्म जमा करा.",
      },
    ],
  },
];
