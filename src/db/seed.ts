import { closeDb, getDb } from "./index";
import {
  departments,
  districts,
  documentTypes,
  sectors,
  states,
} from "./schema";
import { DOCUMENT_TYPES } from "@/lib/mock-data/documents";

const STATES_SEED: {
  code: string;
  lgdCode: string;
  nameEn: string;
  nameHi: string;
  nameMr: string;
  type: "STATE" | "UT";
  wave: number;
  defaultLangs: string[];
  officialPortalUrl: string;
  helplineNumber: string;
}[] = [
  { code: "AP", lgdCode: "28", nameEn: "Andhra Pradesh", nameHi: "आंध्र प्रदेश", nameMr: "आंध्र प्रदेश", type: "STATE", wave: 2, defaultLangs: ["en", "te"], officialPortalUrl: "https://apagrisnet.gov.in", helplineNumber: "1800-180-1551" },
  { code: "AR", lgdCode: "12", nameEn: "Arunachal Pradesh", nameHi: "अरुणाचल प्रदेश", nameMr: "अरुणाचल प्रदेश", type: "STATE", wave: 3, defaultLangs: ["en", "hi"], officialPortalUrl: "https://agri.arunachal.gov.in", helplineNumber: "1800-180-1551" },
  { code: "AS", lgdCode: "18", nameEn: "Assam", nameHi: "असम", nameMr: "आसाम", type: "STATE", wave: 2, defaultLangs: ["en", "as"], officialPortalUrl: "https://diragri.assam.gov.in", helplineNumber: "1800-180-1551" },
  { code: "BR", lgdCode: "10", nameEn: "Bihar", nameHi: "बिहार", nameMr: "बिहार", type: "STATE", wave: 2, defaultLangs: ["en", "hi"], officialPortalUrl: "https://dbtagriculture.bihar.gov.in", helplineNumber: "1800-180-1551" },
  { code: "CG", lgdCode: "22", nameEn: "Chhattisgarh", nameHi: "छत्तीसगढ़", nameMr: "छत्तीसगड", type: "STATE", wave: 2, defaultLangs: ["en", "hi"], officialPortalUrl: "https://agriportal.cg.nic.in", helplineNumber: "1800-180-1551" },
  { code: "GA", lgdCode: "30", nameEn: "Goa", nameHi: "गोवा", nameMr: "गोवा", type: "STATE", wave: 3, defaultLangs: ["en", "kok", "mr"], officialPortalUrl: "https://agri.goa.gov.in", helplineNumber: "1800-180-1551" },
  { code: "GJ", lgdCode: "24", nameEn: "Gujarat", nameHi: "गुजरात", nameMr: "गुजरात", type: "STATE", wave: 1, defaultLangs: ["en", "gu", "hi"], officialPortalUrl: "https://ikhedut.gujarat.gov.in", helplineNumber: "1800-233-1551" },
  { code: "HR", lgdCode: "06", nameEn: "Haryana", nameHi: "हरियाणा", nameMr: "हरियाणा", type: "STATE", wave: 2, defaultLangs: ["en", "hi"], officialPortalUrl: "https://agriharyana.gov.in", helplineNumber: "1800-180-2117" },
  { code: "HP", lgdCode: "02", nameEn: "Himachal Pradesh", nameHi: "हिमाचल प्रदेश", nameMr: "हिमाचल प्रदेश", type: "STATE", wave: 3, defaultLangs: ["en", "hi"], officialPortalUrl: "https://agriculture.hp.gov.in", helplineNumber: "1800-180-1551" },
  { code: "JH", lgdCode: "20", nameEn: "Jharkhand", nameHi: "झारखंड", nameMr: "झारखंड", type: "STATE", wave: 2, defaultLangs: ["en", "hi"], officialPortalUrl: "https://agri.jharkhand.gov.in", helplineNumber: "1800-180-1551" },
  { code: "KA", lgdCode: "29", nameEn: "Karnataka", nameHi: "कर्नाटक", nameMr: "कर्नाटक", type: "STATE", wave: 2, defaultLangs: ["en", "kn"], officialPortalUrl: "https://raitamitra.karnataka.gov.in", helplineNumber: "1800-425-3553" },
  { code: "KL", lgdCode: "32", nameEn: "Kerala", nameHi: "केरल", nameMr: "केरळ", type: "STATE", wave: 2, defaultLangs: ["en", "ml"], officialPortalUrl: "https://keralaagriculture.gov.in", helplineNumber: "1800-180-1551" },
  { code: "MP", lgdCode: "23", nameEn: "Madhya Pradesh", nameHi: "मध्य प्रदेश", nameMr: "मध्य प्रदेश", type: "STATE", wave: 1, defaultLangs: ["en", "hi"], officialPortalUrl: "https://mpkrishi.mp.gov.in", helplineNumber: "1800-233-4433" },
  { code: "MH", lgdCode: "27", nameEn: "Maharashtra", nameHi: "महाराष्ट्र", nameMr: "महाराष्ट्र", type: "STATE", wave: 1, defaultLangs: ["en", "mr", "hi"], officialPortalUrl: "https://mahadbt.maharashtra.gov.in", helplineNumber: "1800-233-4000" },
  { code: "MN", lgdCode: "14", nameEn: "Manipur", nameHi: "मणिपुर", nameMr: "मणिपूर", type: "STATE", wave: 3, defaultLangs: ["en", "mni"], officialPortalUrl: "https://agrimanipur.gov.in", helplineNumber: "1800-180-1551" },
  { code: "ML", lgdCode: "17", nameEn: "Meghalaya", nameHi: "मेघालय", nameMr: "मेघालय", type: "STATE", wave: 3, defaultLangs: ["en"], officialPortalUrl: "https://megagriculture.gov.in", helplineNumber: "1800-180-1551" },
  { code: "MZ", lgdCode: "15", nameEn: "Mizoram", nameHi: "मिज़ोरम", nameMr: "मिझोरम", type: "STATE", wave: 3, defaultLangs: ["en"], officialPortalUrl: "https://agriculturemizoram.nic.in", helplineNumber: "1800-180-1551" },
  { code: "NL", lgdCode: "13", nameEn: "Nagaland", nameHi: "नागालैंड", nameMr: "नागालँड", type: "STATE", wave: 3, defaultLangs: ["en"], officialPortalUrl: "https://agriculture.nagaland.gov.in", helplineNumber: "1800-180-1551" },
  { code: "OD", lgdCode: "21", nameEn: "Odisha", nameHi: "ओडिशा", nameMr: "ओडिशा", type: "STATE", wave: 2, defaultLangs: ["en", "or"], officialPortalUrl: "https://agri.odisha.gov.in", helplineNumber: "1800-180-1551" },
  { code: "PB", lgdCode: "03", nameEn: "Punjab", nameHi: "पंजाब", nameMr: "पंजाब", type: "STATE", wave: 2, defaultLangs: ["en", "pa", "hi"], officialPortalUrl: "https://agri.punjab.gov.in", helplineNumber: "1800-180-1551" },
  { code: "RJ", lgdCode: "08", nameEn: "Rajasthan", nameHi: "राजस्थान", nameMr: "राजस्थान", type: "STATE", wave: 2, defaultLangs: ["en", "hi"], officialPortalUrl: "https://rajkisan.rajasthan.gov.in", helplineNumber: "1800-180-1551" },
  { code: "SK", lgdCode: "11", nameEn: "Sikkim", nameHi: "सिक्किम", nameMr: "सिक्कीम", type: "STATE", wave: 3, defaultLangs: ["en", "ne"], officialPortalUrl: "https://sikkimagrisnet.org", helplineNumber: "1800-180-1551" },
  { code: "TN", lgdCode: "33", nameEn: "Tamil Nadu", nameHi: "तमिलनाडु", nameMr: "तामिळनाडू", type: "STATE", wave: 2, defaultLangs: ["en", "ta"], officialPortalUrl: "https://www.tnagrisnet.tn.gov.in", helplineNumber: "1800-425-1551" },
  { code: "TS", lgdCode: "36", nameEn: "Telangana", nameHi: "तेलंगाना", nameMr: "तेलंगणा", type: "STATE", wave: 2, defaultLangs: ["en", "te"], officialPortalUrl: "https://agri.telangana.gov.in", helplineNumber: "1800-180-1551" },
  { code: "TR", lgdCode: "16", nameEn: "Tripura", nameHi: "त्रिपुरा", nameMr: "त्रिपुरा", type: "STATE", wave: 3, defaultLangs: ["en", "bn"], officialPortalUrl: "https://agri.tripura.gov.in", helplineNumber: "1800-180-1551" },
  { code: "UP", lgdCode: "09", nameEn: "Uttar Pradesh", nameHi: "उत्तर प्रदेश", nameMr: "उत्तर प्रदेश", type: "STATE", wave: 1, defaultLangs: ["en", "hi"], officialPortalUrl: "https://upagriculture.com", helplineNumber: "1800-180-1551" },
  { code: "UK", lgdCode: "05", nameEn: "Uttarakhand", nameHi: "उत्तराखंड", nameMr: "उत्तराखंड", type: "STATE", wave: 3, defaultLangs: ["en", "hi"], officialPortalUrl: "https://agriculture.uk.gov.in", helplineNumber: "1800-180-1551" },
  { code: "WB", lgdCode: "19", nameEn: "West Bengal", nameHi: "पश्चिम बंगाल", nameMr: "पश्चिम बंगाल", type: "STATE", wave: 2, defaultLangs: ["en", "bn"], officialPortalUrl: "https://matirkatha.net", helplineNumber: "1800-180-1551" },
  // All 8 Union Territories
  { code: "AN", lgdCode: "35", nameEn: "Andaman and Nicobar Islands", nameHi: "अंडमान और निकोबार द्वीप समूह", nameMr: "अंदमान आणि निकोबार बेटे", type: "UT", wave: 3, defaultLangs: ["en", "hi"], officialPortalUrl: "https://andaman.gov.in", helplineNumber: "1800-180-1551" },
  { code: "CH", lgdCode: "04", nameEn: "Chandigarh", nameHi: "चंडीगढ़", nameMr: "चंदीगड", type: "UT", wave: 3, defaultLangs: ["en", "hi", "pa"], officialPortalUrl: "https://chandigarh.gov.in", helplineNumber: "1800-180-1551" },
  { code: "DH", lgdCode: "38", nameEn: "Dadra and Nagar Haveli and Daman and Diu", nameHi: "दादरा और नगर हवेली और दमन और दीव", nameMr: "दादरा आणि नगर हवेली आणि दमण आणि दीव", type: "UT", wave: 3, defaultLangs: ["en", "gu", "hi"], officialPortalUrl: "https://ddd.gov.in", helplineNumber: "1800-180-1551" },
  { code: "DL", lgdCode: "07", nameEn: "Delhi", nameHi: "दिल्ली", nameMr: "दिल्ली", type: "UT", wave: 3, defaultLangs: ["en", "hi"], officialPortalUrl: "https://development.delhi.gov.in", helplineNumber: "1800-180-1551" },
  { code: "JK", lgdCode: "01", nameEn: "Jammu and Kashmir", nameHi: "जम्मू और कश्मीर", nameMr: "जम्मू आणि काश्मीर", type: "UT", wave: 3, defaultLangs: ["en", "hi", "ur"], officialPortalUrl: "https://diragrijmu.nic.in", helplineNumber: "1800-180-1551" },
  { code: "LA", lgdCode: "37", nameEn: "Ladakh", nameHi: "लद्दाख", nameMr: "लडाख", type: "UT", wave: 3, defaultLangs: ["en", "hi"], officialPortalUrl: "https://ladakh.nic.in", helplineNumber: "1800-180-1551" },
  { code: "LD", lgdCode: "31", nameEn: "Lakshadweep", nameHi: "लक्षद्वीप", nameMr: "लक्षद्वीप", type: "UT", wave: 3, defaultLangs: ["en", "ml"], officialPortalUrl: "https://lakshadweep.gov.in", helplineNumber: "1800-180-1551" },
  { code: "PY", lgdCode: "34", nameEn: "Puducherry", nameHi: "पुदुचेरी", nameMr: "पुदुच्चेरी", type: "UT", wave: 3, defaultLangs: ["en", "ta"], officialPortalUrl: "https://agri.py.gov.in", helplineNumber: "1800-180-1551" },
];

