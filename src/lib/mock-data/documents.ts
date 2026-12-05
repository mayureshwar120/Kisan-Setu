import type { DocumentType } from "@/types/domain";

export const DOCUMENT_TYPES: DocumentType[] = [
  {
    id: "doc-land-712",
    slug: "land-record-7-12",
    name: {
      en: "7/12 Extract (Satbara) / Khasra-Khatauni",
      hi: "खसरा-खतौनी / 7/12 भूमि अभिलेख",
      mr: "७/१२ उतारा (सातबारा) / ८-अ खाते उतारा",
    },
    description: {
      en: "Official land ownership and cultivation extract showing survey number, area, and owner names.",
      hi: "आधिकारिक भूमि स्वामित्व और फसल विवरण पत्र जिसमें खसरा संख्या, क्षेत्रफल और मालिक का नाम होता है।",
      mr: "शेतजमिनीचा गट क्रमांक, क्षेत्रफळ आणि मालकी हक्क दर्शवणारा अधिकृत महसूल उतारा.",
    },
    whereToGet: {
      en: "Talathi / Patwari office, MahaBhulekh (bhulekh.mahabhumi.gov.in), or nearest CSC",
      hi: "पटवारी / लेखपाल कार्यालय, राज्य भूलेख पोर्टल, या नजदीकी सीएससी (CSC)",
      mr: "तलाठी कार्यालय, महाभूलेख पोर्टल किंवा जवळचे आपले सरकार / CSC केंद्र",
    },
    typicalTime: "1–3 days (Instant digital copy online)",
    typicalCost: "₹15–₹30 at CSC / Free view online",
    validity: "Recent extract within last 6 months preferred",
    commonMistakes: [
      {
        en: "Uploading an extract older than 6 months or cropped so the survey number is cut off.",
        hi: "6 महीने से पुराना उतारा या कटा हुआ फोटो अपलोड करना जिसमें खसरा नंबर न दिखे।",
        mr: "६ महिन्यांपेक्षा जुना ७/१२ किंवा गट क्रमांक कापलेला फोटो अपलोड करणे.",
      },
      {
        en: "Name spelling mismatch between land record and bank passbook.",
        hi: "भूमि अभिलेख और बैंक पासबुक में नाम की वर्तनी अलग होना।",
        mr: "७/१२ वरील नाव आणि बँक पासबुकवरील नाव वेगळे असणे.",
      },
    ],
    iconName: "FileText",
  },
  {
    id: "doc-bank-passbook",
    slug: "bank-passbook-aadhaar-seeded",
    name: {
      en: "Aadhaar-Seeded Bank Passbook (Front Page)",
      hi: "आधार-लिंक्ड बैंक पासबुक (प्रथम पृष्ठ)",
      mr: "आधार संलग्न बँक पासबुक (पहिले पान)",
    },
    description: {
      en: "Clear copy of bank account passbook showing your name, IFSC code, and active DBT / NPCI Aadhaar seeding.",
      hi: "बैंक पासबुक के पहले पन्ने की स्पष्ट प्रति जिसमें नाम, IFSC और सक्रिय DBT/आधार लिंकिंग दिखे।",
      mr: "तुमचे नाव, IFSC कोड आणि DBT/NPCI आधार संलग्न असलेले बँक पासबुकचे स्पष्ट पान.",
    },
    whereToGet: {
      en: "Your bank branch (ask specifically for NPCI / DBT Aadhaar mapper seeding)",
      hi: "आपकी बैंक शाखा (NPCI / DBT आधार मैपर सीडिंग अवश्य जांचें)",
      mr: "तुमची बँक शाखा (NPCI / DBT आधार मॅपिंग तपासणीसाठी)",
    },
    typicalTime: "2–7 days for NPCI seeding if not yet active",
    typicalCost: "Free",
    validity: "Active single-holder or eligible account",
    commonMistakes: [
      {
        en: "Linking Aadhaar for e-KYC only without activating NPCI DBT mapper.",
        hi: "केवल ई-केवाईसी के लिए आधार जोड़ना, लेकिन बैंक में DBT (NPCI) सक्रिय न करवाना।",
        mr: "फक्त e-KYC साठी आधार देणे, पण बँकेत NPCI DBT मॅपिंग सुरू न करणे.",
      },
    ],
    iconName: "Landmark",
  },
  {
    id: "doc-aadhaar-ekyc",
    slug: "identity-aadhaar-ekyc",
    name: {
      en: "Identity Proof (Aadhaar Card for official portal e-KYC only)",
      hi: "पहचान प्रमाण (केवल आधिकारिक पोर्टल ई-केवाईसी हेतु आधार)",
      mr: "ओळखपत्र (फक्त अधिकृत सरकारी पोर्टलवरील e-KYC साठी आधार)",
    },
    description: {
      en: "Used only on the official government portal or CSC biometric center. Never share Aadhaar numbers or OTPs on third-party sites.",
      hi: "इसका उपयोग केवल आधिकारिक सरकारी पोर्टल या CSC पर करें। किसी अनजान व्यक्ति या वेबसाइट को नंबर/OTP न दें।",
      mr: "फक्त अधिकृत सरकारी पोर्टल किंवा CSC केंद्रावर वापरा. इतरांना आधार क्रमांक किंवा OTP देऊ नका.",
    },
    whereToGet: {
      en: "Aadhaar Seva Kendra / UIDAI mAadhaar app",
      hi: "आधार सेवा केंद्र / UIDAI mAadhaar ऐप",
      mr: "आधार सेवा केंद्र / UIDAI mAadhaar अ‍ॅप",
    },
    typicalTime: "Already held by most applicants; 7–15 days for mobile update",
    typicalCost: "₹50 for biometric/mobile update at Kendra",
    validity: "Permanent (keep mobile number linked for OTP)",
    commonMistakes: [
      {
        en: "Mobile number linked to Aadhaar is outdated, blocking OTP e-KYC on official portals.",
        hi: "आधार से जुड़ा मोबाइल नंबर बंद होना, जिससे सरकारी पोर्टल पर OTP नहीं आता।",
        mr: "आधारशी जोडलेला मोबाईल क्रमांक बंद असणे, ज्यामुळे पोर्टलवर OTP येत नाही.",
      },
    ],
    iconName: "IdCard",
  },
  {
    id: "doc-sowing-cert",
    slug: "crop-sowing-declaration",
    name: {
      en: "Crop Sowing Certificate / e-Pik Pahani Entry",
      hi: "फसल बुआई प्रमाणपत्र / ई-गिरदावरी",
      mr: "ई-पीक पाहणी नोंद / पीक पेरा स्वयंघोषणापत्र",
    },
    description: {
      en: "Proof of the crop sown in the current Kharif or Rabi season (such as e-Pik Pahani in Maharashtra or Patwari Girdawari).",
      hi: "वर्तमान खरीफ या रबी मौसम में बोई गई फसल का प्रमाण (ई-गिरदावरी या बुआई घोषणा)।",
      mr: "चालू खरीप किंवा रब्बी हंगामातील पिकाची नोंद (ई-पीक पाहणी किंवा तलाठी पीक पेरा).",
    },
    whereToGet: {
      en: "e-Pik Pahani mobile app, Talathi / Patwari office, or Gram Sevak",
      hi: "पटवारी कार्यालय, ग्राम सेवक या राज्य फसल सर्वेक्षण ऐप",
      mr: "ई-पीक पाहणी अ‍ॅप किंवा तलाठी / ग्रामसेवक कार्यालय",
    },
    typicalTime: "Same day via app; 1–2 days at office",
    typicalCost: "Free",
    validity: "Current agricultural season only",
    commonMistakes: [
      {
        en: "Mismatch between crop declared in insurance form and crop recorded in e-Pik Pahani.",
        hi: "बीमा फॉर्म में लिखी फसल और गिरदावरी/ई-पीक पाहणी में दर्ज फसल का मेल न खाना।",
        mr: "विमा अर्जातील पीक आणि ई-पीक पाहणीमध्ये नोंदवलेले पीक वेगळे असणे.",
      },
    ],
    iconName: "Sprout",
  },
  {
    id: "doc-caste-cert",
    slug: "caste-certificate",
    name: {
      en: "Caste Certificate (SC / ST only, if claiming higher subsidy)",
      hi: "जाति प्रमाणपत्र (केवल SC / ST अतिरिक्त अनुदान हेतु)",
      mr: "जातीचा दाखला (फक्त SC / ST वाढीव अनुदानासाठी)",
    },
    description: {
      en: "Required only when applying for higher SC/ST subsidy slabs or reserved quotas. Not needed for general applications.",
      hi: "केवल तब आवश्यक जब आप SC/ST श्रेणी के लिए उच्च अनुदान या आरक्षित कोटे का लाभ ले रहे हों।",
      mr: "केवळ SC / ST प्रवर्गातील जास्त अनुदानाचा लाभ घ्यायचा असल्यास आवश्यक.",
    },
    whereToGet: {
      en: "Tehsil / Sub-Divisional Magistrate office or State Setu / CSC",
      hi: "तहसील / एसडीएम कार्यालय या नजदीकी जनसेवा / CSC केंद्र",
      mr: "तहसील कार्यालय / सेतू / आपले सरकार सेवा केंद्र",
    },
    typicalTime: "15–21 working days",
    typicalCost: "₹35–₹60 official fee",
    validity: "Permanent (digital barcode copy preferred)",
    commonMistakes: [
      {
        en: "Submitting an unverified manual paper certificate instead of digitally signed state portal certificate.",
        hi: "डिजिटल हस्ताक्षर वाले प्रमाणपत्र के बजाय पुराना हस्तलिखित प्रमाणपत्र देना।",
        mr: "डिजिटल स्वाक्षरी असलेल्या दाखल्याऐवजी जुना हाताने लिहिलेला दाखला जोडणे.",
      },
    ],
    iconName: "Award",
  },
  {
    id: "doc-tenancy-agreement",
    slug: "lease-or-tenancy-declaration",
    name: {
      en: "Written Land Lease / Cultivator Declaration",
      hi: "भूमि पट्टा / बटाईदार काश्तकारी घोषणापत्र",
      mr: "भाडेकरार / कुळ वहिवाट स्वयंघोषणापत्र",
    },
    description: {
      en: "Written agreement or Gram Panchayat / bank-accepted declaration confirming you actively cultivate the land.",
      hi: "लिखित भूमि पट्टा या ग्राम पंचायत/बैंक द्वारा मान्य काश्तकारी घोषणा पत्र।",
      mr: "तुम्ही संबंधित जमीन कसत असल्याचा लेखी भाडेकरार किंवा ग्रामपंचायत प्रमाणपत्र.",
    },
    whereToGet: {
      en: "Signed with landowner or certified via Gram Panchayat / Kisan Credit Card bank officer",
      hi: "भू-स्वामी के साथ लिखित समझौता या ग्राम पंचायत / बैंक शाखा से सत्यापन",
      mr: "जमीन मालकासोबत लेखी करार किंवा ग्रामपंचायत / बँक अधिकारी",
    },
    typicalTime: "1–5 days",
    typicalCost: "₹100–₹200 if notarized/stamp paper required by bank",
    validity: "Lease period",
    commonMistakes: [
      {
        en: "Relying on verbal agreement when applying for KCC or tenant crop insurance.",
        hi: "केसीसी या फसल बीमा के लिए केवल मौखिक समझौते पर निर्भर रहना।",
        mr: "KCC किंवा पीक विम्यासाठी लेखी कराराऐवजी तोंडी करारावर अवलंबून राहणे.",
      },
    ],
    iconName: "FileSignature",
  },
  {
    id: "doc-electricity-water",
    slug: "water-source-electricity-proof",
    name: {
      en: "Water Source Certificate & Quotation from Authorized Vendor",
      hi: "जल स्रोत प्रमाणपत्र और अधिकृत विक्रेता का कोटेशन",
      mr: "पाणी उपलब्धतेचा दाखला आणि अधिकृत विक्रेत्याचे कोटेशन",
    },
    description: {
      en: "Proof of well/borewell/farm pond availability plus GST invoice/quotation from an empanelled irrigation or solar vendor.",
      hi: "कुएं/बोरवेल/खेत तालाब का प्रमाण और पंजीकृत विक्रेता का GST कोटेशन।",
      mr: "विहीर/बोअरवेल/शेततळे असल्याचा पुरावा आणि शासनमान्य विक्रेत्याचे GST कोटेशन.",
    },
    whereToGet: {
      en: "Empanelled vendor listed on MahaDBT / State Portal + Talathi / Gram Sevak",
      hi: "राज्य पोर्टल पर सूचीबद्ध अधिकृत विक्रेता और ग्राम सेवक",
      mr: "महाडीबीटी पोर्टलवर नोंदणीकृत कंपनीचे कोटेशन आणि ग्रामसेवक दाखला",
    },
    typicalTime: "2–5 days",
    typicalCost: "Free quotation from empanelled dealers",
    validity: "30–90 days",
    commonMistakes: [
      {
        en: "Purchasing equipment BEFORE receiving pre-sanction (Purva Sanmati) from the agriculture officer.",
        hi: "कृषि अधिकारी से पूर्व स्वीकृति (Pre-sanction) मिलने से पहले ही सामग्री खरीद लेना।",
        mr: "कृषी अधिकाऱ्यांची पूर्वसंमती मिळण्यापूर्वीच साहित्य खरेदी करणे (यामुळे अनुदान रद्द होऊ शकते).",
      },
    ],
    iconName: "Droplets",
  },
  {
    id: "doc-shg-dairy",
    slug: "shg-allied-activity-proof",
    name: {
      en: "SHG / FPO Membership or Livestock Health Card (if applicable)",
      hi: "स्वयं सहायता समूह / FPO सदस्यता या पशु स्वास्थ्य कार्ड",
      mr: "बचत गट / FPO सदस्यत्व किंवा पशु आरोग्य कार्ड",
    },
    description: {
      en: "Proof of membership in a Women's Self-Help Group (SHG), Dairy Cooperative, or veterinary registration for livestock schemes.",
      hi: "महिला स्वयं सहायता समूह, डेयरी सहकारी समिति या पशु चिकित्सा पंजीकरण का प्रमाण।",
      mr: "महिला बचत गट, दूध संस्था सदस्यत्व किंवा पशुवैद्यकीय नोंदणी प्रमाणपत्र.",
    },
    whereToGet: {
      en: "Local Dairy Society, Block Livelihood Mission (BRLM/MSRLM), or Veterinary Dispensary",
      hi: "स्थानीय डेयरी समिति, आजीविका मिशन कार्यालय या पशु चिकित्सालय",
      mr: "स्थानिक दूध उत्पादक संस्था, उमेद (MSRLM) कार्यालय किंवा पशुवैद्यकीय दवाखाना",
    },
    typicalTime: "2–4 days",
    typicalCost: "Free",
    validity: "Active membership",
    commonMistakes: [
      {
        en: "Missing group resolution letter when applying as a joint liability or SHG group.",
        hi: "समूह के रूप में आवेदन करते समय समूह का प्रस्ताव पत्र (Resolution) न लगाना।",
        mr: "बचत गटाच्या नावाने अर्ज करताना गटाचा ठराव जोडायचे राहून जाणे.",
      },
    ],
    iconName: "Users",
  },
];

export function getDocumentById(id: string): DocumentType | undefined {
  return DOCUMENT_TYPES.find((d) => d.id === id);
}
