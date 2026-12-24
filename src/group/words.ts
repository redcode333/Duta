// The group page in the reader's language. Each row is en, es, tl, ar, zh, ko, hi.
export const LANGS = ["en", "es", "tl", "ar", "zh", "ko", "hi"] as const;
export type Lang = (typeof LANGS)[number];
export const OWN_NAME: Record<Lang, string> = {
  en: "English", es: "Español", tl: "Tagalog", ar: "العربية", zh: "中文", ko: "한국어", hi: "हिन्दी",
};
export const SCAN: Record<Lang, string> = {
  en: "Scan to join", es: "Escanea para unirte", tl: "I-scan para sumali", ar: "امسح الرمز للانضمام",
  zh: "扫码加入", ko: "스캔하여 참여하기", hi: "जुड़ने के लिए स्कैन करें",
};

const ROWS = {
  joinTitle: ["Join {name}", "Únete a {name}", "Sumali sa {name}", "انضم إلى {name}", "加入 {name}", "{name}에 참여하기", "{name} से जुड़ें"],
  pickLanguage: ["Pick the language you want to hear.", "Elige el idioma que quieres oír.", "Piliin ang wikang gusto mong marinig.", "اختر اللغة التي تريد سماعها.", "选择你想听的语言。", "듣고 싶은 언어를 고르세요.", "वह भाषा चुनें जिसमें आप सुनना चाहते हैं।"],
  nickname: ["Your nickname in this group", "Tu apodo en este grupo", "Ang palayaw mo sa grupong ito", "لقبك في هذه المجموعة", "你在本群的昵称", "이 그룹에서 쓸 별명", "इस समूह में आपका उपनाम"],
  askToJoin: ["Ask to join", "Pedir unirme", "Humiling na sumali", "اطلب الانضمام", "申请加入", "참여 요청", "जुड़ने का अनुरोध करें"],
  join: ["Join", "Unirme", "Sumali", "انضم", "加入", "참여", "जुड़ें"],
  welcomeBack: ["Welcome back, {name}. This browser will now be yours in the group.", "Hola de nuevo, {name}. Este navegador será ahora el tuyo en el grupo.", "Maligayang pagbabalik, {name}. Ang browser na ito na ang gagamitin mo sa grupo.", "أهلًا بعودتك يا {name}. سيصبح هذا المتصفح متصفحك في المجموعة.", "欢迎回来，{name}。从现在起这个浏览器代表你。", "다시 오신 것을 환영합니다, {name}. 이제 이 브라우저를 사용합니다.", "वापसी पर स्वागत है, {name}। अब समूह में यही ब्राउज़र आपका होगा।"],
  privacy: ["Encrypted on the way. Dūta reads each message to translate and check it. Only the people you choose receive it. Messages are deleted after 7 days.", "Cifrado en el camino. Dūta lee cada mensaje para traducirlo y comprobarlo. Solo lo reciben las personas que eliges. Los mensajes se borran a los 7 días.", "Naka-encrypt habang ipinapadala. Binabasa ng Dūta ang bawat mensahe para isalin at suriin ito. Ang mga pinili mo lang ang makakatanggap. Binubura ang mga mensahe pagkalipas ng 7 araw.", "مشفّر أثناء النقل. تقرأ Dūta كل رسالة لترجمتها والتحقق منها. لا يستلمها إلا من تختارهم. تُحذف الرسائل بعد 7 أيام.", "传输过程中加密。Dūta 会读取每条消息以便翻译和核对。只有你选择的人会收到。消息在 7 天后删除。", "전송 중에는 암호화됩니다. Dūta는 번역하고 확인하기 위해 각 메시지를 읽습니다. 선택한 사람만 받습니다. 메시지는 7일 후 삭제됩니다.", "रास्ते में एन्क्रिप्टेड। Dūta हर संदेश को अनुवाद और जाँच के लिए पढ़ता है। केवल आपके चुने हुए लोग इसे पाते हैं। संदेश 7 दिन बाद हटा दिए जाते हैं।"],
  noApp: ["No app and no phone number needed.", "Sin aplicación y sin número de teléfono.", "Hindi kailangan ng app o numero ng telepono.", "لا حاجة إلى تطبيق ولا رقم هاتف.", "不需要应用，也不需要电话号码。", "앱도 전화번호도 필요 없습니다.", "किसी ऐप या फ़ोन नंबर की ज़रूरत नहीं।"],
  codeGone: ["This code no longer works. Ask an admin for a new one.", "Este código ya no funciona. Pide otro a un administrador.", "Hindi na gumagana ang code na ito. Humingi ng bago sa admin.", "هذا الرمز لم يعد يعمل. اطلب رمزًا جديدًا من أحد المشرفين.", "这个二维码已失效。请向管理员要一个新的。", "이 코드는 더 이상 작동하지 않습니다. 관리자에게 새 코드를 요청하세요.", "यह कोड अब काम नहीं करता। किसी एडमिन से नया कोड माँगें।"],
  waitingIn: ["You asked to join {name}. An admin has to let you in. This page will change by itself.", "Has pedido unirte a {name}. Un administrador tiene que dejarte entrar. Esta página cambiará sola.", "Humiling kang sumali sa {name}. Kailangan kang papasukin ng admin. Kusang magbabago ang pahinang ito.", "طلبت الانضمام إلى {name}. يجب أن يسمح لك أحد المشرفين بالدخول. ستتغير هذه الصفحة من تلقاء نفسها.", "你已申请加入 {name}，需要管理员同意。本页面会自动更新。", "{name} 참여를 요청했습니다. 관리자가 승인해야 합니다. 이 화면은 저절로 바뀝니다.", "आपने {name} से जुड़ने का अनुरोध किया है। किसी एडमिन को आपको अंदर आने देना होगा। यह पेज अपने आप बदल जाएगा।"],
  removed: ["You were removed from {name}. You will not get new messages. Ask an admin for a new code if this is a mistake.", "Te quitaron de {name}. No recibirás mensajes nuevos. Si es un error, pide un código nuevo a un administrador.", "Inalis ka sa {name}. Wala ka nang matatanggap na bagong mensahe. Kung mali ito, humingi ng bagong code sa admin.", "تمت إزالتك من {name}. لن تصلك رسائل جديدة. إن كان ذلك خطأ فاطلب رمزًا جديدًا من أحد المشرفين.", "你已被移出 {name}，不会再收到新消息。如果有误，请向管理员要新的二维码。", "{name}에서 내보내졌습니다. 새 메시지를 받지 않습니다. 실수라면 관리자에게 새 코드를 요청하세요.", "आपको {name} से हटा दिया गया है। नए संदेश नहीं मिलेंगे। अगर यह गलती है तो एडमिन से नया कोड माँगें।"],
  forget: ["Remove from this list", "Quitar de esta lista", "Alisin sa listahan", "أزل من هذه القائمة", "从列表中移除", "목록에서 지우기", "इस सूची से हटाएँ"],
  loading: ["Loading…", "Cargando…", "Naglo-load…", "جارٍ التحميل…", "加载中…", "불러오는 중…", "लोड हो रहा है…"],
  offline: ["You are offline. Messages will arrive when you are back.", "Sin conexión. Los mensajes llegarán cuando vuelvas.", "Offline ka. Darating ang mga mensahe pagbalik mo.", "أنت غير متصل. ستصل الرسائل عند عودة الاتصال.", "你已离线。恢复连接后会收到消息。", "오프라인입니다. 연결되면 메시지가 도착합니다.", "आप ऑफ़लाइन हैं। वापस जुड़ते ही संदेश आ जाएँगे।"],
  broken: ["Something went wrong on this page. Reload to try again.", "Algo falló en esta página. Recarga para intentarlo otra vez.", "May nangyaring mali sa pahina. I-reload para subukan ulit.", "حدث خطأ في هذه الصفحة. أعد تحميلها للمحاولة مجددًا.", "页面出错了。请刷新重试。", "페이지에 문제가 생겼습니다. 새로고침하세요.", "इस पेज में कुछ गड़बड़ हुई। दोबारा कोशिश के लिए रीलोड करें।"],
  reload: ["Reload", "Recargar", "I-reload", "إعادة التحميل", "刷新", "새로고침", "रीलोड"],
  wrong: ["Something went wrong. Please try again.", "Algo salió mal. Inténtalo otra vez.", "May nangyaring mali. Pakisubukan ulit.", "حدث خطأ. حاول مرة أخرى.", "出了点问题，请重试。", "문제가 생겼습니다. 다시 시도하세요.", "कुछ गड़बड़ हुई। फिर से कोशिश करें।"],
  groups: ["Groups", "Grupos", "Mga grupo", "المجموعات", "群组", "그룹", "समूह"],
  allGroups: ["All groups", "Todos los grupos", "Lahat ng grupo", "كل المجموعات", "所有群组", "모든 그룹", "सभी समूह"],
  newGroup: ["New group", "Grupo nuevo", "Bagong grupo", "مجموعة جديدة", "新建群组", "새 그룹", "नया समूह"],
  groupName: ["Group name", "Nombre del grupo", "Pangalan ng grupo", "اسم المجموعة", "群名称", "그룹 이름", "समूह का नाम"],
  create: ["Create group", "Crear grupo", "Gumawa ng grupo", "أنشئ المجموعة", "创建群组", "그룹 만들기", "समूह बनाएँ"],
  noGroups: ["No groups yet. Start one, or scan a group's QR code.", "Todavía no hay grupos. Crea uno o escanea el código QR de un grupo.", "Wala pang grupo. Gumawa ng isa, o i-scan ang QR code ng grupo.", "لا مجموعات بعد. أنشئ واحدة أو امسح رمز QR لمجموعة.", "还没有群组。新建一个，或扫描群二维码。", "아직 그룹이 없습니다. 새로 만들거나 그룹 QR 코드를 스캔하세요.", "अभी कोई समूह नहीं। नया बनाएँ या किसी समूह का QR कोड स्कैन करें।"],
  you: ["you", "tú", "ikaw", "أنت", "你", "나", "आप"],
  youSpeak: ["You speak {language}", "Hablas {language}", "{language} ang wika mo", "لغتك {language}", "你说{language}", "사용 언어: {language}", "आपकी भाषा {language}"],
  counts: ["{people} people, {languages} languages", "{people} personas, {languages} idiomas", "{people} tao, {languages} wika", "{people} أشخاص، {languages} لغات", "{people} 人，{languages} 种语言", "{people}명, {languages}개 언어", "{people} लोग, {languages} भाषाएँ"],
  people: ["People", "Personas", "Mga tao", "الأشخاص", "成员", "사람", "लोग"],
  permissions: ["Permissions", "Permisos", "Mga pahintulot", "الصلاحيات", "权限", "권한", "अनुमतियाँ"],
  invite: ["Invite", "Invitar", "Mag-imbita", "دعوة", "邀请", "초대", "आमंत्रण"],
  showQr: ["Show the QR code", "Ver el código QR", "Ipakita ang QR code", "اعرض رمز QR", "显示二维码", "QR 코드 보기", "QR कोड दिखाएँ"],
  showPeople: ["Show people", "Ver las personas", "Ipakita ang mga tao", "اعرض الأشخاص", "显示成员", "사람 보기", "लोग दिखाएँ"],
  close: ["Close", "Cerrar", "Isara", "إغلاق", "关闭", "닫기", "बंद करें"],
  messages: ["Messages", "Mensajes", "Mga mensahe", "الرسائل", "消息", "메시지", "संदेश"],
  noMessages: ["No messages yet. Say something to start.", "Todavía no hay mensajes. Di algo para empezar.", "Wala pang mensahe. Magsabi ng kahit ano para magsimula.", "لا رسائل بعد. قل شيئًا للبدء.", "还没有消息。说点什么开始吧。", "아직 메시지가 없습니다. 먼저 말을 걸어 보세요.", "अभी कोई संदेश नहीं। शुरू करने के लिए कुछ कहें।"],
  to: ["To", "Para", "Para kay", "إلى", "发给", "받는 사람", "किसे"],
  everyone: ["Everyone", "Todos", "Lahat", "الجميع", "所有人", "모두", "सब"],
  everyoneN: ["Everyone, {n} people", "Todos, {n} personas", "Lahat, {n} tao", "الجميع، {n} أشخاص", "所有人，{n} 人", "모두, {n}명", "सब, {n} लोग"],
  admins: ["Admins", "Administradores", "Mga admin", "المشرفون", "管理员", "관리자", "एडमिन"],
  speakers: ["{language} speakers", "Quienes hablan {language}", "Mga nagsasalita ng {language}", "المتحدثون بـ{language}", "说{language}的人", "{language} 사용자", "{language} बोलने वाले"],
  only: ["Only {names}", "Solo {names}", "Si {names} lang", "{names} فقط", "仅 {names}", "{names}에게만", "सिर्फ़ {names}"],
  onlyYou: ["Only you and {names}", "Solo tú y {names}", "Ikaw at si {names} lang", "أنت و{names} فقط", "仅你和 {names}", "나와 {names}만", "सिर्फ़ आप और {names}"],
  onlyYouAlone: ["Only you", "Solo tú", "Ikaw lang", "أنت فقط", "仅你", "나에게만", "सिर्फ़ आप"],
  and: [" and ", " y ", " at ", " و", "和", ", ", " और "],
  more: ["{n} more", "{n} más", "{n} pa", "{n} آخرين", "另外 {n} 人", "외 {n}명", "{n} और"],
  nobodySees: ["Nobody else will see it or know it was sent.", "Nadie más lo verá ni sabrá que se envió.", "Walang iba ang makakakita o makakaalam na ipinadala ito.", "لن يراها أحد غيرهم ولن يعرف أنها أُرسلت.", "其他人看不到，也不会知道发过这条消息。", "다른 사람은 볼 수 없고 보냈다는 것도 알 수 없습니다.", "और कोई इसे नहीं देखेगा, न जानेगा कि भेजा गया।"],
  search: ["Search by nickname", "Buscar por apodo", "Hanapin ayon sa palayaw", "ابحث باللقب", "按昵称搜索", "별명으로 검색", "उपनाम से खोजें"],
  done: ["Done", "Listo", "Tapos", "تم", "完成", "완료", "हो गया"],
  write: ["Write in {language}", "Escribe en {language}", "Magsulat sa {language}", "اكتب بـ{language}", "用{language}输入", "{language}(으)로 입력", "{language} में लिखें"],
  yourMessage: ["Your message", "Tu mensaje", "Ang mensahe mo", "رسالتك", "你的消息", "내 메시지", "आपका संदेश"],
  holdToTalk: ["Hold to talk", "Mantén para hablar", "Pindutin para magsalita", "اضغط مطولًا للتحدث", "按住说话", "누른 채 말하기", "बोलने के लिए दबाकर रखें"],
  listening: ["Listening. Let go to send.", "Te escucho. Suelta para enviar.", "Nakikinig. Bitawan para ipadala.", "أستمع. ارفع إصبعك للإرسال.", "正在听，松开发送。", "듣고 있습니다. 놓으면 보냅니다.", "सुन रहे हैं। भेजने के लिए छोड़ें।"],
  send: ["Send", "Enviar", "Ipadala", "إرسال", "发送", "보내기", "भेजें"],
  cancel: ["Cancel", "Cancelar", "Kanselahin", "إلغاء", "取消", "취소", "रद्द करें"],
  change: ["Change", "Cambiar", "Palitan", "تغيير", "更改", "변경", "बदलें"],
  short: ["Hold the button while you speak.", "Mantén el botón mientras hablas.", "Pindutin nang matagal habang nagsasalita.", "استمر في الضغط أثناء الكلام.", "说话时请按住按钮。", "말하는 동안 버튼을 누르고 계세요.", "बोलते समय बटन दबाए रखें।"],
  mic: ["The microphone is not allowed. You can type instead.", "El micrófono no está permitido. Puedes escribir.", "Hindi pinayagan ang mikropono. Puwede kang mag-type.", "الميكروفون غير مسموح. يمكنك الكتابة.", "无法使用麦克风，你可以打字。", "마이크를 사용할 수 없습니다. 입력해 주세요.", "माइक्रोफ़ोन की अनुमति नहीं है। आप लिख सकते हैं।"],
  confirmSend: ["Only {names}. Send?", "Solo {names}. ¿Enviar?", "Si {names} lang. Ipadala?", "{names} فقط. هل أرسل؟", "仅 {names}。发送吗？", "{names}에게만 보낼까요?", "सिर्फ़ {names}। भेजें?"],
  askTwo: ["“{name}” could be more than one person. Who do you mean?", "“{name}” puede ser más de una persona. ¿A quién te refieres?", "Higit sa isang tao ang puwedeng “{name}”. Sino ang tinutukoy mo?", "«{name}» قد يعني أكثر من شخص. من تقصد؟", "“{name}”可能指不止一个人。你指谁？", "“{name}”에 해당하는 사람이 여럿입니다. 누구인가요?", "“{name}” एक से ज़्यादा लोग हो सकते हैं। आप किसकी बात कर रहे हैं?"],
  askUnknown: ["Nobody here is called “{name}”. Choose who this is for.", "Nadie aquí se llama “{name}”. Elige para quién es.", "Walang “{name}” dito. Piliin kung para kanino.", "لا أحد هنا اسمه «{name}». اختر لمن الرسالة.", "这里没有叫“{name}”的人。请选择发给谁。", "“{name}”이라는 사람이 없습니다. 받을 사람을 고르세요.", "यहाँ “{name}” नाम का कोई नहीं है। चुनें कि यह किसके लिए है।"],
  askUnclear: ["It is not clear who this is for. Choose.", "No está claro para quién es. Elige.", "Hindi malinaw kung para kanino ito. Pumili.", "ليس واضحًا لمن هذه الرسالة. اختر.", "不清楚发给谁，请选择。", "받을 사람이 분명하지 않습니다. 고르세요.", "साफ़ नहीं है कि यह किसके लिए है। चुनें।"],
  chooseWho: ["Choose who", "Elegir a quién", "Pumili kung kanino", "اختر الأشخاص", "选择接收人", "받는 사람 고르기", "लोग चुनें"],
  sending: ["On its way. Checking each language.", "En camino. Comprobando cada idioma.", "Ipinapadala. Sinusuri ang bawat wika.", "في الطريق. يجري التحقق من كل لغة.", "发送中，正在逐一核对各语言。", "보내는 중. 언어별로 확인하고 있습니다.", "भेजा जा रहा है। हर भाषा की जाँच हो रही है।"],
  hearing: ["Listening to your recording…", "Escuchando tu grabación…", "Pinakikinggan ang recording mo…", "جارٍ الاستماع إلى تسجيلك…", "正在识别你的录音…", "녹음을 듣는 중…", "आपकी रिकॉर्डिंग सुनी जा रही है…"],
  deliveredTo: ["Delivered to {n} of {all}.", "Entregado a {n} de {all}.", "Naihatid sa {n} sa {all}.", "وصلت إلى {n} من {all}.", "已送达 {n}/{all} 人。", "{all}명 중 {n}명에게 전달됨.", "{all} में से {n} को पहुँचा।"],
  heldLangs: ["{languages} held", "{languages} retenido", "Hinarang ang {languages}", "أُوقفت {languages}", "{languages}已拦下", "{languages} 보류", "{languages} रोका गया"],
  readsBack: ["Read back: “{text}”", "De vuelta: “{text}”", "Isinalin pabalik: “{text}”", "عند إعادة ترجمتها: «{text}»", "回译：“{text}”", "되돌린 뜻: “{text}”", "वापस अनुवाद: “{text}”"],
  playIn: ["Play it in {language}", "Escuchar en {language}", "Patugtugin sa {language}", "شغّلها بـ{language}", "播放{language}", "{language}로 듣기", "{language} में सुनें"],
  delivered: ["Delivered", "Entregado", "Naihatid", "تم التسليم", "已送达", "전달됨", "पहुँच गया"],
  cameBack: ["{said} came back as {found}", "{said} volvió como {found}", "Ang {said} ay bumalik na {found}", "عاد {said} بصيغة {found}", "{said} 回译成了 {found}", "{said}이(가) {found}(으)로 돌아옴", "{said} लौटकर {found} बन गया"],
  meaningChanged: ["The meaning changed", "Cambió el sentido", "Nagbago ang kahulugan", "تغيّر المعنى", "意思变了", "의미가 달라짐", "अर्थ बदल गया"],
  unchecked: ["Could not be checked", "No se pudo comprobar", "Hindi nasuri", "تعذر التحقق", "无法核对", "확인할 수 없음", "जाँच नहीं हो सकी"],
  onePerson: ["1 person", "1 persona", "1 tao", "شخص واحد", "1 人", "1명", "1 व्यक्ति"],
  peopleN: ["{n} people", "{n} personas", "{n} tao", "{n} أشخاص", "{n} 人", "{n}명", "{n} लोग"],
  sayAgain: ["Say it again", "Dilo otra vez", "Sabihin ulit", "أعد قولها", "重新说", "다시 말하기", "फिर से कहें"],
  halfAsk: ["You said {time}. Morning or afternoon?", "Dijiste «{time}». ¿Por la mañana o por la tarde?", "Sinabi mong “{time}”. Umaga o hapon?", "قلت «{time}». صباحًا أم بعد الظهر؟", "你说的是“{time}”。是上午还是下午？", "“{time}”라고 하셨습니다. 오전인가요, 오후인가요?", "आपने “{time}” कहा। सुबह या दोपहर?"],
  morning: ["Morning", "Mañana", "Umaga", "صباحًا", "上午", "오전", "सुबह"],
  afternoon: ["Afternoon", "Tarde", "Hapon", "بعد الظهر", "下午", "오후", "दोपहर"],
  sayingAgain: ["Saying it again, to {languages} only.", "Lo dices otra vez, solo para {languages}.", "Inuulit, para sa {languages} lang.", "تعيد قولها إلى {languages} فقط.", "重新发送，仅发给{languages}。", "{languages}에게만 다시 보냅니다.", "फिर से, केवल {languages} के लिए।"],
  againMark: ["Sent again, {languages} only", "Enviado otra vez, solo {languages}", "Ipinadala ulit, {languages} lang", "أُرسلت مجددًا، {languages} فقط", "重新发送，仅{languages}", "다시 보냄, {languages}만", "फिर भेजा, केवल {languages}"],
  plantedMark: ["Test: a mistake was planted in {languages} on purpose.", "Prueba: se puso un error a propósito en {languages}.", "Pagsubok: sadyang naglagay ng mali sa {languages}.", "اختبار: زُرع خطأ عمدًا في {languages}.", "测试：故意在{languages}中植入了错误。", "테스트: {languages}에 일부러 오류를 넣었습니다.", "परीक्षण: {languages} में जान-बूझकर गलती डाली गई।"],
  reply: ["Reply", "Responder", "Sumagot", "رد", "回复", "답장", "जवाब दें"],
  replyAll: ["Reply to everyone", "Responder a todos", "Sumagot sa lahat", "رد على الجميع", "回复所有人", "모두에게 답장", "सबको जवाब दें"],
  play: ["Play {name}'s message", "Oír el mensaje de {name}", "Pakinggan ang mensahe ni {name}", "شغّل رسالة {name}", "播放 {name} 的消息", "{name}의 메시지 듣기", "{name} का संदेश सुनें"],
  newFrom: ["New message from {name}: {text}", "Mensaje nuevo de {name}: {text}", "Bagong mensahe mula kay {name}: {text}", "رسالة جديدة من {name}: {text}", "{name} 发来新消息：{text}", "{name}의 새 메시지: {text}", "{name} का नया संदेश: {text}"],
  older: ["Older messages", "Mensajes anteriores", "Mas lumang mensahe", "رسائل أقدم", "更早的消息", "이전 메시지", "पुराने संदेश"],
  muted: ["An admin has muted you. You can listen but not send.", "Un administrador te silenció. Puedes escuchar, pero no enviar.", "Na-mute ka ng admin. Makakarinig ka pero hindi makakapagpadala.", "كتمك أحد المشرفين. يمكنك الاستماع دون الإرسال.", "管理员已将你禁言。你可以收听，不能发送。", "관리자가 음소거했습니다. 들을 수만 있습니다.", "एडमिन ने आपको म्यूट किया है। आप सुन सकते हैं, भेज नहीं सकते।"],
  cannotSend: ["Only admins can send here. You can answer an admin's message.", "Aquí solo envían los administradores. Puedes responder a un administrador.", "Mga admin lang ang makakapagpadala rito. Puwede kang sumagot sa admin.", "الإرسال هنا للمشرفين فقط. يمكنك الرد على رسالة مشرف.", "这里只有管理员能发消息。你可以回复管理员。", "여기서는 관리자만 보낼 수 있습니다. 관리자에게 답장할 수 있습니다.", "यहाँ केवल एडमिन भेज सकते हैं। आप एडमिन के संदेश का जवाब दे सकते हैं।"],
  noOne: ["Nobody by that name.", "Nadie con ese apodo.", "Walang ganoong palayaw.", "لا أحد بهذا اللقب.", "没有这个昵称的人。", "해당 별명이 없습니다.", "इस उपनाम का कोई नहीं।"],
  listHidden: ["Only admins can see the list of people.", "Solo los administradores ven la lista.", "Mga admin lang ang nakakakita ng listahan.", "لا يرى قائمة الأشخاص إلا المشرفون.", "只有管理员能查看成员名单。", "관리자만 목록을 볼 수 있습니다.", "लोगों की सूची केवल एडमिन देख सकते हैं।"],
  cannotInvite: ["Only admins can invite people here.", "Aquí solo invitan los administradores.", "Mga admin lang ang makakapag-imbita rito.", "الدعوة هنا للمشرفين فقط.", "这里只有管理员能邀请成员。", "여기서는 관리자만 초대할 수 있습니다.", "यहाँ केवल एडमिन लोगों को बुला सकते हैं।"],
  wantsToJoin: ["{name} wants to join", "{name} quiere unirse", "Gustong sumali ni {name}", "{name} يريد الانضمام", "{name} 想加入", "{name}님이 참여를 원합니다", "{name} जुड़ना चाहते हैं"],
  speaksScanned: ["Speaks {language}. Scanned the QR code.", "Habla {language}. Escaneó el código QR.", "{language} ang wika. In-scan ang QR code.", "لغته {language}. مسح رمز QR.", "说{language}。扫描了二维码。", "{language} 사용. QR 코드를 스캔했습니다.", "{language} बोलते हैं। QR कोड स्कैन किया।"],
  letIn: ["Let in", "Dejar entrar", "Papasukin", "اسمح", "同意", "승인", "आने दें"],
  refuse: ["Refuse", "Rechazar", "Tanggihan", "ارفض", "拒绝", "거절", "मना करें"],
  owner: ["Owner", "Dueño", "May-ari", "المالك", "群主", "소유자", "मालिक"],
  admin: ["Admin", "Admin", "Admin", "مشرف", "管理员", "관리자", "एडमिन"],
  mutedMark: ["Muted", "Silenciado", "Naka-mute", "مكتوم", "已禁言", "음소거", "म्यूट"],
  oldPrivate: ["For safety, private messages from before stay closed.", "Por seguridad, los mensajes privados anteriores quedan cerrados.", "Para sa kaligtasan, mananatiling sarado ang mga dating pribadong mensahe.", "لحمايتك، تبقى الرسائل الخاصة السابقة مغلقة.", "为了安全，之前的私人消息不会打开。", "안전을 위해 이전 비공개 메시지는 열리지 않습니다.", "सुरक्षा के लिए, पहले के निजी संदेश बंद रहेंगे।"],
  newBrowser: ["New browser", "Navegador nuevo", "Bagong browser", "متصفح جديد", "新浏览器", "새 브라우저", "नया ब्राउज़र"],
  options: ["Options for {name}", "Opciones de {name}", "Mga opsyon para kay {name}", "خيارات {name}", "{name} 的选项", "{name} 옵션", "{name} के विकल्प"],
  makeAdmin: ["Make admin", "Hacer administrador", "Gawing admin", "اجعله مشرفًا", "设为管理员", "관리자로 지정", "एडमिन बनाएँ"],
  unAdmin: ["Remove as admin", "Quitar como administrador", "Alisin bilang admin", "ألغِ الإشراف", "取消管理员", "관리자 해제", "एडमिन से हटाएँ"],
  handOver: ["Hand the group over", "Ceder el grupo", "Ipasa ang grupo", "سلّم المجموعة", "转让群主", "그룹 넘기기", "समूह सौंपें"],
  mute: ["Mute", "Silenciar", "I-mute", "اكتم", "禁言", "음소거", "म्यूट करें"],
  unmute: ["Unmute", "Activar", "I-unmute", "ألغِ الكتم", "解除禁言", "음소거 해제", "अनम्यूट करें"],
  remove: ["Remove from group", "Quitar del grupo", "Alisin sa grupo", "أزل من المجموعة", "移出群组", "그룹에서 내보내기", "समूह से हटाएँ"],
  newCodeFor: ["New code for a lost browser", "Código nuevo si perdió el navegador", "Bagong code kung nawala ang browser", "رمز جديد لمتصفح مفقود", "浏览器丢失时的新二维码", "브라우저를 잃었을 때 새 코드", "खोए ब्राउज़र के लिए नया कोड"],
  leave: ["Leave group", "Salir del grupo", "Umalis sa grupo", "غادر المجموعة", "退出群组", "그룹 나가기", "समूह छोड़ें"],
  sure: ["Are you sure?", "¿Seguro?", "Sigurado ka ba?", "هل أنت متأكد؟", "确定吗？", "정말인가요?", "क्या आप पक्के हैं?"],
  yes: ["Yes", "Sí", "Oo", "نعم", "是", "예", "हाँ"],
  no: ["No", "No", "Hindi", "لا", "否", "아니요", "नहीं"],
  changes: ["Who changed what", "Quién cambió qué", "Sino ang nagbago ng ano", "من غيّر ماذا", "变更记录", "변경 기록", "किसने क्या बदला"],
  noChanges: ["Nothing yet.", "Nada todavía.", "Wala pa.", "لا شيء بعد.", "暂无记录。", "아직 없습니다.", "अभी कुछ नहीं।"],
  loadMore: ["Show more", "Ver más", "Ipakita pa", "اعرض المزيد", "显示更多", "더 보기", "और दिखाएँ"],
  ownerCan: ["The owner can change these. Admins can add, mute and remove members.", "El dueño puede cambiarlo. Los administradores pueden añadir, silenciar y quitar miembros.", "Ang may-ari ang makakapagbago nito. Makakapagdagdag, mute at alis ng miyembro ang mga admin.", "يمكن للمالك تغييرها. ويمكن للمشرفين إضافة الأعضاء وكتمهم وإزالتهم.", "这些由群主修改。管理员可以添加、禁言和移除成员。", "소유자가 바꿀 수 있습니다. 관리자는 구성원을 추가, 음소거, 내보낼 수 있습니다.", "इन्हें मालिक बदल सकता है। एडमिन सदस्य जोड़, म्यूट और हटा सकते हैं।"],
  p_messageEveryone: ["Message everyone", "Escribir a todos", "Magmensahe sa lahat", "مراسلة الجميع", "给所有人发消息", "모두에게 보내기", "सबको संदेश भेजना"],
  p_messageEveryoneNote: ["Members can still answer an admin privately.", "Los miembros pueden responder en privado a un administrador.", "Makakasagot pa rin nang pribado ang mga miyembro sa admin.", "يمكن للأعضاء دائمًا الرد على مشرف بشكل خاص.", "成员仍可私下回复管理员。", "구성원은 관리자에게 개인 답장을 할 수 있습니다.", "सदस्य फिर भी एडमिन को निजी जवाब दे सकते हैं।"],
  p_messageChosen: ["Message chosen people", "Escribir a personas elegidas", "Magmensahe sa piling tao", "مراسلة أشخاص مختارين", "给指定的人发消息", "선택한 사람에게 보내기", "चुने हुए लोगों को संदेश"],
  p_invite: ["Invite people", "Invitar personas", "Mag-imbita ng tao", "دعوة الأشخاص", "邀请他人", "사람 초대", "लोगों को बुलाना"],
  p_seeList: ["See the list of people", "Ver la lista de personas", "Makita ang listahan ng tao", "رؤية قائمة الأشخاص", "查看成员名单", "사람 목록 보기", "लोगों की सूची देखना"],
  p_seeListNote: ["Phone numbers are never shown to anyone.", "Los números de teléfono nunca se muestran a nadie.", "Hindi kailanman ipinapakita ang numero ng telepono.", "لا تُعرض أرقام الهواتف لأحد أبدًا.", "电话号码从不向任何人显示。", "전화번호는 누구에게도 보이지 않습니다.", "फ़ोन नंबर कभी किसी को नहीं दिखाए जाते।"],
  p_approval: ["New people wait for an admin", "Las personas nuevas esperan a un administrador", "Naghihintay ng admin ang mga bago", "الجدد ينتظرون موافقة مشرف", "新成员需管理员同意", "새 사람은 관리자 승인 대기", "नए लोग एडमिन का इंतज़ार करें"],
  nobodyCan: ["What nobody can do", "Lo que nadie puede hacer", "Ang hindi kayang gawin ninuman", "ما لا يستطيعه أحد", "任何人都做不到的事", "누구도 할 수 없는 것", "जो कोई नहीं कर सकता"],
  nobodyOpens: ["No one in the group, not even the owner, can open a private message they were not chosen for.", "Nadie del grupo, ni siquiera el dueño, puede abrir un mensaje privado que no era para él.", "Walang sinuman sa grupo, kahit ang may-ari, ang makakabukas ng pribadong mensaheng hindi para sa kanya.", "لا أحد في المجموعة، ولا حتى المالك، يستطيع فتح رسالة خاصة لم يُختر لها.", "群里任何人，包括群主，都无法打开不是发给自己的私信。", "소유자를 포함해 그룹의 누구도 자신에게 온 것이 아닌 비공개 메시지를 열 수 없습니다.", "समूह में कोई भी, मालिक भी नहीं, ऐसा निजी संदेश नहीं खोल सकता जो उसके लिए न हो।"],
  deleteGroup: ["Delete the group", "Borrar el grupo", "Burahin ang grupo", "احذف المجموعة", "删除群组", "그룹 삭제", "समूह हटाएँ"],
  worksUntil: ["Works until {date}.", "Funciona hasta el {date}.", "Gumagana hanggang {date}.", "يعمل حتى {date}.", "有效期至 {date}。", "{date}까지 사용 가능.", "{date} तक चलेगा।"],
  newWait: ["New people wait for an admin.", "Las personas nuevas esperan a un administrador.", "Naghihintay ng admin ang mga bago.", "ينتظر الجدد موافقة مشرف.", "新成员需管理员同意。", "새 사람은 관리자 승인을 기다립니다.", "नए लोग एडमिन का इंतज़ार करते हैं।"],
  noCode: ["There is no working code just now.", "Ahora mismo no hay ningún código activo.", "Walang gumaganang code sa ngayon.", "لا يوجد رمز يعمل الآن.", "目前没有可用的二维码。", "지금은 사용할 수 있는 코드가 없습니다.", "अभी कोई चालू कोड नहीं है।"],
  makeCode: ["Make a QR code", "Crear un código QR", "Gumawa ng QR code", "أنشئ رمز QR", "生成二维码", "QR 코드 만들기", "QR कोड बनाएँ"],
  poster: ["Print a poster", "Imprimir un cartel", "Mag-print ng poster", "اطبع ملصقًا", "打印海报", "포스터 인쇄", "पोस्टर छापें"],
  print: ["Print", "Imprimir", "I-print", "اطبع", "打印", "인쇄", "छापें"],
  copy: ["Copy the link", "Copiar el enlace", "Kopyahin ang link", "انسخ الرابط", "复制链接", "링크 복사", "लिंक कॉपी करें"],
  copied: ["Copied", "Copiado", "Nakopya", "تم النسخ", "已复制", "복사됨", "कॉपी हो गया"],
  replace: ["Replace this code", "Cambiar este código", "Palitan ang code", "استبدل هذا الرمز", "更换二维码", "코드 바꾸기", "यह कोड बदलें"],
  turnOff: ["Turn the code off", "Desactivar el código", "Patayin ang code", "أوقف الرمز", "停用二维码", "코드 끄기", "कोड बंद करें"],
  oneUse: ["A code for one person", "Un código para una persona", "Code para sa isang tao", "رمز لشخص واحد", "单人二维码", "한 사람용 코드", "एक व्यक्ति के लिए कोड"],
  oneUseNote: ["Works once, for a day, and skips the waiting.", "Sirve una vez, durante un día, sin esperar.", "Isang beses lang, sa loob ng isang araw, walang paghihintay.", "يعمل مرة واحدة ليوم واحد دون انتظار.", "仅限一次，一天内有效，无需审批。", "하루 동안 한 번만 쓸 수 있고 대기 없이 들어옵니다.", "एक बार, एक दिन के लिए, बिना इंतज़ार के।"],
  seeAs: ["See it as", "Verlo como", "Tingnan bilang", "اعرضها بعين", "以此身份查看", "이 사람으로 보기", "इनकी नज़र से देखें"],
  samples: ["The other six people are samples. Everything they receive is real.", "Las otras seis personas son de muestra. Todo lo que reciben es real.", "Halimbawa lang ang anim na iba. Totoo ang lahat ng natatanggap nila.", "الأشخاص الستة الآخرون عيّنات. كل ما يصلهم حقيقي.", "另外六人是示例账号。他们收到的一切都是真实的。", "나머지 여섯 명은 예시입니다. 받는 내용은 모두 실제입니다.", "बाकी छह लोग नमूने हैं। उन्हें मिलने वाली हर चीज़ असली है।"],
  tryThis: ["Try", "Prueba", "Subukan", "جرّب", "试试", "해 보기", "आज़माएँ"],
  speaks: ["Which language do you speak?", "¿Qué idioma hablas?", "Anong wika ang gamit mo?", "ما لغتك؟", "你说哪种语言？", "어떤 언어를 쓰나요?", "आप कौन सी भाषा बोलते हैं?"],
  yourNickname: ["Your nickname", "Tu apodo", "Palayaw mo", "لقبك", "你的昵称", "별명", "आपका उपनाम"],
} as const;