// Reliable Maharashtra pilot districts with official LGD codes
const MH_DISTRICTS_SEED = [
  { code: "MH-AHM", lgdCode: "466", stateCode: "MH", nameEn: "Ahilyanagar", nameHi: "अहिल्यानगर", nameMr: "अहिल्यानगर" },
  { code: "MH-AMR", lgdCode: "468", stateCode: "MH", nameEn: "Amravati", nameHi: "अमरावती", nameMr: "अमरावती" },
  { code: "MH-CSN", lgdCode: "469", stateCode: "MH", nameEn: "Chhatrapati Sambhajinagar", nameHi: "छत्रपति संभाजीनगर", nameMr: "छत्रपती संभाजीनगर" },
  { code: "MH-JAL", lgdCode: "474", stateCode: "MH", nameEn: "Jalgaon", nameHi: "जलगांव", nameMr: "जळगाव" },
  { code: "MH-KOL", lgdCode: "476", stateCode: "MH", nameEn: "Kolhapur", nameHi: "कोल्हापुर", nameMr: "कोल्हापूर" },
  { code: "MH-NGP", lgdCode: "479", stateCode: "MH", nameEn: "Nagpur", nameHi: "नागपुर", nameMr: "नागपूर" },
  { code: "MH-NSK", lgdCode: "486", stateCode: "MH", nameEn: "Nashik", nameHi: "नासिक", nameMr: "नाशिक" },
  { code: "MH-PUN", lgdCode: "490", stateCode: "MH", nameEn: "Pune", nameHi: "पुणे", nameMr: "पुणे" },
  { code: "MH-SAT", lgdCode: "492", stateCode: "MH", nameEn: "Satara", nameHi: "सतारा", nameMr: "सातारा" },
  { code: "MH-SOL", lgdCode: "495", stateCode: "MH", nameEn: "Solapur", nameHi: "सोलापुर", nameMr: "सोलापूर" },
];

