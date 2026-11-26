import type { Locale } from "./index";

// Persian labels for the document fields the pre-production kinds produce (#394). The run view renders
// any document generically, so these are labels for JSON keys, not dictionary entries: an unknown key
// (a new kind) falls back to the raw key, and en always shows the raw key.
const FA: Record<string, string> = {
  // story candidates
  title: "عنوان", surprise: "غافلگیری", mechanism: "سازوکار", truthRisk: "ریسک حقیقت", phenomenon: "پدیده",
  whatHappened: "چه اتفاقی افتاد", primarySource: "منبع اصلی", url: "نشانی", citation: "ارجاع",
  storyPotential: "پتانسیل داستان", visualPotential: "پتانسیل تصویر", score: "امتیاز", canRecreate: "می‌توانیم بازسازی کنیم؟",
  whatWeCanShow: "چه می‌توانیم نشان دهیم", licensableBroll: "بی‌رول قابل‌خرید", ownCaptureOpening: "نمای شروع با فیلم خودمان",
  businessMechanism: "سازوکار کسب‌وکاری",
  // research + verification
  layers: "لایه‌ها", facts: "واقعیت‌ها", sources: "منابع", source: "منبع", psychology: "روان‌شناسی", behaviour: "رفتار",
  behavior: "رفتار", behaviouralEconomics: "اقتصاد رفتاری", pattern: "الگو", patterns: "الگوها", businessRelevance: "ربط کسب‌وکاری",
  gaps: "شکاف‌ها", claims: "ادعاها", claim: "ادعا", claimId: "شناسهٔ ادعا", claimIds: "شناسهٔ ادعاها", factIds: "شناسهٔ واقعیت‌ها",
  kind: "نوع", stance: "موضع", boundary: "مرز ادعا", confidence: "اطمینان", replication: "وضعیت تکرارپذیری", quote: "نقل‌قول",
  locator: "جای دقیق در منبع", verdict: "حکم", verdicts: "حکم‌ها", evidence: "شواهد", links: "پیوندها",
  // story
  whyThisStory: "چرا این داستان", whyNow: "چرا حالا", whatIsInteresting: "چه چیزی واقعاً جالب است", mechanismRevealed: "سازوکاری که آشکار می‌شود",
  howTheViewerFeelsIt: "بیننده چطور حسش می‌کند", showNotTell: "نشان بده، نگو", whereWeCut: "کجا برش می‌زنیم", questions: "پرسش‌ها",
  premise: "فرض اصلی", tension: "کشمکش", reveal: "افشا", meaning: "معنا", meaningLine: "جملهٔ معنا", beats: "ضرب‌آهنگ‌ها",
  beatId: "لحظهٔ داستان", hook: "قلاب", outro: "پایان‌بندی", audience: "مخاطب", promise: "وعده", problem: "مسئله", purpose: "هدف",
  // script
  lines: "سطرها", text: "متن", fa: "فارسی", en: "انگلیسی", durationSec: "مدت (ثانیه)", startSec: "شروع (ثانیه)", silences: "سکوت‌ها",
  pacing: "ریتم", tone: "لحن", emotion: "احساس", note: "یادداشت", notes: "یادداشت‌ها", summary: "خلاصه", description: "توضیح",
  // art direction
  visualLanguage: "زبان تصویری", palette: "پالت رنگ", typography: "تایپوگرافی", motion: "حرکت", sound: "صدا", music: "موسیقی",
  look: "ظاهر", mood: "حال‌وهوا", references: "رفرنس‌ها", gradeByBeat: "رنگ‌بندی هر لحظه", captionStyle: "سبک زیرنویس",
  captionRules: "قواعد زیرنویس", brandRules: "قواعد برند", voiceMix: "میکس صدا", loudnessLufs: "بلندی (LUFS)", concept: "ایده",
  // shot list
  shots: "نماها", shotId: "شناسهٔ نما", narrativeJob: "کار روایی", informationJob: "کار اطلاعاتی", psychologicalJob: "کار روانی",
  visualJob: "کار تصویری", visualIntent: "نیت تصویری", visualNote: "یادداشت تصویری", visual: "تصویر", asset: "دارایی", framing: "قاب‌بندی",
  cutLogic: "منطق برش", attentionHypothesis: "فرضیهٔ توجه", caption: "زیرنویس", licence: "مجوز", strategy: "راهبرد", aspect: "نسبت تصویر",
  // critique + edit plan
  scores: "امتیازها", issues: "مشکلات", severity: "شدت", fix: "راه‌حل", whyItWorks: "چرا جواب می‌دهد", job: "کار", type: "نوع", id: "شناسه",
  index: "شماره", items: "موارد", examples: "نمونه‌ها", format: "قالب", platform: "پلتفرم", overlay: "متن روی تصویر", cta: "دعوت به اقدام",
  copy: "متن تبلیغی", hashtags: "هشتگ‌ها",
};

export function fieldLabel(locale: Locale, key: string): string {
  return locale === "fa" ? (FA[key] ?? key) : key;
}

/** Direction for one text value: rtl if it holds any Arabic-script letter, else ltr. `dir="auto"` looks
 * only at the first strong character, so a Persian paragraph opening with a Latin name went ltr. */
export function textDir(s: string): "rtl" | "ltr" {
  return /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/.test(s) ? "rtl" : "ltr";
}