export type Key = keyof typeof ROWS;
export type T = (key: Key, values?: Record<string, string | number>) => string;

export function words(language: Lang): T {
  const at = LANGS.indexOf(language);
  return (key, values) => ROWS[key][at].replace(/\{(\w+)\}/g, (_, name) => String(values?.[name] ?? ""));
}

// Asking the browser for a language's name is slow, and every row asks, so each
// answer is kept.
const named = new Map<string, string>();

export function languageName(code: string, inLanguage: Lang) {
  if (code === "tl") return "Tagalog";
  const key = `${inLanguage} ${code}`;
  let name = named.get(key);
  if (!name) named.set(key, (name = new Intl.DisplayNames([inLanguage], { type: "language" }).of(code) ?? code));
  return name;
}

// What the server refuses, in the reader's language. The first pattern that fits
// the English wins; each row is es, tl, ar, zh, ko, hi.
const fromRow = (key: Key) => LANGS.slice(1).map((l) => words(l)(key));
const REFUSALS: [RegExp, string[]][] = [
  [/nickname is taken/i, ["Ese apodo ya está usado o se parece demasiado. Prueba otro.", "May gumagamit na o halos kapareho ang palayaw. Sumubok ng iba.", "هذا اللقب مستخدم أو قريب جدًا من لقب آخر. جرّب غيره.", "这个昵称已被使用或太相似，请换一个。", "이미 있거나 너무 비슷한 별명입니다. 다른 것을 써 보세요.", "यह उपनाम लिया जा चुका है या बहुत मिलता-जुलता है। दूसरा आज़माएँ।"]],
  [/1 to 24 letters/i, ["El apodo debe tener de 1 a 24 letras o números.", "1 hanggang 24 na letra o numero ang palayaw.", "اللقب من 1 إلى 24 حرفًا أو رقمًا.", "昵称需为 1 到 24 个字或数字。", "별명은 1~24자의 글자나 숫자여야 합니다.", "उपनाम में 1 से 24 अक्षर या अंक हों।"]],
  [/group name is 1 to 60/i, ["El nombre del grupo debe tener de 1 a 60 caracteres.", "1 hanggang 60 na karakter ang pangalan ng grupo.", "اسم المجموعة من 1 إلى 60 حرفًا.", "群名称需为 1 到 60 个字符。", "그룹 이름은 1~60자여야 합니다.", "समूह के नाम में 1 से 60 अक्षर हों।"]],
  [/code can last/i, ["Un código puede durar de 1 a 30 días.", "1 hanggang 30 araw puwedeng tumagal ang code.", "يصلح الرمز من 1 إلى 30 يومًا.", "二维码有效期为 1 到 30 天。", "코드는 1~30일 동안 쓸 수 있습니다.", "कोड 1 से 30 दिन तक चल सकता है।"]],
  [/message needs 1 to/i, ["Un mensaje debe tener de 1 a 1000 caracteres.", "1 hanggang 1000 karakter ang mensahe.", "الرسالة من 1 إلى 1000 حرف.", "消息需为 1 到 1000 个字符。", "메시지는 1~1000자여야 합니다.", "संदेश में 1 से 1000 अक्षर हों।"]],
  [/budget|spending cap/i, ["El presupuesto de la demostración de hoy no alcanza. No se envió nada.", "Kulang na ang badyet ng demo ngayong araw. Walang naipadala.", "ميزانية العرض لليوم لا تكفي. لم يُرسل شيء.", "今天的演示额度不够，没有发送任何内容。", "오늘의 데모 예산이 부족합니다. 아무것도 보내지 않았습니다.", "आज का डेमो बजट काफ़ी नहीं है। कुछ नहीं भेजा गया।"]],
  [/too many people\.$/i, ["Demasiadas personas.", "Masyadong maraming tao.", "عدد الأشخاص كبير جدًا.", "人数过多。", "사람이 너무 많습니다.", "बहुत ज़्यादा लोग।"]],
  [/too many|wait a minute|demo is busy/i, ["Demasiados intentos. Espera un poco.", "Masyadong marami. Maghintay sandali.", "محاولات كثيرة. انتظر قليلًا.", "操作太频繁，请稍等。", "요청이 너무 많습니다. 잠시 기다려 주세요.", "बहुत ज़्यादा कोशिशें। थोड़ा रुकें।"]],
  [/not allowed/i, ["No tienes permiso para hacer eso en este grupo.", "Wala kang pahintulot gawin iyon sa grupong ito.", "لا يحق لك فعل ذلك في هذه المجموعة.", "你在本群没有这个权限。", "이 그룹에서 그 작업을 할 권한이 없습니다.", "इस समूह में आपको इसकी अनुमति नहीं है।"]],
  [/not offered yet/i, ["Ese idioma todavía no está disponible.", "Wala pa ang wikang iyon.", "هذه اللغة غير متاحة بعد.", "暂不支持这种语言。", "아직 지원하지 않는 언어입니다.", "यह भाषा अभी उपलब्ध नहीं है।"]],
  [/group is full/i, ["Este grupo está lleno.", "Puno na ang grupong ito.", "هذه المجموعة ممتلئة.", "本群已满。", "이 그룹은 가득 찼습니다.", "यह समूह भर चुका है।"]],
  [/already in (use|a group)/i, ["Este navegador ya usa ese acceso. Recarga la página.", "Ginagamit na ng browser na ito ang sign-in na iyon. I-reload ang pahina.", "هذا الدخول مستخدم بالفعل. أعد تحميل الصفحة.", "该登录信息已在使用，请刷新页面。", "이미 사용 중인 로그인입니다. 새로고침해 주세요.", "यह साइन-इन पहले से इस्तेमाल में है। पेज दोबारा खोलें।"]],
  [/sign-in does not work|did not work/i, ["No funcionó. Recarga la página y prueba de nuevo.", "Hindi gumana. I-reload ang pahina at subukan ulit.", "لم ينجح ذلك. أعد تحميل الصفحة وحاول مجددًا.", "没有成功，请刷新后重试。", "작동하지 않았습니다. 새로고침 후 다시 시도해 주세요.", "यह काम नहीं हुआ। पेज दोबारा खोलकर फिर कोशिश करें।"]],
  [/before you leave/i, ["Pasa el grupo a otra persona antes de salir.", "Ipasa muna ang grupo sa iba bago umalis.", "سلّم المجموعة لشخص آخر قبل المغادرة.", "离开前请先把群转让给别人。", "나가기 전에 다른 사람에게 그룹을 넘겨 주세요.", "जाने से पहले समूह किसी और को सौंपें।"]],
  [/not a choice/i, ["Esa opción no existe.", "Wala sa mga pagpipilian iyon.", "هذا ليس خيارًا متاحًا.", "没有这个选项。", "선택할 수 없는 값입니다.", "यह कोई विकल्प नहीं है।"]],
  [/new code for an admin/i, ["Solo el dueño puede crear un código nuevo para un administrador.", "May-ari lang ang makagagawa ng bagong code para sa admin.", "المالك وحده يصنع رمزًا جديدًا لمشرف.", "只有群主能为管理员生成新二维码。", "관리자의 새 코드는 소유자만 만들 수 있습니다.", "एडमिन के लिए नया कोड सिर्फ़ मालिक बना सकता है।"]],
  [/(no longer|not) in (the|this) group/i, ["Esa persona no está en el grupo.", "Wala sa grupo ang taong iyon.", "هذا الشخص ليس في المجموعة.", "此人不在本群。", "그 사람은 이 그룹에 없습니다.", "वह व्यक्ति इस समूह में नहीं है।"]],
  [/you are not in this group/i, ["No estás en este grupo.", "Wala ka sa grupong ito.", "أنت لست في هذه المجموعة.", "你不在本群。", "이 그룹의 구성원이 아닙니다.", "आप इस समूह में नहीं हैं।"]],
  [/you were removed/i, ["Te quitaron de este grupo.", "Inalis ka sa grupong ito.", "تمت إزالتك من هذه المجموعة.", "你已被移出本群。", "이 그룹에서 제외되었습니다.", "आपको इस समूह से हटा दिया गया है।"]],
  [/not let you in/i, ["Un administrador aún no te ha dejado entrar.", "Hindi ka pa pinapapasok ng admin.", "لم يسمح لك مشرف بالدخول بعد.", "管理员还没有同意你加入。", "관리자가 아직 승인하지 않았습니다.", "एडमिन ने अभी आपको अंदर नहीं आने दिया है।"]],
  [/muted/i, fromRow("muted")],
  [/no longer works|invite has expired/i, fromRow("codeGone")],
  [/not there to reply/i, ["Ese mensaje ya no está para responder.", "Wala na ang mensaheng sasagutin.", "هذه الرسالة لم تعد متاحة للرد.", "要回复的消息已不存在。", "답장할 메시지가 없습니다.", "जवाब देने के लिए वह संदेश मौजूद नहीं है।"]],
  [/message is not yours/i, ["Ese mensaje no es tuyo.", "Hindi sa iyo ang mensaheng iyon.", "هذه الرسالة ليست لك.", "这条消息不是你的。", "본인의 메시지가 아닙니다.", "वह संदेश आपका नहीं है।"]],
  [/nobody (else is there|is left)/i, ["Todavía no hay nadie más para oírlo.", "Wala pang ibang makaririnig nito.", "لا يوجد أحد آخر ليسمعها.", "还没有其他人能收到。", "들을 사람이 아직 없습니다.", "इसे सुनने वाला अभी कोई और नहीं है।"]],
  [/recording did not arrive|photo did not arrive/i, ["El archivo no llegó. Prueba de nuevo.", "Hindi dumating ang file. Subukan ulit.", "لم يصل الملف. حاول مجددًا.", "文件没有传到，请重试。", "파일이 도착하지 않았습니다. 다시 시도해 주세요.", "फ़ाइल नहीं पहुँची। फिर कोशिश करें।"]],
  [/recording is too long/i, ["La grabación es muy larga. Menos de 30 segundos.", "Masyadong mahaba ang rekording. Wala pang 30 segundo dapat.", "التسجيل طويل جدًا. اجعله أقل من 30 ثانية.", "录音太长，请控制在 30 秒内。", "녹음이 너무 깁니다. 30초 이내로 해 주세요.", "रिकॉर्डिंग बहुत लंबी है। 30 सेकंड से कम रखें।"]],
  [/choose who this is for/i, ["Elige para quién es.", "Piliin kung para kanino ito.", "اختر لمن هذه الرسالة.", "请选择发给谁。", "누구에게 보낼지 선택해 주세요.", "चुनें कि यह किसके लिए है।"]],
  [/nothing was held/i, ["No se retuvo nada.", "Walang pinigil.", "لم يُحجز شيء.", "没有被拦下的内容。", "보류된 것이 없습니다.", "कुछ भी रोका नहीं गया था।"]],
];