const DEPARTMENTS_SEED = [
  {
    slug: "central-da-fw",
    nameEn: "Ministry of Agriculture & Farmers Welfare, GoI",
    nameHi: "कृषि एवं किसान कल्याण मंत्रालय, भारत सरकार",
    nameMr: "कृषी व शेतकरी कल्याण मंत्रालय, भारत सरकार",
    level: "CENTRAL" as const,
    stateCode: null,
    officialDomain: "agricoop.gov.in",
  },
  {
    slug: "central-ahd",
    nameEn: "Department of Animal Husbandry & Dairying, GoI",
    nameHi: "पशुपालन और डेयरी विभाग, भारत सरकार",
    nameMr: "पशुसंवर्धन व दुग्धव्यवसाय विभाग, भारत सरकार",
    level: "CENTRAL" as const,
    stateCode: null,
    officialDomain: "dahd.nic.in",
  },
  {
    slug: "central-fisheries",
    nameEn: "Department of Fisheries, GoI",
    nameHi: "मत्स्य पालन विभाग, भारत सरकार",
    nameMr: "मत्स्यव्यवसाय विभाग, भारत सरकार",
    level: "CENTRAL" as const,
    stateCode: null,
    officialDomain: "dof.gov.in",
  },
  {
    slug: "central-mnre",
    nameEn: "Ministry of New & Renewable Energy (MNRE), GoI",
    nameHi: "नवीन और नवीकरणीय ऊर्जा मंत्रालय, भारत सरकार",
    nameMr: "नवीन व नवीकरणीय ऊर्जा मंत्रालय, भारत सरकार",
    level: "CENTRAL" as const,
    stateCode: null,
    officialDomain: "mnre.gov.in",
  },
  {
    slug: "central-nabard-mof",
    nameEn: "Ministry of Finance & NABARD (Agricultural Credit)",
    nameHi: "वित्त मंत्रालय एवं नाबार्ड (कृषि ऋण)",
    nameMr: "अर्थ मंत्रालय व नाबार्ड (कृषी कर्ज)",
    level: "CENTRAL" as const,
    stateCode: null,
    officialDomain: "nabard.org",
  },
  {
    slug: "mh-agriculture",
    nameEn: "Department of Agriculture, Government of Maharashtra",
    nameHi: "कृषि विभाग, महाराष्ट्र शासन",
    nameMr: "कृषी विभाग, महाराष्ट्र शासन",
    level: "STATE" as const,
    stateCode: "MH",
    officialDomain: "krishi.maharashtra.gov.in",
  },
  {
    slug: "mh-horticulture",
    nameEn: "Directorate of Horticulture, Maharashtra",
    nameHi: "उद्यानिकी निदेशालय, महाराष्ट्र",
    nameMr: "फलोत्पादन संचालनालय, महाराष्ट्र",
    level: "STATE" as const,
    stateCode: "MH",
    officialDomain: "mahadbt.maharashtra.gov.in",
  },
  {
    slug: "mh-ahd",
    nameEn: "Animal Husbandry & Dairy Development Department, Maharashtra",
    nameHi: "पशुपालन एवं डेयरी विकास विभाग, महाराष्ट्र",
    nameMr: "पशुसंवर्धन व दुग्धव्यवसाय विकास विभाग, महाराष्ट्र",
    level: "STATE" as const,
    stateCode: "MH",
    officialDomain: "ahd.maharashtra.gov.in",
  },
];

