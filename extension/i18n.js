// FormSaathi phrases and quick voice commands for every supported language.
// Hinglish is shown in Roman letters but spoken with the Hindi (Devanagari) text, because the
// Hindi voice reads Devanagari far more naturally.
(() => {
  const LANGS = [
    { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
    { code: 'en', name: 'English', english: 'English' },
    { code: 'hinglish', name: 'Hinglish', english: 'Hinglish' },
    { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
    { code: 'bn', name: 'বাংলা', english: 'Bengali' },
    { code: 'mr', name: 'मराठी', english: 'Marathi' },
    { code: 'te', name: 'తెలుగు', english: 'Telugu' },
    { code: 'kn', name: 'ಕನ್ನಡ', english: 'Kannada' },
    { code: 'gu', name: 'ગુજરાતી', english: 'Gujarati' },
  ];
  const ORDER = ['en', 'hi', 'hinglish', 'ta', 'bn', 'mr', 'te', 'kn', 'gu'];
  const row = (...v) => Object.fromEntries(ORDER.map((c, i) => [c, v[i]]));

  // Spoken + shown phrases.
  const P = {
    greet: row(
      'Namaste! I am FormSaathi. I will help you fill this form by talking. Shall we start?',
      'नमस्ते! मैं फ़ॉर्मसाथी हूँ। मैं बोलकर यह फ़ॉर्म भरने में आपकी मदद करूँगी। शुरू करें?',
      'Namaste! Main FormSaathi hoon. Main bolkar yeh form bharne mein aapki madad karungi. Shuru karein?',
      'வணக்கம்! நான் ஃபார்ம்சாத்தி. பேசியே இந்த படிவத்தை நிரப்ப நான் உதவுவேன். தொடங்கலாமா?',
      'নমস্কার! আমি ফর্মসাথী। কথা বলেই এই ফর্ম পূরণ করতে আমি আপনাকে সাহায্য করব। শুরু করি?',
      'नमस्कार! मी फॉर्मसाथी. बोलून हा फॉर्म भरायला मी तुम्हाला मदत करेन. सुरू करूया का?',
      'నమస్కారం! నేను ఫార్మ్‌సాథి. మాట్లాడుతూనే ఈ ఫారం నింపడంలో మీకు సహాయం చేస్తాను. మొదలుపెడదామా?',
      'ನಮಸ್ಕಾರ! ನಾನು ಫಾರ್ಮ್‌ಸಾಥಿ. ಮಾತನಾಡುತ್ತಲೇ ಈ ಫಾರ್ಮ್ ತುಂಬಲು ನಿಮಗೆ ಸಹಾಯ ಮಾಡುತ್ತೇನೆ. ಪ್ರಾರಂಭಿಸೋಣವೇ?',
      'નમસ્તે! હું ફોર્મસાથી છું. બોલીને આ ફોર્મ ભરવામાં હું તમારી મદદ કરીશ. શરૂ કરીએ?'),
    readingSite: row(
      'One moment, I am reading the website.',
      'एक पल, मैं वेबसाइट पढ़ रही हूँ।',
      'Ek pal, main website padh rahi hoon.',
      'ஒரு நிமிடம், இணையதளத்தைப் படிக்கிறேன்.',
      'এক মুহূর্ত, ওয়েবসাইটটা পড়ছি।',
      'एक क्षण, मी वेबसाइट वाचते आहे.',
      'ఒక్క క్షణం, వెబ్‌సైట్ చదువుతున్నాను.',
      'ಒಂದು ಕ್ಷಣ, ವೆಬ್‌ಸೈಟ್ ಓದುತ್ತಿದ್ದೇನೆ.',
      'એક પળ, હું વેબસાઇટ વાંચું છું.'),
    askPurpose: row(
      'What is this form for? Please tell me in a few words.',
      'यह फ़ॉर्म किस काम के लिए है? थोड़े शब्दों में बताइए।',
      'Yeh form kis kaam ke liye hai? Thode shabdon mein bataiye.',
      'இந்த படிவம் எதற்காக? சில வார்த்தைகளில் சொல்லுங்கள்.',
      'এই ফর্মটা কীসের জন্য? অল্প কথায় বলুন।',
      'हा फॉर्म कशासाठी आहे? थोडक्यात सांगा.',
      'ఈ ఫారం దేని కోసం? కొన్ని మాటల్లో చెప్పండి.',
      'ಈ ಫಾರ್ಮ್ ಯಾವುದಕ್ಕಾಗಿ? ಕೆಲವು ಪದಗಳಲ್ಲಿ ಹೇಳಿ.',
      'આ ફોર્મ શેના માટે છે? થોડા શબ્દોમાં કહો.'),
    intro: row(
      '{purpose} There are {n} questions. I will ask one at a time.',
      '{purpose} इसमें {n} सवाल हैं। मैं एक-एक करके पूछूँगी।',
      '{purpose} Ismein {n} sawaal hain. Main ek-ek karke poochhungi.',
      '{purpose} இதில் {n} கேள்விகள் உள்ளன. ஒவ்வொன்றாகக் கேட்கிறேன்.',
      '{purpose} এতে {n}টি প্রশ্ন আছে। একটা একটা করে জিজ্ঞেস করব।',
      '{purpose} यात {n} प्रश्न आहेत. मी एक-एक करून विचारेन.',
      '{purpose} ఇందులో {n} ప్రశ్నలు ఉన్నాయి. ఒక్కొక్కటిగా అడుగుతాను.',
      '{purpose} ಇದರಲ್ಲಿ {n} ಪ್ರಶ್ನೆಗಳಿವೆ. ಒಂದೊಂದಾಗಿ ಕೇಳುತ್ತೇನೆ.',
      '{purpose} આમાં {n} પ્રશ્નો છે. હું એક પછી એક પૂછીશ.'),
    sensitive: row(
      'Some boxes are private: {names}. Please type them yourself. I will not listen to them.',
      'कुछ खाने निजी हैं: {names}। इन्हें आप ख़ुद टाइप करें। मैं इन्हें नहीं सुनूँगी।',
      'Kuch khaane private hain: {names}. Inhe aap khud type karein. Main inhe nahi sunungi.',
      'சில பெட்டிகள் தனிப்பட்டவை: {names}. அவற்றை நீங்களே தட்டச்சு செய்யுங்கள். நான் அவற்றைக் கேட்க மாட்டேன்.',
      'কিছু ঘর গোপন: {names}। এগুলো আপনি নিজে টাইপ করুন। আমি এগুলো শুনব না।',
      'काही रकाने खासगी आहेत: {names}. ते तुम्ही स्वतः टाइप करा. मी ते ऐकणार नाही.',
      'కొన్ని గడులు ప్రైవేట్: {names}. వాటిని మీరే టైప్ చేయండి. నేను వాటిని వినను.',
      'ಕೆಲವು ಬಾಕ್ಸ್‌ಗಳು ಖಾಸಗಿ: {names}. ಅವನ್ನು ನೀವೇ ಟೈಪ್ ಮಾಡಿ. ನಾನು ಅವನ್ನು ಕೇಳುವುದಿಲ್ಲ.',
      'કેટલાક ખાના ખાનગી છે: {names}. તે તમે જાતે ટાઇપ કરો. હું તે સાંભળીશ નહીં.'),
    notHeard: row(
      'I could not hear you properly. Could you say it again?',
      'मुझे ठीक से सुनाई नहीं दिया, क्या आप दोबारा बोल सकते हैं?',
      'Mujhe theek se sunai nahi diya, kya aap dobara bol sakte hain?',
      'எனக்கு சரியாகக் கேட்கவில்லை. மீண்டும் சொல்ல முடியுமா?',
      'আমি ঠিকমতো শুনতে পাইনি। আবার বলবেন?',
      'मला नीट ऐकू आलं नाही. पुन्हा सांगाल का?',
      'నాకు సరిగ్గా వినిపించలేదు. మళ్ళీ చెప్పగలరా?',
      'ನನಗೆ ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳುತ್ತೀರಾ?',
      'મને બરાબર સંભળાયું નહીં. ફરીથી કહેશો?'),
    stillThere: row(
      'Take your time. I will ask again.',
      'कोई जल्दी नहीं। मैं फिर से पूछती हूँ।',
      'Koi jaldi nahi. Main phir se poochhti hoon.',
      'அவசரம் இல்லை. மீண்டும் கேட்கிறேன்.',
      'তাড়া নেই। আমি আবার জিজ্ঞেস করছি।',
      'घाई नाही. मी पुन्हा विचारते.',
      'తొందర లేదు. మళ్ళీ అడుగుతాను.',
      'ಅವಸರವಿಲ್ಲ. ಮತ್ತೆ ಕೇಳುತ್ತೇನೆ.',
      'કોઈ ઉતાવળ નથી. હું ફરીથી પૂછું છું.'),
    pausedSilence: row(
      'I will wait. Tap the mic when you are ready.',
      'मैं इंतज़ार करती हूँ। तैयार हों तो माइक दबाइए।',
      'Main intezaar karti hoon. Taiyaar hon to mic dabaiye.',
      'நான் காத்திருக்கிறேன். தயாரானதும் மைக்கை அழுத்துங்கள்.',
      'আমি অপেক্ষা করছি। তৈরি হলে মাইক চাপুন।',
      'मी थांबते. तयार झाल्यावर माइक दाबा.',
      'నేను ఎదురుచూస్తాను. సిద్ధమయ్యాక మైక్ నొక్కండి.',
      'ನಾನು ಕಾಯುತ್ತೇನೆ. ಸಿದ್ಧವಾದಾಗ ಮೈಕ್ ಒತ್ತಿ.',
      'હું રાહ જોઉં છું. તૈયાર હો ત્યારે માઇક દબાવો.'),
    confirm: row(
      '{name}: {value}. Is that right?',
      '{name}: {value}। सही है?',
      '{name}: {value}. Sahi hai?',
      '{name}: {value}. சரியா?',
      '{name}: {value}। ঠিক আছে?',
      '{name}: {value}. बरोबर आहे का?',
      '{name}: {value}. సరైనదేనా?',
      '{name}: {value}. ಸರಿಯೇ?',
      '{name}: {value}. બરાબર છે?'),
    reAsk: row(
      'Okay, please tell me again.',
      'ठीक है, फिर से बताइए।',
      'Theek hai, phir se bataiye.',
      'சரி, மீண்டும் சொல்லுங்கள்.',
      'ঠিক আছে, আবার বলুন।',
      'ठीक आहे, पुन्हा सांगा.',
      'సరే, మళ్ళీ చెప్పండి.',
      'ಸರಿ, ಮತ್ತೆ ಹೇಳಿ.',
      'ઠીક છે, ફરીથી કહો.'),
    required: row(
      'This one is needed for the form.',
      'यह जानकारी फ़ॉर्म के लिए ज़रूरी है।',
      'Yeh jaankari form ke liye zaroori hai.',
      'இது படிவத்திற்கு அவசியம்.',
      'এটা ফর্মের জন্য দরকারি।',
      'ही माहिती फॉर्मसाठी आवश्यक आहे.',
      'ఇది ఫారానికి తప్పనిసరి.',
      'ಇದು ಫಾರ್ಮ್‌ಗೆ ಅಗತ್ಯ.',
      'આ માહિતી ફોર્મ માટે જરૂરી છે.'),
    skipped: row(
      'Okay, I will skip this one.',
      'ठीक है, इसे छोड़ देते हैं।',
      'Theek hai, ise chhod dete hain.',
      'சரி, இதைத் தவிர்க்கிறேன்.',
      'ঠিক আছে, এটা বাদ দিচ্ছি।',
      'ठीक आहे, हे सोडून देऊ.',
      'సరే, దీన్ని వదిలేద్దాం.',
      'ಸರಿ, ಇದನ್ನು ಬಿಡೋಣ.',
      'ઠીક છે, આ છોડી દઈએ.'),
    why: row(
      'This is asked because: {why}',
      'यह इसलिए पूछा जा रहा है: {why}',
      'Yeh isliye poocha ja raha hai: {why}',
      'இது ஏன் கேட்கப்படுகிறது: {why}',
      'এটা কেন জিজ্ঞেস করা হচ্ছে: {why}',
      'हे का विचारले जाते: {why}',
      'ఇది ఎందుకు అడుగుతున్నాం: {why}',
      'ಇದನ್ನು ಏಕೆ ಕೇಳಲಾಗುತ್ತಿದೆ: {why}',
      'આ કેમ પૂછાય છે: {why}'),
    noExplain: row(
      'This asks for your {name}.',
      'यहाँ आपका {name} पूछा गया है।',
      'Yahan aapka {name} poocha gaya hai.',
      'இங்கே உங்கள் {name} கேட்கப்படுகிறது.',
      'এখানে আপনার {name} জানতে চাওয়া হয়েছে।',
      'इथे तुमचे {name} विचारले आहे.',
      'ఇక్కడ మీ {name} అడుగుతున్నారు.',
      'ಇಲ್ಲಿ ನಿಮ್ಮ {name} ಕೇಳಲಾಗಿದೆ.',
      'અહીં તમારું {name} પૂછ્યું છે.'),
    checking: row(
      'One moment, let me check the website.',
      'एक पल, मैं वेबसाइट देख रही हूँ।',
      'Ek pal, main website dekh rahi hoon.',
      'ஒரு நிமிடம், இணையதளத்தைப் பார்க்கிறேன்.',
      'এক মুহূর্ত, আমি ওয়েবসাইটটা দেখছি।',
      'एक क्षण, मी वेबसाइट पाहते.',
      'ఒక్క క్షణం, వెబ్‌సైట్ చూస్తున్నాను.',
      'ಒಂದು ಕ್ಷಣ, ವೆಬ್‌ಸೈಟ್ ನೋಡುತ್ತಿದ್ದೇನೆ.',
      'એક ક્ષણ, હું વેબસાઇટ જોઉં છું.'),
    offerType: row(
      "Sorry, I am having trouble understanding. You can type it yourself, or ask someone to help. Say 'type', or say your answer again.",
      "माफ़ कीजिए, मुझे समझने में दिक्कत हो रही है। आप ख़ुद टाइप कर सकते हैं या किसी की मदद ले सकते हैं। 'टाइप' बोलिए, या जवाब फिर से बोलिए।",
      "Maaf kijiye, mujhe samajhne mein dikkat ho rahi hai. Aap khud type kar sakte hain ya kisi ki madad le sakte hain. 'Type' boliye, ya jawab phir se boliye.",
      "மன்னிக்கவும், எனக்குப் புரியவில்லை. நீங்களே தட்டச்சு செய்யலாம் அல்லது யாரிடமாவது உதவி கேட்கலாம். 'டைப்' என்று சொல்லுங்கள், அல்லது பதிலை மீண்டும் சொல்லுங்கள்.",
      "দুঃখিত, বুঝতে অসুবিধা হচ্ছে। আপনি নিজে টাইপ করতে পারেন বা কারও সাহায্য নিতে পারেন। 'টাইপ' বলুন, অথবা উত্তরটা আবার বলুন।",
      "माफ करा, मला समजायला अडचण येत आहे. तुम्ही स्वतः टाइप करू शकता किंवा कोणाची मदत घेऊ शकता. 'टाइप' म्हणा, किंवा उत्तर पुन्हा सांगा.",
      "క్షమించండి, నాకు అర్థం కావడం లేదు. మీరే టైప్ చేయవచ్చు లేదా ఎవరి సహాయమైనా తీసుకోవచ్చు. 'టైప్' అని చెప్పండి, లేదా జవాబు మళ్ళీ చెప్పండి.",
      "ಕ್ಷಮಿಸಿ, ನನಗೆ ಅರ್ಥವಾಗುತ್ತಿಲ್ಲ. ನೀವೇ ಟೈಪ್ ಮಾಡಬಹುದು ಅಥವಾ ಯಾರದಾದರೂ ಸಹಾಯ ಪಡೆಯಬಹುದು. 'ಟೈಪ್' ಎನ್ನಿ, ಅಥವಾ ಉತ್ತರವನ್ನು ಮತ್ತೆ ಹೇಳಿ.",
      "માફ કરશો, મને સમજવામાં તકલીફ પડે છે. તમે જાતે ટાઇપ કરી શકો અથવા કોઈની મદદ લઈ શકો. 'ટાઇપ' બોલો, અથવા જવાબ ફરીથી બોલો."),
    typeNow: row(
      'Please type it in the highlighted box, then press Done.',
      "कृपया चमकते हुए खाने में टाइप करें, फिर 'हो गया' दबाएँ।",
      "Kripya chamakte hue khaane mein type karein, phir 'Ho gaya' dabayein.",
      "ஒளிரும் பெட்டியில் தட்டச்சு செய்து, பிறகு 'முடிந்தது' அழுத்துங்கள்.",
      "উজ্জ্বল ঘরে টাইপ করুন, তারপর 'হয়ে গেছে' চাপুন।",
      "उजळलेल्या रकान्यात टाइप करा, मग 'झाले' दाबा.",
      "వెలుగుతున్న గడిలో టైప్ చేసి, తర్వాత 'అయిపోయింది' నొక్కండి.",
      "ಹೊಳೆಯುತ್ತಿರುವ ಬಾಕ್ಸ್‌ನಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ, ನಂತರ 'ಆಯಿತು' ಒತ್ತಿ.",
      "ચમકતા ખાનામાં ટાઇપ કરો, પછી 'થઈ ગયું' દબાવો."),
    readBack: row(
      'Let me read back your answers.',
      'अब मैं आपके जवाब पढ़कर सुनाती हूँ।',
      'Ab main aapke jawab padhkar sunati hoon.',
      'உங்கள் பதில்களை வாசிக்கிறேன்.',
      'এবার আপনার উত্তরগুলো পড়ে শোনাচ্ছি।',
      'आता मी तुमची उत्तरे वाचून दाखवते.',
      'ఇప్పుడు మీ జవాబులు చదివి వినిపిస్తాను.',
      'ಈಗ ನಿಮ್ಮ ಉತ್ತರಗಳನ್ನು ಓದಿ ಹೇಳುತ್ತೇನೆ.',
      'હવે હું તમારા જવાબો વાંચીને સંભળાવું છું.'),
    askSubmit: row(
      'Shall I submit the form now? Please say yes or no.',
      'क्या मैं अब फ़ॉर्म जमा कर दूँ? हाँ या ना बोलिए।',
      'Kya main ab form submit kar doon? Haan ya na boliye.',
      'இப்போது படிவத்தைச் சமர்ப்பிக்கட்டுமா? ஆம் அல்லது இல்லை என்று சொல்லுங்கள்.',
      'এখন কি ফর্মটা জমা দেব? হ্যাঁ বা না বলুন।',
      'आता फॉर्म जमा करू का? हो किंवा नाही म्हणा.',
      'ఇప్పుడు ఫారం సమర్పించమంటారా? అవును లేదా కాదు అని చెప్పండి.',
      'ಈಗ ಫಾರ್ಮ್ ಸಲ್ಲಿಸಲೇ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎನ್ನಿ.',
      'શું હવે ફોર્મ જમા કરું? હા કે ના કહો.'),
    submitted: row(
      'Done! Your form is being submitted.',
      'हो गया! आपका फ़ॉर्म जमा किया जा रहा है।',
      'Ho gaya! Aapka form submit kiya ja raha hai.',
      'முடிந்தது! உங்கள் படிவம் சமர்ப்பிக்கப்படுகிறது.',
      'হয়ে গেছে! আপনার ফর্ম জমা দেওয়া হচ্ছে।',
      'झाले! तुमचा फॉर्म जमा होत आहे.',
      'అయిపోయింది! మీ ఫారం సమర్పిస్తున్నాం.',
      'ಆಯಿತು! ನಿಮ್ಮ ಫಾರ್ಮ್ ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ.',
      'થઈ ગયું! તમારું ફોર્મ જમા થઈ રહ્યું છે.'),
    notSubmitted: row(
      'Okay, I have not submitted it. Tap Edit next to any answer, or tell me what to change.',
      "ठीक है, मैंने जमा नहीं किया। किसी भी जवाब के आगे 'बदलें' दबाइए, या बताइए क्या बदलना है।",
      "Theek hai, maine submit nahi kiya. Kisi bhi jawab ke aage 'Badlein' dabaiye, ya bataiye kya badalna hai.",
      "சரி, சமர்ப்பிக்கவில்லை. எந்த பதிலுக்கும் அருகில் 'மாற்று' அழுத்துங்கள், அல்லது என்ன மாற்ற வேண்டும் என்று சொல்லுங்கள்.",
      "ঠিক আছে, জমা দিইনি। যেকোনো উত্তরের পাশে 'বদলান' চাপুন, বা বলুন কী বদলাতে হবে।",
      "ठीक आहे, मी जमा केले नाही. कोणत्याही उत्तरापुढे 'बदला' दाबा, किंवा काय बदलायचे ते सांगा.",
      "సరే, సమర్పించలేదు. ఏ జవాబు పక్కనైనా 'మార్చు' నొక్కండి, లేదా ఏం మార్చాలో చెప్పండి.",
      "ಸರಿ, ಸಲ್ಲಿಸಿಲ್ಲ. ಯಾವುದೇ ಉತ್ತರದ ಪಕ್ಕ 'ಬದಲಿಸಿ' ಒತ್ತಿ, ಅಥವಾ ಏನು ಬದಲಿಸಬೇಕು ಎಂದು ಹೇಳಿ.",
      "ઠીક છે, મેં જમા નથી કર્યું. કોઈ પણ જવાબની બાજુમાં 'બદલો' દબાવો, અથવા શું બદલવું છે તે કહો."),
    stopped: row(
      'Okay, I have stopped. Tap the mic whenever you want to continue.',
      'ठीक है, मैं रुक गई। जब चाहें माइक दबाकर फिर शुरू करें।',
      'Theek hai, main ruk gayi. Jab chahein mic dabakar phir shuru karein.',
      'சரி, நிறுத்திவிட்டேன். தொடர விரும்பும்போது மைக்கை அழுத்துங்கள்.',
      'ঠিক আছে, থামলাম। আবার শুরু করতে মাইক চাপুন।',
      'ठीक आहे, मी थांबले. पुन्हा सुरू करायला माइक दाबा.',
      'సరే, ఆపేశాను. మళ్ళీ మొదలుపెట్టాలంటే మైక్ నొక్కండి.',
      'ಸರಿ, ನಿಲ್ಲಿಸಿದೆ. ಮುಂದುವರಿಸಲು ಮೈಕ್ ಒತ್ತಿ.',
      'ઠીક છે, હું અટકી ગઈ. ફરી શરૂ કરવા માઇક દબાવો.'),
    langChanged: row(
      'Okay, I will speak in English now.',
      'ठीक है, अब मैं हिन्दी में बोलूँगी।',
      'Theek hai, ab main Hinglish mein bolungi.',
      'சரி, இனி தமிழில் பேசுகிறேன்.',
      'ঠিক আছে, এখন থেকে বাংলায় বলব।',
      'ठीक आहे, आता मी मराठीत बोलेन.',
      'సరే, ఇక తెలుగులో మాట్లాడతాను.',
      'ಸರಿ, ಇನ್ನು ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡುತ್ತೇನೆ.',
      'ઠીક છે, હવે હું ગુજરાતીમાં બોલીશ.'),
    askFor: row(
      'Please tell me: {name}.',
      'कृपया बताइए: {name}।',
      'Kripya bataiye: {name}.',
      'தயவுசெய்து சொல்லுங்கள்: {name}.',
      'দয়া করে বলুন: {name}।',
      'कृपया सांगा: {name}.',
      'దయచేసి చెప్పండి: {name}.',
      'ದಯವಿಟ್ಟು ಹೇಳಿ: {name}.',
      'કૃપા કરીને કહો: {name}.'),
    askYesNo: row(
      '{name}. Yes or no?',
      '{name}। हाँ या ना?',
      '{name}. Haan ya na?',
      '{name}. ஆம் அல்லது இல்லை?',
      '{name}। হ্যাঁ না না?',
      '{name}. हो की नाही?',
      '{name}. అవునా కాదా?',
      '{name}. ಹೌದೋ ಇಲ್ಲವೋ?',
      '{name}. હા કે ના?'),
    choose: row(
      'Choose one: {options}.',
      'इनमें से एक चुनिए: {options}।',
      'Inmein se ek chuniye: {options}.',
      'இவற்றில் ஒன்றைத் தேர்ந்தெடுங்கள்: {options}.',
      'এর মধ্যে একটা বেছে নিন: {options}।',
      'यापैकी एक निवडा: {options}.',
      'వీటిలో ఒకటి ఎంచుకోండి: {options}.',
      'ಇವುಗಳಲ್ಲಿ ಒಂದನ್ನು ಆರಿಸಿ: {options}.',
      'આમાંથી એક પસંદ કરો: {options}.'),
    typeSensitiveFirst: row(
      'Before I submit, please type these yourself in the boxes marked with a lock: {names}. Then press Done.',
      "जमा करने से पहले, ताले वाले खानों में ये ख़ुद टाइप करें: {names}। फिर 'हो गया' दबाएँ।",
      "Submit karne se pehle, taale waale khaanon mein yeh khud type karein: {names}. Phir 'Ho gaya' dabayein.",
      "சமர்ப்பிக்கும் முன், பூட்டு குறியுள்ள பெட்டிகளில் இவற்றை நீங்களே தட்டச்சு செய்யுங்கள்: {names}. பிறகு 'முடிந்தது' அழுத்துங்கள்.",
      "জমা দেওয়ার আগে, তালা চিহ্নের ঘরে এগুলো নিজে টাইপ করুন: {names}। তারপর 'হয়ে গেছে' চাপুন।",
      "जमा करण्याआधी, कुलूप असलेल्या रकान्यांत हे स्वतः टाइप करा: {names}. मग 'झाले' दाबा.",
      "సమర్పించే ముందు, తాళం గుర్తు ఉన్న గడుల్లో వీటిని మీరే టైప్ చేయండి: {names}. తర్వాత 'అయిపోయింది' నొక్కండి.",
      "ಸಲ್ಲಿಸುವ ಮೊದಲು, ಬೀಗದ ಗುರುತಿರುವ ಬಾಕ್ಸ್‌ಗಳಲ್ಲಿ ಇವನ್ನು ನೀವೇ ಟೈಪ್ ಮಾಡಿ: {names}. ನಂತರ 'ಆಯಿತು' ಒತ್ತಿ.",
      "જમા કરતા પહેલા, તાળાવાળા ખાનામાં આ જાતે ટાઇપ કરો: {names}. પછી 'થઈ ગયું' દબાવો."),
    missing: row(
      'This still needs an answer: {name}.',
      'यह अभी भरना बाकी है: {name}।',
      'Yeh abhi bharna baaki hai: {name}.',
      'இது இன்னும் நிரப்பப்படவில்லை: {name}.',
      'এটা এখনও পূরণ বাকি: {name}।',
      'हे अजून भरायचे आहे: {name}.',
      'ఇది ఇంకా నింపాలి: {name}.',
      'ಇದನ್ನು ಇನ್ನೂ ತುಂಬಬೇಕು: {name}.',
      'આ હજી ભરવાનું બાકી છે: {name}.'),
  };

  // On-screen labels.
  const U = {
    listening: row('Listening… speak now', 'सुन रही हूँ… अब बोलिए', 'Sun rahi hoon… ab boliye', 'கேட்கிறேன்… இப்போது பேசுங்கள்', 'শুনছি… এখন বলুন', 'ऐकते आहे… आता बोला', 'వింటున్నాను… ఇప్పుడు మాట్లాడండి', 'ಕೇಳುತ್ತಿದ್ದೇನೆ… ಈಗ ಮಾತನಾಡಿ', 'સાંભળું છું… હવે બોલો'),
    thinking: row('Understanding…', 'समझ रही हूँ…', 'Samajh rahi hoon…', 'புரிந்துகொள்கிறேன்…', 'বুঝছি…', 'समजून घेते आहे…', 'అర్థం చేసుకుంటున్నాను…', 'ಅರ್ಥಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ…', 'સમજું છું…'),
    speaking: row('Speaking…', 'बोल रही हूँ…', 'Bol rahi hoon…', 'பேசுகிறேன்…', 'বলছি…', 'बोलते आहे…', 'మాట్లాడుతున్నాను…', 'ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ…', 'બોલું છું…'),
    paused: row('Paused', 'रुका हुआ', 'Ruka hua', 'இடைநிறுத்தம்', 'থামানো', 'थांबवले', 'ఆపబడింది', 'ವಿರಾಮ', 'અટકાવ્યું'),
    idle: row('Tap the mic to start', 'शुरू करने के लिए माइक दबाएँ', 'Shuru karne ke liye mic dabayein', 'தொடங்க மைக்கை அழுத்துங்கள்', 'শুরু করতে মাইক চাপুন', 'सुरू करायला माइक दाबा', 'మొదలుపెట్టడానికి మైక్ నొక్కండి', 'ಪ್ರಾರಂಭಿಸಲು ಮೈಕ್ ಒತ್ತಿ', 'શરૂ કરવા માઇક દબાવો'),
    youSaid: row('You said:', 'आपने कहा:', 'Aapne kaha:', 'நீங்கள் சொன்னது:', 'আপনি বললেন:', 'तुम्ही म्हणालात:', 'మీరు చెప్పింది:', 'ನೀವು ಹೇಳಿದ್ದು:', 'તમે કહ્યું:'),
    repeat: row('Repeat', 'दोबारा', 'Dobara', 'மீண்டும்', 'আবার', 'पुन्हा', 'మళ్ళీ', 'ಮತ್ತೆ', 'ફરીથી'),
    pause: row('Pause', 'रोकें', 'Rokein', 'நிறுத்து', 'থামান', 'थांबवा', 'ఆపు', 'ವಿರಾಮ', 'રોકો'),
    resume: row('Resume', 'जारी रखें', 'Jaari rakhein', 'தொடர்', 'চালু করুন', 'पुढे चला', 'కొనసాగించు', 'ಮುಂದುವರಿಸಿ', 'ચાલુ રાખો'),
    stop: row('Stop', 'बंद करें', 'Band karein', 'முடி', 'বন্ধ', 'बंद करा', 'ముగించు', 'ನಿಲ್ಲಿಸಿ', 'બંધ કરો'),
    type: row('Type instead', 'टाइप करें', 'Type karein', 'தட்டச்சு', 'টাইপ করুন', 'टाइप करा', 'టైప్ చేయండి', 'ಟೈಪ್ ಮಾಡಿ', 'ટાઇપ કરો'),
    tryVoice: row('Try again by voice', 'फिर से बोलकर', 'Phir se bolkar', 'மீண்டும் பேசி', 'আবার বলে', 'पुन्हा बोलून', 'మళ్ళీ మాట్లాడి', 'ಮತ್ತೆ ಮಾತನಾಡಿ', 'ફરી બોલીને'),
    done: row('Done', 'हो गया', 'Ho gaya', 'முடிந்தது', 'হয়ে গেছে', 'झाले', 'అయిపోయింది', 'ಆಯಿತು', 'થઈ ગયું'),
    edit: row('Edit', 'बदलें', 'Badlein', 'மாற்று', 'বদলান', 'बदला', 'మార్చు', 'ಬದಲಿಸಿ', 'બદલો'),
    submit: row('Yes, submit', 'हाँ, जमा करें', 'Haan, submit karein', 'ஆம், சமர்ப்பி', 'হ্যাঁ, জমা দিন', 'हो, जमा करा', 'అవును, సమర్పించు', 'ಹೌದು, ಸಲ್ಲಿಸಿ', 'હા, જમા કરો'),
    summary: row('Your answers', 'आपके जवाब', 'Aapke jawab', 'உங்கள் பதில்கள்', 'আপনার উত্তর', 'तुमची उत्तरे', 'మీ జవాబులు', 'ನಿಮ್ಮ ಉತ್ತರಗಳು', 'તમારા જવાબો'),
    typedByYou: row('Typed by you', 'आपने टाइप किया', 'Aapne type kiya', 'நீங்கள் தட்டச்சு செய்தது', 'আপনি টাইপ করেছেন', 'तुम्ही टाइप केले', 'మీరు టైప్ చేశారు', 'ನೀವು ಟೈಪ್ ಮಾಡಿದ್ದು', 'તમે ટાઇપ કર્યું'),
    notYet: row('Not filled yet', 'अभी खाली', 'Abhi khaali', 'இன்னும் நிரப்பவில்லை', 'এখনও খালি', 'अजून रिकामे', 'ఇంకా ఖాళీ', 'ಇನ್ನೂ ಖಾಲಿ', 'હજી ખાલી'),
    skippedV: row('Skipped', 'छोड़ा', 'Chhoda', 'தவிர்க்கப்பட்டது', 'বাদ', 'सोडले', 'వదిలేశాం', 'ಬಿಟ್ಟಿದೆ', 'છોડ્યું'),
    lock: row('🔒 Type this yourself', '🔒 इसे ख़ुद टाइप करें', '🔒 Ise khud type karein', '🔒 இதை நீங்களே தட்டச்சு செய்யுங்கள்', '🔒 এটা নিজে টাইপ করুন', '🔒 हे स्वतः टाइप करा', '🔒 దీన్ని మీరే టైప్ చేయండి', '🔒 ಇದನ್ನು ನೀವೇ ಟೈಪ್ ಮಾಡಿ', '🔒 આ જાતે ટાઇપ કરો'),
    badgeFile: row("📄 From the site's FormSaathi file", '📄 साइट की फ़ाइल से', '📄 Site ki file se', '📄 தளத்தின் கோப்பிலிருந்து', '📄 সাইটের ফাইল থেকে', '📄 साइटच्या फाइलमधून', '📄 సైట్ ఫైల్ నుండి', '📄 ಸೈಟ್ ಫೈಲ್‌ನಿಂದ', '📄 સાઇટની ફાઇલમાંથી'),
    badgeWeb: row('🔎 Checked on the live website', '🔎 लाइव वेबसाइट से जाँचा', '🔎 Live website se jaancha'),
    badgeSite: row('🌐 From the website', '🌐 वेबसाइट से', '🌐 Website se', '🌐 இணையதளத்திலிருந்து', '🌐 ওয়েবসাইট থেকে', '🌐 वेबसाइटवरून', '🌐 వెబ్‌సైట్ నుండి', '🌐 ವೆಬ್‌ಸೈಟ್‌ನಿಂದ', '🌐 વેબસાઇટમાંથી'),
    badgeUser: row('🗣 From you', '🗣 आपसे', '🗣 Aapse', '🗣 உங்களிடமிருந்து', '🗣 আপনার কাছ থেকে', '🗣 तुमच्याकडून', '🗣 మీ నుండి', '🗣 ನಿಮ್ಮಿಂದ', '🗣 તમારી પાસેથી'),
    badgeLabels: row('🏷 From the form labels only', '🏷 सिर्फ़ फ़ॉर्म से', '🏷 Sirf form se', '🏷 படிவத்திலிருந்து மட்டும்', '🏷 শুধু ফর্ম থেকে', '🏷 फक्त फॉर्ममधून', '🏷 ఫారం నుండి మాత్రమే', '🏷 ಫಾರ್ಮ್‌ನಿಂದ ಮಾತ್ರ', '🏷 માત્ર ફોર્મમાંથી'),
    micLabel: row('Fill by talking', 'बोलकर भरें', 'Bolkar bharein', 'பேசி நிரப்பு', 'বলে পূরণ করুন', 'बोलून भरा', 'మాట్లాడి నింపండి', 'ಮಾತನಾಡಿ ತುಂಬಿ', 'બોલીને ભરો'),
    yes: row('Yes', 'हाँ', 'Haan', 'ஆம்', 'হ্যাঁ', 'हो', 'అవును', 'ಹೌದು', 'હા'),
    no: row('No', 'नहीं', 'Nahi', 'இல்லை', 'না', 'नाही', 'కాదు', 'ಇಲ್ಲ', 'ના'),
    privacy: row(
      '🔒 Nothing is saved after you leave this page. Passwords, OTPs, card and Aadhaar numbers are never heard or stored.',
      '🔒 पेज छोड़ने के बाद कुछ भी सेव नहीं रहता। पासवर्ड, OTP, कार्ड और आधार नंबर कभी सुने या रखे नहीं जाते।',
      '🔒 Page chhodne ke baad kuch bhi save nahi rehta. Password, OTP, card aur Aadhaar number kabhi sune ya rakhe nahi jaate.',
      '🔒 இந்தப் பக்கத்தை விட்டதும் எதுவும் சேமிக்கப்படாது. கடவுச்சொல், OTP, அட்டை, ஆதார் எண்கள் கேட்கப்படவோ சேமிக்கப்படவோ மாட்டாது.',
      '🔒 পাতা ছাড়ার পরে কিছুই রাখা হয় না। পাসওয়ার্ড, OTP, কার্ড ও আধার নম্বর কখনো শোনা বা রাখা হয় না।',
      '🔒 पान सोडल्यावर काहीही जतन होत नाही. पासवर्ड, OTP, कार्ड आणि आधार क्रमांक कधीही ऐकले किंवा ठेवले जात नाहीत.',
      '🔒 పేజీ వదిలాక ఏదీ సేవ్ కాదు. పాస్‌వర్డ్, OTP, కార్డ్, ఆధార్ నంబర్లు ఎప్పుడూ వినబడవు, దాచబడవు.',
      '🔒 ಪುಟ ಬಿಟ್ಟ ನಂತರ ಏನೂ ಉಳಿಯುವುದಿಲ್ಲ. ಪಾಸ್‌ವರ್ಡ್, OTP, ಕಾರ್ಡ್ ಮತ್ತು ಆಧಾರ್ ಸಂಖ್ಯೆಗಳನ್ನು ಎಂದಿಗೂ ಕೇಳುವುದಿಲ್ಲ, ಇಡುವುದಿಲ್ಲ.',
      '🔒 પાનું છોડ્યા પછી કંઈ સાચવાતું નથી. પાસવર્ડ, OTP, કાર્ડ અને આધાર નંબર ક્યારેય સંભળાતા કે સચવાતા નથી.'),
    noKey: row(
      'Groq API key not set. Add GROQ_API_KEY to the .env file next to the helper, restart it, then tap the mic again.',
      'Groq API key सेट नहीं है। helper के पास .env फ़ाइल में GROQ_API_KEY डालें, उसे फिर से चालू करें, फिर mic दबाएँ।',
      'Groq API key set nahi hai. Helper ke paas .env file mein GROQ_API_KEY daalein, use phir se chalu karein, phir mic dabayein.'),
    serverDown: row(
      'The FormSaathi helper is not running on this computer. Run start.ps1, then tap the mic again.',
      'फ़ॉर्मसाथी हेल्पर इस कंप्यूटर पर चालू नहीं है। start.ps1 चलाएँ, फिर माइक दबाएँ।',
      'FormSaathi helper is computer par chalu nahi hai. start.ps1 chalayein, phir mic dabayein.'),
    micDenied: row(
      'Please allow the microphone in the tab that just opened, then tap the mic again.',
      'जो टैब अभी खुला है उसमें माइक की अनुमति दें, फिर माइक दबाएँ।',
      'Jo tab abhi khula hai usmein mic ki anumati dein, phir mic dabayein.'),
    noVoice: row(
      'No voice for this language on this computer yet. Please read the text on screen.',
      'इस भाषा की आवाज़ अभी इस कंप्यूटर पर नहीं है। कृपया स्क्रीन पर पढ़ें।',
      'Is bhasha ki awaaz abhi is computer par nahi hai. Kripya screen par padhein.'),
    chooseLang: row('Choose your language · अपनी भाषा चुनें'),
    noForm: row('No form found on this page.', 'इस पेज पर कोई फ़ॉर्म नहीं मिला।', 'Is page par koi form nahi mila.'),
  };

  // ---------------- quick voice commands (checked before asking the LLM, for speed)
  const DIGITS = '०१२३४५६७८९০১২৩৪৫৬৭৮৯૦૧૨૩૪૫૬૭૮૯౦౧౨౩౪౫౬౭౮౯೦೧೨೩೪೫೬೭೮೯௦௧௨௩௪௫௬௭௮௯';
  const toAscii = (s) => String(s).replace(/[०-९০-৯૦-૯౦-౯೦-೯௦-௯]/g, (d) => String(DIGITS.indexOf(d) % 10));
  const norm = (s) => toAscii(String(s || '').toLowerCase())
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

  const words = (s) => new Set(s.split(/\s+/));
  const YES = words('haan han ha haa haanji hanji ji yes yeah yep yup ya sahi theek thik ok okay correct right bilkul sure confirm हाँ हां हा हाँजी जी सही ठीक बिल्कुल ओके यस ஆம் ஆமா சரி হ্যাঁ হ্যা ঠিক हो होय बरोबर అవును సరే ಹೌದು ಸರಿ હા બરાબર ખરું');
  const NO = words('nahi nahin nahi na no nope galat wrong mat नहीं नही ना गलत ग़लत மத இல்லை தவறு না ভুল नाही चूक కాదు లేదు తప్పు ಇಲ್ಲ ತಪ್ಪು ના ખોટું');
  const FILLER = words('hai है ji जी please to toh the it is that its yes this ho kar karo kar do dijiye kijiye karein करो कर दो दीजिए कीजिए करें submit jama जमा aage chalo bilkul एकदम ekdam ஆ আছে आहे ఉంది ಇದೆ છે');

  const only = (s, set) => { const t = norm(s).split(' ').filter(Boolean); return t.length > 0 && t.length <= 6 && t.every((w) => set.has(w) || FILLER.has(w)) && t.some((w) => set.has(w)); };
  const isYes = (s) => only(s, YES);
  const isNo = (s) => only(s, NO);

  const CMD = [
    ['explain', /(what does (this|it|that) mean|what is (this|that)|meaning|matlab|मतलब|samajh nahi|samjha nahi|समझ नहीं|explain|kya hota|क्या होता|(ye|yeh) kya hai|kya hai (ye|yeh)|यह क्या है|ये क्या है|kahan (milega|milta|se)|कहाँ (मिलेगा|मिलता|से)|कहां (मिलेगा|मिलता|से)|where (do|can|will) i (find|get)|அர்த்தம்|புரியவில்லை|মানে কী|বুঝিনি|अर्थ काय|समजले नाही|అర్థం|ಅರ್ಥ|અર્થ|સમજાયું નહીં)/],
    ['repeat', /^(repeat|again|say (it )?again|once more|pardon|dobara|dubara|phir se|fir se|फिर से|दोबारा|kya bola|क्या बोला|மீண்டும்|আবার|पुन्हा|మళ్ళీ|ಮತ್ತೆ|ફરીથી)( bolo| boliye| please| bataiye| बोलो| बोलिए| बताइए| sunao| सुनाओ)?$/],
    ['back', /^(go back|back|previous( question)?|pichhla|pichla|peeche|piche|wapas|पिछला|पीछे|वापस|pichhla sawaal|पिछला सवाल|பின்னால்|আগের|मागे|మునుపటి|ಹಿಂದೆ|પાછળ)( jao| chalo| जाओ| चलो| please)?$/],
    ['skip', /^(skip|skip (it|this|karo|kar do)|next|chhodo|chhod do|aage|aage badho|छोड़ो|छोड़ दो|छोड़ दीजिए|आगे|आगे बढ़ो|தவிர்|বাদ দিন|सोडा|వదిలేయి|ಬಿಡಿ|છોડો)$/],
    ['not_applicable', /(not applicable|doesn t apply|does not apply|lagu nahi|लागू नहीं|n a$|mere paas nahi hai|मेरे पास नहीं है)/],
    ['stop', /^(stop|stop it|band karo|band|ruko|ruk jao|बंद करो|बंद|रुको|रुक जाओ|நிறுத்து|থামো|थांबा|ఆపు|ನಿಲ್ಲಿಸು|બંધ કરો)$/],
    ['type_myself', /(type kar|type karunga|type karungi|khud likh|main likh|i ll type|i will type|let me type|type (it )?myself|^type$|टाइप|ख़ुद लिख|खुद लिख|டைப்|টাইপ|టైప్|ಟೈಪ್|ટાઇપ)/],
  ];
  const command = (s) => { const n = norm(s); if (!n || n.split(' ').length > 9) return null; const hit = CMD.find(([, rx]) => rx.test(n)); return hit ? hit[0] : null; };

  const LANG_WORDS = {
    hi: ['hindi', 'हिंदी', 'हिन्दी'], en: ['english', 'angrezi', 'इंग्लिश', 'अंग्रेज़ी', 'अंग्रेजी'], hinglish: ['hinglish', 'हिंग्लिश'],
    ta: ['tamil', 'तमिल', 'தமிழ்', 'தமிழில்'], bn: ['bengali', 'bangla', 'बंगाली', 'বাংলা', 'বাংলায়'], mr: ['marathi', 'मराठी', 'मराठीत'],
    te: ['telugu', 'तेलुगु', 'తెలుగు', 'తెలుగులో'], kn: ['kannada', 'कन्नड़', 'कन्नड', 'ಕನ್ನಡ', 'ಕನ್ನಡದಲ್ಲಿ'], gu: ['gujarati', 'गुजराती', 'ગુજરાતી', 'ગુજરાતીમાં'],
  };
  const SWITCH = /(mein|me|mai|में|bolo|बोलो|boliye|बोलिए|baat|बात|speak|talk|language|bhasha|भाषा|please|change|badlo|बदलो|switch|il|ில்|லேயே|য়|त|లో|ದಲ್ಲಿ|માં)/;
  const langMentioned = (s) => { const n = norm(s); return Object.values(LANG_WORDS).some((names) => names.some((w) => n.includes(w))); };
  const langSwitch = (s) => {
    const n = norm(s);
    if (!n || n.split(' ').length > 7) return null;
    for (const [code, names] of Object.entries(LANG_WORDS)) {
      if (names.some((w) => n.includes(w)) && (SWITCH.test(n) || n.split(' ').length <= 2)) return code;
    }
    return null;
  };

  // Devanagari -> everyday Roman Hindi ("आपका नाम क्या है?" -> "aapka naam kya hai?"), used to show Hinglish.
  const DV = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o' };
  const DM = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
  const DC = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f' };
  const NUKTA = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'r', 'ढ': 'rh', 'फ': 'f' };
  function romanWord(word) {
    const w = word.normalize('NFD'); // split precomposed nukta letters (क़ -> क + ़)
    const u = []; // units: { c: consonant|'' , v: vowel string|null (null = inherent a), x: '' (virama) }
    for (let i = 0; i < w.length; i++) {
      const ch = w[i];
      if (DC[ch] != null) {
        let c = DC[ch];
        if (w[i + 1] === '़') { c = NUKTA[ch] || c; i++; }
        u.push({ c, v: null });
      } else if (DM[ch] != null && u.length && u[u.length - 1].c) u[u.length - 1].v = DM[ch];
      else if (ch === '्' && u.length) u[u.length - 1].v = '';
      else if (DV[ch] != null) u.push({ c: '', v: DV[ch] });
      else if ((ch === 'ं' || ch === 'ँ') && u.length) {
        const last = u[u.length - 1];
        if (last.v == null) last.v = 'a';
        last.n = 'n';
      } else if (ch === 'ः' && u.length) u[u.length - 1].h = 'h';
      else u.push({ raw: ch === '।' ? '.' : ch });
    }
    // Schwa deletion, right to left: drop the final inherent 'a', and a medial one between two vowels.
    const hasV = (x) => x && (x.raw == null) && (x.v == null ? !x.drop : x.v !== '');
    for (let i = u.length - 1; i >= 0; i--) {
      const x = u[i];
      if (!x.c || x.v != null) continue;
      const next = u[i + 1];
      if (!next || next.raw != null) { if (i > 0) x.drop = true; continue; }
      if (i > 0 && hasV(u[i - 1]) && next.c && hasV(next)) x.drop = true;
    }
    let out = '';
    u.forEach((x, i) => {
      if (x.raw != null) { out += x.raw; return; }
      let v = x.v == null ? (x.drop ? '' : 'a') : x.v;
      const end = !u[i + 1] || u[i + 1].raw != null;
      if (end && !x.n) v = { aa: 'a', ee: 'i', oo: 'u' }[v] || v; // "kya", "ki", "hu"
      let n = x.n || '';
      if (n && u[i + 1] && ['p', 'ph', 'b', 'bh', 'm'].includes(u[i + 1].c)) n = 'm';
      out += x.c + v + n + (x.h || '');
    });
    return out;
  }
  const toRoman = (s) => {
    const r = String(s || '').replace(/[ऀ-ॿ]+/g, romanWord);
    return r.replace(/(^|[.?!]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase());
  };

  function fill(str, vars = {}) { return String(str || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')); }
  function t(key, lang, vars = {}) {
    const p = P[key] || {};
    const text = fill(p[lang] || p.en, vars);
    const sayVars = { ...vars };
    for (const k of Object.keys(vars)) if (vars[`${k}Say`] != null) sayVars[k] = vars[`${k}Say`];
    const say = lang === 'hinglish' ? fill(p.hi, sayVars) : fill(p[lang] || p.en, sayVars);
    return { text, say };
  }
  const ui = (key, lang) => (U[key] && (U[key][lang] || U[key].en)) || key;
  const join = (...msgs) => ({ text: msgs.map((m) => m.text).filter(Boolean).join(' '), say: msgs.map((m) => m.say ?? m.text).filter(Boolean).join(' ') });

  globalThis.FS_I18N = { LANGS, t, ui, join, norm, toAscii, toRoman, isYes, isNo, command, langSwitch, langMentioned };
})();