export function refusal(message: string, language: Lang): string {
  if (language === "en") return message;
  return REFUSALS.find(([pattern]) => pattern.test(message))?.[1][LANGS.indexOf(language) - 1] ?? message;
}

// Who changed what, as the server recorded it: en, es, tl, ar, zh, ko, hi.
const HISTORY: Record<string, string[]> = {
  "let in": ["let {t} in", "dejó entrar a {t}", "pinapasok si {t}", "سمح بدخول {t}", "同意 {t} 加入", "{t} 님을 승인함", "{t} को अंदर आने दिया"],
  "refused": ["refused {t}", "rechazó a {t}", "tinanggihan si {t}", "رفض {t}", "拒绝了 {t}", "{t} 님을 거절함", "{t} को मना किया"],
  "removed": ["removed {t}", "quitó a {t}", "inalis si {t}", "أزال {t}", "移除了 {t}", "{t} 님을 내보냄", "{t} को हटाया"],
  "muted": ["muted {t}", "silenció a {t}", "na-mute si {t}", "كتم {t}", "禁言了 {t}", "{t} 님을 음소거함", "{t} को म्यूट किया"],
  "unmuted": ["unmuted {t}", "quitó el silencio a {t}", "in-unmute si {t}", "ألغى كتم {t}", "解除了 {t} 的禁言", "{t} 님의 음소거를 해제함", "{t} को अनम्यूट किया"],
  "made an admin": ["made {t} an admin", "hizo administrador a {t}", "ginawang admin si {t}", "جعل {t} مشرفًا", "将 {t} 设为管理员", "{t} 님을 관리자로 지정함", "{t} को एडमिन बनाया"],
  "removed as admin": ["removed {t} as admin", "quitó a {t} como administrador", "inalis si {t} bilang admin", "ألغى إشراف {t}", "取消了 {t} 的管理员", "{t} 님을 관리자에서 해제함", "{t} को एडमिन से हटाया"],
  "handed the group to": ["handed the group to {t}", "pasó el grupo a {t}", "ipinasa ang grupo kay {t}", "سلّم المجموعة إلى {t}", "将群转让给 {t}", "{t} 님에게 그룹을 넘김", "समूह {t} को सौंपा"],
  "left": ["left", "salió", "umalis", "غادر", "退出了群", "나감", "समूह छोड़ा"],
  "replaced the QR code": ["replaced the QR code", "cambió el código QR", "pinalitan ang QR code", "استبدل رمز QR", "更换了二维码", "QR 코드를 바꿈", "QR कोड बदला"],
  "made a QR code": ["made a QR code", "creó un código QR", "gumawa ng QR code", "أنشأ رمز QR", "生成了二维码", "QR 코드를 만듦", "QR कोड बनाया"],
  "turned the QR code off": ["turned the QR code off", "desactivó el código QR", "pinatay ang QR code", "أوقف رمز QR", "停用了二维码", "QR 코드를 끔", "QR कोड बंद किया"],
  "made a personal code": ["made a personal code for {t}", "creó un código personal para {t}", "gumawa ng personal na code para kay {t}", "أنشأ رمزًا شخصيًا لـ {t}", "为 {t} 生成了个人二维码", "{t} 님의 개인 코드를 만듦", "{t} के लिए निजी कोड बनाया"],
  "set messageEveryone to admins": ["set “message everyone” to admins", "puso «escribir a todos» en: administradores", "itinakda ang “magmensahe sa lahat” sa mga admin", "ضبط «مراسلة الجميع» على: المشرفون", "将“给所有人发消息”设为管理员", "“전체 메시지” 설정: 관리자", "“सबको संदेश” को एडमिन पर किया"],
  "set messageEveryone to everyone": ["set “message everyone” to everyone", "puso «escribir a todos» en: todos", "itinakda ang “magmensahe sa lahat” sa lahat", "ضبط «مراسلة الجميع» على: الجميع", "将“给所有人发消息”设为所有人", "“전체 메시지” 설정: 모두", "“सबको संदेश” को सभी पर किया"],
  "set messageChosen to admins": ["set “message chosen people” to admins", "puso «escribir a personas elegidas» en: administradores", "itinakda ang “magmensahe sa piniling tao” sa mga admin", "ضبط «مراسلة أشخاص مختارين» على: المشرفون", "将“给指定成员发消息”设为管理员", "“선택한 사람에게 메시지” 설정: 관리자", "“चुने लोगों को संदेश” को एडमिन पर किया"],
  "set messageChosen to everyone": ["set “message chosen people” to everyone", "puso «escribir a personas elegidas» en: todos", "itinakda ang “magmensahe sa piniling tao” sa lahat", "ضبط «مراسلة أشخاص مختارين» على: الجميع", "将“给指定成员发消息”设为所有人", "“선택한 사람에게 메시지” 설정: 모두", "“चुने लोगों को संदेश” को सभी पर किया"],
  "set invite to admins": ["set “invite people” to admins", "puso «invitar» en: administradores", "itinakda ang “mag-imbita” sa mga admin", "ضبط «دعوة الأشخاص» على: المشرفون", "将“邀请成员”设为管理员", "“초대” 설정: 관리자", "“लोगों को बुलाना” को एडमिन पर किया"],
  "set invite to everyone": ["set “invite people” to everyone", "puso «invitar» en: todos", "itinakda ang “mag-imbita” sa lahat", "ضبط «دعوة الأشخاص» على: الجميع", "将“邀请成员”设为所有人", "“초대” 설정: 모두", "“लोगों को बुलाना” को सभी पर किया"],
  "set seeList to admins": ["set “see the list” to admins", "puso «ver la lista» en: administradores", "itinakda ang “makita ang listahan” sa mga admin", "ضبط «رؤية القائمة» على: المشرفون", "将“查看成员名单”设为管理员", "“목록 보기” 설정: 관리자", "“सूची देखना” को एडमिन पर किया"],
  "set seeList to everyone": ["set “see the list” to everyone", "puso «ver la lista» en: todos", "itinakda ang “makita ang listahan” sa lahat", "ضبط «رؤية القائمة» على: الجميع", "将“查看成员名单”设为所有人", "“목록 보기” 설정: 모두", "“सूची देखना” को सभी पर किया"],
  "set approval to true": ["turned on waiting for an admin", "activó la espera de un administrador", "binuksan ang paghihintay sa admin", "فعّل انتظار موافقة المشرف", "开启了加入审批", "관리자 승인 대기를 켬", "एडमिन की मंज़ूरी चालू की"],
  "set approval to false": ["turned off waiting for an admin", "desactivó la espera de un administrador", "pinatay ang paghihintay sa admin", "أوقف انتظار موافقة المشرف", "关闭了加入审批", "관리자 승인 대기를 끔", "एडमिन की मंज़ूरी बंद की"],
};

export function changeLine(who: string, what: string, target: string | undefined, language: Lang): string {
  const line = HISTORY[what]?.[LANGS.indexOf(language)] ?? what;
  return `${who} ${line.replace("{t}", target ?? "")}`.trim();
}