const SECTORS_SEED = [
  { slug: "income-support", nameEn: "Income Support", nameHi: "आय सहायता", nameMr: "उत्पन्न सहाय्य", descriptionEn: "Direct farmer income transfers and welfare support", sortOrder: 1 },
  { slug: "crop-insurance", nameEn: "Crop Insurance", nameHi: "फसल बीमा", nameMr: "पीक विमा", descriptionEn: "Weather, calamity, and yield loss protection", sortOrder: 2 },
  { slug: "irrigation", nameEn: "Irrigation", nameHi: "सिंचाई", nameMr: "सिंचन", descriptionEn: "Drip, sprinkler, farm ponds, and water conservation", sortOrder: 3 },
  { slug: "mechanization", nameEn: "Farm Mechanization", nameHi: "कृषि यंत्रीकरण", nameMr: "कृषी यांत्रिकीकरण", descriptionEn: "Tractors, power tillers, implements, and custom hiring", sortOrder: 4 },
  { slug: "credit-finance", nameEn: "Credit & Finance", nameHi: "ऋण एवं वित्त", nameMr: "कर्ज व अर्थपुरवठा", descriptionEn: "Kisan Credit Card, interest subvention, and working capital", sortOrder: 5 },
  { slug: "horticulture", nameEn: "Horticulture", nameHi: "बागवानी", nameMr: "फलोत्पादन", descriptionEn: "Fruits, vegetables, floriculture, polyhouses, and orchards", sortOrder: 6 },
  { slug: "soil-inputs", nameEn: "Soil & Inputs", nameHi: "मृदा एवं कृषि आदान", nameMr: "माती व कृषी निविष्ठा", descriptionEn: "Seeds, fertilizers, soil health cards, and crop relief", sortOrder: 7 },
  { slug: "animal-husbandry", nameEn: "Dairy & Animal Husbandry", nameHi: "डेयरी एवं पशुपालन", nameMr: "दुग्धव्यवसाय व पशुसंवर्धन", descriptionEn: "Dairy cattle, goatry, sheep, poultry, and fodder", sortOrder: 8 },
  { slug: "fisheries", nameEn: "Fisheries & Aquaculture", nameHi: "मत्स्य पालन", nameMr: "मत्स्यपालन", descriptionEn: "Inland, marine fisheries, boats, and aquaculture ponds", sortOrder: 9 },
  { slug: "renewable-energy", nameEn: "Solar & Farm Energy", nameHi: "सौर एवं कृषि ऊर्जा", nameMr: "सौर व कृषी ऊर्जा", descriptionEn: "Standalone and grid-connected solar agriculture pumps", sortOrder: 10 },
  { slug: "organic-farming", nameEn: "Organic & Natural Farming", nameHi: "जैविक एवं प्राकृतिक खेती", nameMr: "सेंद्रिय व नैसर्गिक शेती", descriptionEn: "PGS organic clusters, bio-inputs, and certification", sortOrder: 11 },
  { slug: "marketing-storage", nameEn: "Marketing & Storage", nameHi: "विपणन एवं भंडारण", nameMr: "बाजारपेठ व साठवणूक", descriptionEn: "Onion storage, warehouses, e-NAM, and FPO post-harvest", sortOrder: 12 },
  { slug: "disaster-relief", nameEn: "Disaster Relief", nameHi: "आपदा राहत", nameMr: "आपत्ती मदत", descriptionEn: "Emergency flood, drought, and hailstorm compensation", sortOrder: 13 },
];

