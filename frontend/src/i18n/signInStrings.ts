import type { Lang } from '@/types';

/** Sign-in page strings in English, Marathi and Hindi. Kept apart from strings.ts so both can change independently. */
const dict = {
  title: { en: 'Sign in', mr: 'साइन इन करा', hi: 'साइन इन करें' },
  lead: { en: 'Use the username and password issued by the office.', mr: 'कार्यालयाने दिलेले वापरकर्तानाव आणि पासवर्ड वापरा.', hi: 'कार्यालय द्वारा दिया गया उपयोगकर्ता नाम और पासवर्ड इस्तेमाल करें।' },
  language: { en: 'Language', mr: 'भाषा', hi: 'भाषा' },
  username: { en: 'Username', mr: 'वापरकर्तानाव', hi: 'उपयोगकर्ता नाम' },
  password: { en: 'Password', mr: 'पासवर्ड', hi: 'पासवर्ड' },
  show: { en: 'Show', mr: 'दाखवा', hi: 'दिखाएँ' },
  hide: { en: 'Hide', mr: 'लपवा', hi: 'छिपाएँ' },
  showPassword: { en: 'Show password', mr: 'पासवर्ड दाखवा', hi: 'पासवर्ड दिखाएँ' },
  hidePassword: { en: 'Hide password', mr: 'पासवर्ड लपवा', hi: 'पासवर्ड छिपाएँ' },
  submit: { en: 'Sign in', mr: 'साइन इन करा', hi: 'साइन इन करें' },
  signingIn: { en: 'Signing in…', mr: 'साइन इन होत आहे…', hi: 'साइन इन हो रहा है…' },
  errRequired: { en: 'Enter your username and password.', mr: 'आपले वापरकर्तानाव आणि पासवर्ड टाका.', hi: 'अपना उपयोगकर्ता नाम और पासवर्ड दर्ज करें।' },
  errWrong: { en: 'The username or password is not correct.', mr: 'वापरकर्तानाव किंवा पासवर्ड चुकीचा आहे.', hi: 'उपयोगकर्ता नाम या पासवर्ड सही नहीं है।' },
  errLocked: { en: 'Too many failed attempts. Try again in {n} min.', mr: 'खूप वेळा चुकीचे प्रयत्न झाले. {n} मिनिटांनी पुन्हा प्रयत्न करा.', hi: 'बहुत अधिक असफल प्रयास। {n} मिनट बाद फिर से प्रयास करें।' },
  errOffline: { en: 'The office server cannot be reached. Check that it is running and that this device is on the office network.', mr: 'कार्यालयाचा सर्व्हर उपलब्ध नाही. तो सुरू आहे आणि हे उपकरण कार्यालयाच्या नेटवर्कवर आहे का ते तपासा.', hi: 'कार्यालय का सर्वर उपलब्ध नहीं है। जाँचें कि वह चालू है और यह उपकरण कार्यालय के नेटवर्क पर है।' },
  errGeneric: { en: 'Sign-in did not work. Please try again.', mr: 'साइन इन झाले नाही. कृपया पुन्हा प्रयत्न करा.', hi: 'साइन इन नहीं हो सका। कृपया फिर से प्रयास करें।' },
  demoTitle: { en: 'Demo accounts (synthetic)', mr: 'डेमो खाती (कृत्रिम)', hi: 'डेमो खाते (कृत्रिम)' },
  demoHint: { en: 'Choose a job to fill in its username. The demo password is shown on the server screen.', mr: 'वापरकर्तानाव भरण्यासाठी पद निवडा. डेमो पासवर्ड सर्व्हरच्या स्क्रीनवर दिसतो.', hi: 'उपयोगकर्ता नाम भरने के लिए पद चुनें। डेमो पासवर्ड सर्वर की स्क्रीन पर दिखता है।' },
  previewTitle: { en: 'Screen preview without a server', mr: 'सर्व्हरशिवाय स्क्रीन पूर्वावलोकन', hi: 'सर्वर के बिना स्क्रीन पूर्वावलोकन' },
  previewBody: { en: 'Nothing is checked or stored on a server. Choose an account below and type any password.', mr: 'सर्व्हरवर काहीही तपासले किंवा जतन केले जात नाही. खाली खाते निवडा आणि कोणताही पासवर्ड टाका.', hi: 'सर्वर पर कुछ भी जाँचा या सहेजा नहीं जाता। नीचे खाता चुनें और कोई भी पासवर्ड लिखें।' },
  noPassword: { en: 'No password yet? Ask the system administrator to set one for you.', mr: 'अजून पासवर्ड नाही? सिस्टम प्रशासकाला तो सेट करण्यास सांगा.', hi: 'अभी पासवर्ड नहीं है? सिस्टम प्रशासक से इसे सेट करने को कहें।' },
  privateNote: { en: 'The private account opens the separate Private app.', mr: 'खासगी खाते स्वतंत्र खासगी ॲप उघडते.', hi: 'निजी खाता अलग निजी ऐप खोलता है।' },
  sharedDevice: { en: 'On a shared computer, sign out when you finish.', mr: 'सामायिक संगणकावर काम संपल्यावर साइन आउट करा.', hi: 'साझा कंप्यूटर पर काम पूरा होने पर साइन आउट करें।' },
  synthetic: { en: 'SYNTHETIC DATA', mr: 'कृत्रिम डेटा', hi: 'कृत्रिम डेटा' },
  signInAsOther: { en: 'Sign in as someone else', mr: 'दुसऱ्या खात्याने साइन इन करा', hi: 'किसी अन्य खाते से साइन इन करें' },
} as const;

export type SignInKey = keyof typeof dict;
export const tSignIn = (key: SignInKey, lang: Lang, vars?: Record<string, string | number>) => {
  let s: string = dict[key][lang] ?? dict[key].en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
};
