import type { Lang } from '@/types';
import { fill } from './strings';

/**
 * Strings for the front page, the city scene, the office file on Today and the Cases inbox.
 * Same guarantee as strings.ts: the build fails if any key is missing a language.
 */
type Entry = Readonly<Record<Lang, string>>;

const dict = {
  // ── Front page ──
  officeLine: { en: 'Office of the Deputy Municipal Commissioner, Zone II (synthetic office)', mr: 'उपायुक्त कार्यालय, परिमंडळ २ (कृत्रिम कार्यालय)', hi: 'उपायुक्त कार्यालय, ज़ोन 2 (कृत्रिम कार्यालय)' },
  officeShort: { en: 'DMC Zone II (synthetic)', mr: 'उपायुक्त परिमंडळ २ (कृत्रिम)', hi: 'उपायुक्त ज़ोन 2 (कृत्रिम)' },
  heroTitle: { en: 'Meet the officer. Know where your request stands.', mr: 'अधिकाऱ्यांना भेटा. आपली विनंती कुठे आहे ते जाणून घ्या.', hi: 'अधिकारी से मिलें। जानें आपका अनुरोध कहाँ तक पहुँचा।' },
  heroBody: { en: 'Ask for a meeting with the Deputy Municipal Commissioner, follow your request by its reference, and read today’s city notices.', mr: 'उपायुक्तांच्या भेटीची विनंती करा, संदर्भ क्रमांकाने विनंतीची स्थिती पहा आणि आजच्या शहर सूचना वाचा.', hi: 'उपायुक्त से मुलाकात का अनुरोध करें, संदर्भ संख्या से अनुरोध की स्थिति देखें और आज की शहर सूचनाएँ पढ़ें।' },
  doorRequestBody: { en: 'Tell the office why you want to meet. You confirm your mobile number with a one-time password.', mr: 'भेट का हवी ते कार्यालयाला सांगा. मोबाईल क्रमांक एकवेळ पासवर्डने (OTP) निश्चित करा.', hi: 'कार्यालय को बताएँ कि आप क्यों मिलना चाहते हैं। मोबाइल नंबर की पुष्टि एक बार के पासवर्ड (OTP) से करें।' },
  doorRequestAction: { en: 'Start a request', mr: 'विनंती सुरू करा', hi: 'अनुरोध शुरू करें' },
  doorStatusTitle: { en: 'Check a request', mr: 'विनंती तपासा', hi: 'अनुरोध देखें' },
  doorStatusBody: { en: 'Enter the reference you were given, such as AR‑1042, or a token such as W‑13.', mr: 'आपल्याला मिळालेला संदर्भ (उदा. AR‑1042) किंवा टोकन (उदा. W‑13) टाका.', hi: 'आपको मिला संदर्भ (जैसे AR‑1042) या टोकन (जैसे W‑13) लिखें।' },
  refLabel: { en: 'Reference or token', mr: 'संदर्भ किंवा टोकन', hi: 'संदर्भ या टोकन' },
  doorStatusAction: { en: 'Check', mr: 'तपासा', hi: 'देखें' },
  doorStaffTitle: { en: 'Officers and staff', mr: 'अधिकारी आणि कर्मचारी', hi: 'अधिकारी और कर्मचारी' },
  todayInMumbai: { en: 'Today in Mumbai', mr: 'आज मुंबईत', hi: 'आज मुंबई में' },
  noLiveNotices: { en: 'There are no city notices right now.', mr: 'सध्या कोणत्याही शहर सूचना नाहीत.', hi: 'अभी कोई शहर सूचना नहीं है।' },
  noticesFailed: { en: 'City notices could not be loaded.', mr: 'शहर सूचना आणता आल्या नाहीत.', hi: 'शहर सूचनाएँ नहीं लाई जा सकीं।' },
  stepsTitle: { en: 'What happens to your request', mr: 'आपल्या विनंतीचे पुढे काय होते', hi: 'आपके अनुरोध का आगे क्या होता है' },
  step1: { en: 'You send it', mr: 'आपण विनंती पाठवता', hi: 'आप अनुरोध भेजते हैं' },
  step1Body: { en: 'Fill in the form and confirm your mobile number with a one-time password (OTP).', mr: 'अर्ज भरा आणि मोबाईल क्रमांक एकवेळ पासवर्डने (OTP) निश्चित करा.', hi: 'फ़ॉर्म भरें और मोबाइल नंबर की पुष्टि एक बार के पासवर्ड (OTP) से करें।' },
  step2: { en: 'The office reviews it', mr: 'कार्यालय विनंती पाहते', hi: 'कार्यालय अनुरोध देखता है' },
  step2Body: { en: 'The office reads your request. You can check where it stands with your reference.', mr: 'कार्यालय आपली विनंती वाचते. संदर्भ क्रमांकाने तिची स्थिती पाहता येते.', hi: 'कार्यालय आपका अनुरोध पढ़ता है। संदर्भ संख्या से आप उसकी स्थिति देख सकते हैं।' },
  step3: { en: 'You get an SMS', mr: 'आपल्याला SMS येतो', hi: 'आपको SMS मिलता है' },
  step3Body: { en: 'We tell you by SMS once the office has reviewed your request.', mr: 'कार्यालयाने विनंती पाहिल्यावर आम्ही SMS ने कळवतो.', hi: 'कार्यालय द्वारा अनुरोध देखे जाने पर हम SMS से बताते हैं।' },
  step4: { en: 'You come at the given time', mr: 'दिलेल्या वेळी या', hi: 'दिए गए समय पर आएँ' },
  step4Body: { en: 'Come to the office at the time given in the SMS.', mr: 'SMS मध्ये दिलेल्या वेळी कार्यालयात या.', hi: 'SMS में दिए गए समय पर कार्यालय आएँ।' },
  walkIn: { en: 'Walk-in hours: Monday to Friday, 17:30 to 18:30.', mr: 'थेट भेटीची वेळ: सोमवार ते शुक्रवार, 17:30 ते 18:30.', hi: 'सीधी मुलाकात का समय: सोमवार से शुक्रवार, 17:30 से 18:30।' },
  backToFront: { en: 'Front page', mr: 'मुख्य पान', hi: 'मुख्य पृष्ठ' },
  publicServices: { en: 'Public services', mr: 'सार्वजनिक सेवा', hi: 'सार्वजनिक सेवाएँ' },

  // ── City scene ──
  sceneLabel: { en: 'A model of Mumbai’s bay at {period}: the sea link with a red bus crossing, the skyline, a boat and the promenade lamps.', mr: '{period} मुंबईच्या खाडीचे प्रतिरूप: सागरी सेतूवरून जाणारी लाल बस, इमारती, एक होडी आणि किनाऱ्यावरचे दिवे.', hi: '{period} मुंबई की खाड़ी का मॉडल: समुद्री पुल पर चलती लाल बस, इमारतें, एक नाव और तट के दीपक।' },
  sceneRain: { en: 'It is raining.', mr: 'पाऊस पडत आहे.', hi: 'बारिश हो रही है।' },
  skyClear: { en: 'Clear the sky', mr: 'आकाश मोकळे करा', hi: 'आसमान साफ़ करें' },
  skyRainBack: { en: 'Bring back the rain', mr: 'पाऊस परत आणा', hi: 'बारिश वापस लाएँ' },
  skyBrighten: { en: 'Brighten the sky', mr: 'आकाश उजळवा', hi: 'आसमान रोशन करें' },
  skyDarkBack: { en: 'Back to the evening', mr: 'पुन्हा संध्याकाळ', hi: 'फिर से शाम' },
  'period.dawn': { en: 'dawn', mr: 'पहाटेचे', hi: 'भोर में' },
  'period.day': { en: 'daytime', mr: 'दिवसाचे', hi: 'दिन में' },
  'period.evening': { en: 'evening', mr: 'संध्याकाळचे', hi: 'शाम को' },
  'period.night': { en: 'night', mr: 'रात्रीचे', hi: 'रात में' },

  // ── Today ──
  'greet.morning': { en: 'Good morning', mr: 'सुप्रभात', hi: 'सुप्रभात' },
  'greet.afternoon': { en: 'Good afternoon', mr: 'नमस्कार', hi: 'नमस्कार' },
  'greet.evening': { en: 'Good evening', mr: 'शुभ संध्याकाळ', hi: 'शुभ संध्या' },
  needsYouToday: { en: 'What needs you today', mr: 'आज आपल्यासाठी काय आहे', hi: 'आज आपके लिए क्या है' },
  openAndDecide: { en: 'Open and decide', mr: 'उघडा आणि निर्णय घ्या', hi: 'खोलें और निर्णय लें' },
  moreWaiting: { en: '{n} more waiting', mr: 'आणखी {n} प्रतीक्षेत', hi: '{n} और प्रतीक्षा में' },
  nothingBody: { en: 'Decisions will appear here as soon as they reach you.', mr: 'निर्णय आपल्यापर्यंत येताच येथे दिसतील.', hi: 'निर्णय आप तक पहुँचते ही यहाँ दिखेंगे।' },
  afterThat: { en: 'After that', mr: 'त्यानंतर', hi: 'उसके बाद' },
  dayAtGlance: { en: 'The day at a glance', mr: 'दिवसाचा आढावा', hi: 'दिन एक नज़र में' },

  // ── Cases inbox ──
  'group.decision': { en: 'Needs your decision', mr: 'आपल्या निर्णयासाठी', hi: 'आपके निर्णय हेतु' },
  'group.overdue': { en: 'Overdue', mr: 'मुदतबाह्य', hi: 'समय-सीमा पार' },
  'group.others': { en: 'With others', mr: 'इतरांकडे', hi: 'अन्य के पास' },
  'group.closed': { en: 'Closed', mr: 'बंद', hi: 'बंद' },
} as const satisfies Record<string, Entry>;

export type FrontKey = keyof typeof dict;
export const tFront = (key: FrontKey, lang: Lang, vars?: Record<string, string | number>) => (vars ? fill(dict[key][lang], vars) : dict[key][lang]);