export async function runSeed() {
  const db = getDb();

  console.log("Seeding Indian States & Union Territories (36)...");
  for (const st of STATES_SEED) {
    await db
      .insert(states)
      .values({
        code: st.code,
        lgdCode: st.lgdCode,
        nameEn: st.nameEn,
        nameHi: st.nameHi,
        nameMr: st.nameMr,
        type: st.type,
        wave: st.wave,
        coverageStatus: "NOT_STARTED",
        defaultLangs: st.defaultLangs,
        officialPortalUrl: st.officialPortalUrl,
        helplineNumber: st.helplineNumber,
      })
      .onConflictDoUpdate({
        target: states.code,
        set: {
          lgdCode: st.lgdCode,
          nameEn: st.nameEn,
          nameHi: st.nameHi,
          nameMr: st.nameMr,
          type: st.type,
          wave: st.wave,
          defaultLangs: st.defaultLangs,
          officialPortalUrl: st.officialPortalUrl,
          helplineNumber: st.helplineNumber,
          updatedAt: new Date(),
        },
      });
  }

  console.log("Seeding reliable Maharashtra pilot districts...");
  for (const dist of MH_DISTRICTS_SEED) {
    await db
      .insert(districts)
      .values(dist)
      .onConflictDoUpdate({
        target: districts.code,
        set: {
          lgdCode: dist.lgdCode,
          nameEn: dist.nameEn,
          nameHi: dist.nameHi,
          nameMr: dist.nameMr,
        },
      });
  }

  console.log("Seeding Agriculture & Allied Departments...");
  for (const dept of DEPARTMENTS_SEED) {
    await db
      .insert(departments)
      .values(dept)
      .onConflictDoUpdate({
        target: departments.slug,
        set: {
          nameEn: dept.nameEn,
          nameHi: dept.nameHi,
          nameMr: dept.nameMr,
          level: dept.level,
          stateCode: dept.stateCode,
          officialDomain: dept.officialDomain,
        },
      });
  }

  console.log("Seeding Sector Categories...");
  for (const sec of SECTORS_SEED) {
    await db
      .insert(sectors)
      .values(sec)
      .onConflictDoUpdate({
        target: sectors.slug,
        set: {
          nameEn: sec.nameEn,
          nameHi: sec.nameHi,
          nameMr: sec.nameMr,
          descriptionEn: sec.descriptionEn,
          sortOrder: sec.sortOrder,
        },
      });
  }

  console.log("Seeding Standard Document Types...");
  for (const doc of DOCUMENT_TYPES) {
    await db
      .insert(documentTypes)
      .values({
        slug: doc.slug,
        nameEn: doc.name.en,
        nameHi: doc.name.hi,
        nameMr: doc.name.mr,
        descriptionEn: doc.description.en,
        descriptionHi: doc.description.hi,
        descriptionMr: doc.description.mr,
        whereToGetEn: doc.whereToGet.en,
        whereToGetHi: doc.whereToGet.hi,
        whereToGetMr: doc.whereToGet.mr,
        typicalTime: doc.typicalTime,
        typicalCost: doc.typicalCost,
        validity: doc.validity,
        commonMistakes: doc.commonMistakes,
        iconName: doc.iconName,
      })
      .onConflictDoUpdate({
        target: documentTypes.slug,
        set: {
          nameEn: doc.name.en,
          nameHi: doc.name.hi,
          nameMr: doc.name.mr,
          descriptionEn: doc.description.en,
          descriptionHi: doc.description.hi,
          descriptionMr: doc.description.mr,
          whereToGetEn: doc.whereToGet.en,
          whereToGetHi: doc.whereToGet.hi,
          whereToGetMr: doc.whereToGet.mr,
          typicalTime: doc.typicalTime,
          typicalCost: doc.typicalCost,
          validity: doc.validity,
          commonMistakes: doc.commonMistakes,
          iconName: doc.iconName,
        },
      });
  }

  console.log(
    "Reference data seed completed. (0 fake/mock schemes inserted — schemes remain empty until verified from official sources.)"
  );
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error("Seed failed:", err);
      await closeDb();
      process.exit(1);
    });
}
