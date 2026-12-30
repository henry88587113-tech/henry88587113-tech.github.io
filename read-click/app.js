/* 읽기클릭 (ReadClick) — 메인 앱
   무료 100%: 유료 TTS·LLM API 호출 없음. 음성은 미리 만든 MP3(edge-tts) + 브라우저 무료 SpeechRecognition. */
(function () {
  'use strict';

  const DATA = window.READCLICK_DATA;
  const $ = (sel, el) => (el || document).querySelector(sel);
  const $$ = (sel, el) => Array.from((el || document).querySelectorAll(sel));
  const HANGUL = /[\uAC00-\uD7A3]/;

  /* ═══════════════ 다국어 UI 문자열 ═══════════════ */
  const I18N = {
    ko: {
      docTitle: '읽기클릭 — 레벨별 무료 읽기 훈련',
      targetKoShort: '한국어', targetEnShort: '영어', uiLang: '화면 언어',
      install: '홈 화면에 추가', installTitle: '폰 홈 화면에 앱처럼 설치', ok: '확인',
      heroTitle: '듣고, 따라 말하고, 읽기가 좋아져요',
      heroSub: '무료 · 회원가입 없음 · 초등 1학년부터 어르신까지',
      statToday: '오늘 읽은 문장', statStreak: '연속 학습', statDone: '완료한 지문',
      footTitle: '함께 쓰면 좋은 무료 학습 앱',
      footTag: '무료 · 회원가입 없음 · 광고 없음 · 유료 API 0원',
      back: '목록', showMeaning: '뜻 보기', hideMeaning: '뜻 숨기기',
      play: '전체 듣기', stop: '멈추기', speak: '따라 말하기', stopSpeak: '그만 듣기',
      speed: '속도', repeat: '반복', keyWords: '핵심 단어',
      manual: '직접 따라 읽었어요 → 다음', contTitle: '이어서 읽기',
      g1t: '🎧 먼저 귀로 들어요', g1d: '문장을 누르거나 [전체 듣기]를 눌러요. 글자가 노래방처럼 움직여요!',
      g2t: '✨ 움직이는 글자를 보며 따라 말해요', g2d: '글자를 손가락으로 짚으며 소리 내어 따라 읽어요.',
      g3t: '🎤 틀린 단어만 빨간색으로 다시 잡아요!', g3d: '[따라 말하기]를 누르고 읽으면 맞은 단어는 초록, 틀린 단어는 빨간색! 빨간 단어를 눌러 다시 들어요.',
      next: '다음 →', start: '시작!', skip: '건너뛰기', guideStep: '{n} / 3', howTo: '사용법 보기',
      lvNames: ['입문', '초급', '초중급', '중급', '고급'],
      passCount: '지문 {n}개', progDone: '{d}/{t} 완료',
      statusListen: '🎧 듣고 있어요… 글자를 눈으로 따라가요',
      statusSpeak: '🎤 듣고 있어요… 또박또박 읽어 보세요!',
      micUnsupported: '이 브라우저에서는 마이크를 쓸 수 없어요. 아래 [직접 따라 읽었어요 → 다음] 버튼으로 계속하세요.',
      micDenied: '마이크 권한이 필요해요. 허락하고 다시 해 보거나, 아래 버튼으로 계속하세요.',
      micError: '잘 듣지 못했어요. 다시 해 보거나 아래 버튼으로 계속하세요.',
      micNoSpeech: '소리가 들리지 않았어요. [따라 말하기]를 누르고 읽어 보거나, 아래 버튼으로 계속하세요.',
      donePerfect: '완벽해요!', doneGreat: '잘했어요!', doneRead: '읽었어요!',
      doneManual: '✍️ 직접 따라 읽기 완료',
      scoreLabel: '정확도', saidLabel: '🗣️ 내가 말한 것', missedTitle: '틀린 단어를 눌러 다시 들어 보세요 👇',
      retry: '다시 말하기', nextPassage: '다음 지문 →', home: '홈으로', allDone: '모든 지문을 완료했어요! 🎉',
      todayN: '오늘 {n}문장', streakN: '연속 {d}일', completedN: '완료 {d}/{t}',
      installBodyAndroid: '1. Chrome 오른쪽 위 <b>⋮</b> 메뉴를 눌러요.<br>2. <b>홈 화면에 추가</b>(또는 <b>앱 설치</b>)를 눌러요.<br>3. <b>추가</b>를 누르면 끝!',
      installBodyIOS: '1. Safari 아래쪽 <b>공유</b> 버튼(□↑)을 눌러요.<br>2. 아래로 내려 <b>홈 화면에 추가</b>를 눌러요.<br>3. <b>추가</b>를 누르면 끝!',
      installBodyPC: 'Chrome 주소창 오른쪽 끝의 <b>설치 아이콘</b>을 누르거나, 브라우저 메뉴에서 <b>읽기클릭 설치</b>를 고르세요.',
      installBodyOther: '브라우저 메뉴에서 <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 고르세요.',
      toastWord: '{w} — {m}', noAudio: '소리를 재생할 수 없어요.', listenHint: '단어를 누르면 그 부분부터 들어요',
    },
    en: {
      docTitle: 'ReadClick — Free Level-by-Level Reading Practice',
      targetKoShort: 'Korean', targetEnShort: 'English', uiLang: 'Screen language',
      install: 'Add to Home Screen', installTitle: 'Install on your phone like an app', ok: 'OK',
      heroTitle: 'Listen, repeat, and get better at reading',
      heroSub: 'Free · No sign-up · For kids and seniors alike',
      statToday: 'Sentences today', statStreak: 'Day streak', statDone: 'Passages done',
      footTitle: 'More free learning apps',
      footTag: 'Free · No sign-up · No ads · ₩0 paid API',
      back: 'List', showMeaning: 'Show meaning', hideMeaning: 'Hide meaning',
      play: 'Listen all', stop: 'Stop', speak: 'Speak along', stopSpeak: 'Stop listening',
      speed: 'Speed', repeat: 'Repeat', keyWords: 'Key words',
      manual: 'I read it myself → Next', contTitle: 'Continue reading',
      g1t: '🎧 First, listen with your ears', g1d: 'Tap a sentence or [Listen all]. The words move like karaoke!',
      g2t: '✨ Follow the moving words and say them aloud', g2d: 'Point at each word and read it out loud.',
      g3t: '🎤 Catch only the wrong words in red!', g3d: 'Tap [Speak along] and read. Correct words turn green, missed words turn red! Tap a red word to listen again.',
      next: 'Next →', start: 'Start!', skip: 'Skip', guideStep: 'Step {n} / 3', howTo: 'How to use',
      lvNames: ['Starter', 'Beginner', 'Pre-Intermediate', 'Intermediate', 'Advanced'],
      passCount: '{n} passages', progDone: '{d}/{t} done',
      statusListen: '🎧 Listening… follow the words with your eyes',
      statusSpeak: '🎤 Listening… read clearly and calmly!',
      micUnsupported: "This browser can't use the microphone. Use the [I read it myself → Next] button below to continue.",
      micDenied: 'Microphone permission is needed. Allow it and try again, or use the button below.',
      micError: "I couldn't hear you well. Try again, or use the button below.",
      micNoSpeech: "I didn't hear anything. Tap [Speak along] and read aloud, or use the button below.",
      donePerfect: 'Perfect!', doneGreat: 'Great job!', doneRead: 'You read it!',
      doneManual: '✍️ Finished reading on your own',
      scoreLabel: 'Accuracy', saidLabel: '🗣️ What I heard', missedTitle: 'Tap the wrong words to listen again 👇',
      retry: 'Speak again', nextPassage: 'Next passage →', home: 'Home', allDone: 'You finished every passage! 🎉',
      todayN: '{n} sentences today', streakN: 'Streak {d} days', completedN: '{d}/{t} done',
      installBodyAndroid: '1. Tap the <b>⋮</b> menu at the top right of Chrome.<br>2. Tap <b>Add to Home screen</b> (or <b>Install app</b>).<br>3. Tap <b>Add</b> — done!',
      installBodyIOS: '1. Tap the <b>Share</b> button (□↑) at the bottom of Safari.<br>2. Scroll down and tap <b>Add to Home Screen</b>.<br>3. Tap <b>Add</b> — done!',
      installBodyPC: 'Click the <b>install icon</b> at the right end of the Chrome address bar, or open the browser menu and choose <b>Install ReadClick</b>.',
      installBodyOther: 'Open the browser menu and choose <b>Add to Home screen</b> or <b>Install app</b>.',
      toastWord: '{w} — {m}', noAudio: "Couldn't play the sound.", listenHint: 'Tap a word to listen from there',
    },
    ja: {
      docTitle: '読みクリック — レベル別 無料リーディング練習',
      targetKoShort: '韓国語', targetEnShort: '英語', uiLang: '表示言語',
      install: 'ホーム画面に追加', installTitle: 'スマホのホーム画面にアプリとして追加', ok: 'OK',
      heroTitle: '聞いて、まねして、読むのが上手になる',
      heroSub: '無料・登録不要・小学生からお年寄りまで',
      statToday: '今日読んだ文', statStreak: '連続学習', statDone: '完了した文章',
      footTitle: '一緒に使いたい無料学習アプリ',
      footTag: '無料・登録不要・広告なし・有料API 0円',
      back: '一覧', showMeaning: '意味を見る', hideMeaning: '意味を隠す',
      play: '全部聞く', stop: '止める', speak: 'まねして話す', stopSpeak: '止める',
      speed: '速さ', repeat: 'くり返し', keyWords: '重要単語',
      manual: '自分で読めた → 次へ', contTitle: '続きから読む',
      g1t: '🎧 まず耳で聞こう', g1d: '文をタップするか「全部聞く」を押すと、文字がカラオケのように動きます！',
      g2t: '✨ 動く文字を見ながら声に出そう', g2d: '文字を指で追いながら声に出して読みましょう。',
      g3t: '🎤 間違えた単語だけ赤でチェック！', g3d: '「まねして話す」を押して読むと、合った単語は緑、間違えた単語は赤に。赤い単語をタップして聞き直そう。',
      next: '次へ →', start: 'はじめる！', skip: 'スキップ', guideStep: 'ステップ {n} / 3', howTo: '使い方',
      lvNames: ['入門', '初級', '初中級', '中級', '上級'],
      passCount: '{n}文章', progDone: '{d}/{t} 完了',
      statusListen: '🎧 聞いています… 文字を目で追いましょう',
      statusSpeak: '🎤 聞いています… はっきり読みましょう！',
      micUnsupported: 'このブラウザではマイクが使えません。下の［自分で読めた → 次へ］ボタンで進めます。',
      micDenied: 'マイクの許可が必要です。許可してやり直すか、下のボタンで進めてください。',
      micError: 'うまく聞き取れませんでした。もう一度試すか、下のボタンで進めてください。',
      micNoSpeech: '声が聞こえませんでした。「まねして話す」を押して読み上げるか、下のボタンで進めてください。',
      donePerfect: '完璧！', doneGreat: '上手！', doneRead: '読めました！',
      doneManual: '✍️ 自分で読む 完了',
      scoreLabel: '正確さ', saidLabel: '🗣️ 聞き取った言葉', missedTitle: '間違えた単語をタップしてもう一度聞こう 👇',
      retry: 'もう一度話す', nextPassage: '次の文章 →', home: 'ホーム', allDone: '全部の文章を完了しました！ 🎉',
      todayN: '今日 {n}文', streakN: '連続 {d}日', completedN: '完了 {d}/{t}',
      installBodyAndroid: '1. Chrome 右上の <b>⋮</b> をタップ。<br>2. <b>ホーム画面に追加</b>（または<b>アプリをインストール</b>）をタップ。<br>3. <b>追加</b> をタップして完了！',
      installBodyIOS: '1. Safari 下の<b>共有</b>ボタン（□↑）をタップ。<br>2. 下へスクロールして<b>ホーム画面に追加</b>をタップ。<br>3. <b>追加</b> をタップして完了！',
      installBodyPC: 'Chrome のアドレスバー右端の<b>インストールアイコン</b>をクリックするか、メニューから<b>読みクリックをインストール</b>を選びます。',
      installBodyOther: 'ブラウザのメニューから<b>ホーム画面に追加</b>または<b>アプリをインストール</b>を選んでください。',
      toastWord: '{w} — {m}', noAudio: '音を再生できません。', listenHint: '単語をタップするとそこから聞けます',
    },
    vi: {
      docTitle: 'ReadClick — Luyện đọc miễn phí theo cấp độ',
      targetKoShort: 'Tiếng Hàn', targetEnShort: 'Tiếng Anh', uiLang: 'Ngôn ngữ hiển thị',
      install: 'Thêm vào màn hình chính', installTitle: 'Cài vào màn hình chính như ứng dụng', ok: 'OK',
      heroTitle: 'Nghe, nhại lại và đọc giỏi hơn mỗi ngày',
      heroSub: 'Miễn phí · Không cần đăng ký · Cho mọi lứa tuổi',
      statToday: 'Câu hôm nay', statStreak: 'Chuỗi ngày', statDone: 'Bài đã xong',
      footTitle: 'Ứng dụng học miễn phí nên dùng cùng',
      footTag: 'Miễn phí · Không đăng ký · Không quảng cáo · 0đ API trả phí',
      back: 'Danh sách', showMeaning: 'Xem nghĩa', hideMeaning: 'Ẩn nghĩa',
      play: 'Nghe tất cả', stop: 'Dừng', speak: 'Nói theo', stopSpeak: 'Dừng nghe',
      speed: 'Tốc độ', repeat: 'Lặp lại', keyWords: 'Từ khóa',
      manual: 'Tôi đã tự đọc → Tiếp', contTitle: 'Đọc tiếp',
      g1t: '🎧 Đầu tiên hãy lắng nghe', g1d: 'Chạm vào câu hoặc [Nghe tất cả]. Chữ sẽ chạy như karaoke!',
      g2t: '✨ Nhìn chữ chạy và đọc to theo', g2d: 'Dùng ngón tay chỉ từng chữ và đọc to lên.',
      g3t: '🎤 Tìm lại từ sai màu đỏ!', g3d: 'Nhấn [Nói theo] rồi đọc: từ đúng màu xanh, từ sai màu đỏ! Chạm từ đỏ để nghe lại.',
      next: 'Tiếp →', start: 'Bắt đầu!', skip: 'Bỏ qua', guideStep: 'Bước {n} / 3', howTo: 'Cách dùng',
      lvNames: ['Nhập môn', 'Sơ cấp', 'Sơ trung cấp', 'Trung cấp', 'Cao cấp'],
      passCount: '{n} bài', progDone: 'Xong {d}/{t}',
      statusListen: '🎧 Đang nghe… hãy nhìn theo chữ',
      statusSpeak: '🎤 Đang nghe… hãy đọc rõ ràng nào!',
      micUnsupported: 'Trình duyệt này không dùng được micrô. Hãy dùng nút [Tôi đã tự đọc → Tiếp] bên dưới để tiếp tục.',
      micDenied: 'Cần quyền micrô. Hãy cho phép rồi thử lại, hoặc dùng nút bên dưới.',
      micError: 'Chưa nghe rõ. Hãy thử lại hoặc dùng nút bên dưới.',
      micNoSpeech: 'Không nghe thấy giọng nói. Hãy nhấn [Nói theo] và đọc to, hoặc dùng nút bên dưới.',
      donePerfect: 'Tuyệt vời!', doneGreat: 'Giỏi lắm!', doneRead: 'Đã đọc xong!',
      doneManual: '✍️ Đã tự hoàn thành bài đọc',
      scoreLabel: 'Độ chính xác', saidLabel: '🗣️ Những gì đã nghe', missedTitle: 'Chạm từ sai để nghe lại 👇',
      retry: 'Nói lại', nextPassage: 'Bài tiếp theo →', home: 'Trang chủ', allDone: 'Bạn đã hoàn thành mọi bài! 🎉',
      todayN: 'Hôm nay {n} câu', streakN: 'Chuỗi {d} ngày', completedN: 'Xong {d}/{t}',
      installBodyAndroid: '1. Chạm menu <b>⋮</b> ở góc trên bên phải Chrome.<br>2. Chạm <b>Thêm vào màn hình chính</b> (hoặc <b>Cài đặt ứng dụng</b>).<br>3. Chạm <b>Thêm</b> — xong!',
      installBodyIOS: '1. Chạm nút <b>Chia sẻ</b> (□↑) ở dưới Safari.<br>2. Cuộn xuống và chạm <b>Thêm vào MH chính</b>.<br>3. Chạm <b>Thêm</b> — xong!',
      installBodyPC: 'Nhấn <b>biểu tượng cài đặt</b> ở cuối thanh địa chỉ Chrome, hoặc mở menu trình duyệt và chọn <b>Cài đặt ReadClick</b>.',
      installBodyOther: 'Mở menu trình duyệt và chọn <b>Thêm vào màn hình chính</b> hoặc <b>Cài đặt ứng dụng</b>.',
      toastWord: '{w} — {m}', noAudio: 'Không phát được âm thanh.', listenHint: 'Chạm một từ để nghe từ đó',
    },
    id: {
      docTitle: 'ReadClick — Latihan Membaca Gratis per Level',
      targetKoShort: 'Korea', targetEnShort: 'Inggris', uiLang: 'Bahasa tampilan',
      install: 'Tambah ke Layar Utama', installTitle: 'Pasang di layar utama seperti aplikasi', ok: 'OK',
      heroTitle: 'Dengar, tirukan, dan jadilah makin lancar membaca',
      heroSub: 'Gratis · Tanpa daftar · Untuk anak hingga lansia',
      statToday: 'Kalimat hari ini', statStreak: 'Hari beruntun', statDone: 'Bacaan selesai',
      footTitle: 'Aplikasi belajar gratis lainnya',
      footTag: 'Gratis · Tanpa daftar · Tanpa iklan · Rp0 API berbayar',
      back: 'Daftar', showMeaning: 'Lihat arti', hideMeaning: 'Sembunyikan arti',
      play: 'Dengar semua', stop: 'Berhenti', speak: 'Ucapkan bersama', stopSpeak: 'Berhenti',
      speed: 'Kecepatan', repeat: 'Ulangi', keyWords: 'Kata kunci',
      manual: 'Saya sudah baca sendiri → Lanjut', contTitle: 'Lanjutkan membaca',
      g1t: '🎧 Pertama, dengarkan dulu', g1d: 'Ketuk kalimat atau [Dengar semua]. Kata-katanya bergerak seperti karaoke!',
      g2t: '✨ Ikuti kata yang bergerak dan ucapkan', g2d: 'Tunjuk tiap kata dan bacalah dengan suara nyaring.',
      g3t: '🎤 Perbaiki kata yang salah (merah)!', g3d: 'Tekan [Ucapkan bersama] lalu baca: kata benar hijau, kata salah merah! Ketuk kata merah untuk mendengar lagi.',
      next: 'Lanjut →', start: 'Mulai!', skip: 'Lewati', guideStep: 'Langkah {n} / 3', howTo: 'Cara pakai',
      lvNames: ['Pemula', 'Dasar', 'Pra-Menengah', 'Menengah', 'Mahir'],
      passCount: '{n} bacaan', progDone: '{d}/{t} selesai',
      statusListen: '🎧 Sedang mendengar… ikuti katanya dengan mata',
      statusSpeak: '🎤 Sedang mendengar… baca dengan jelas ya!',
      micUnsupported: 'Browser ini tidak bisa memakai mikrofon. Gunakan tombol [Saya sudah baca sendiri → Lanjut] di bawah.',
      micDenied: 'Izin mikrofon diperlukan. Izinkan lalu coba lagi, atau gunakan tombol di bawah.',
      micError: 'Suaranya kurang terdengar. Coba lagi atau gunakan tombol di bawah.',
      micNoSpeech: 'Tidak ada suara yang terdengar. Tekan [Ucapkan bersama] lalu baca nyaring, atau gunakan tombol di bawah.',
      donePerfect: 'Sempurna!', doneGreat: 'Bagus sekali!', doneRead: 'Sudah dibaca!',
      doneManual: '✍️ Selesai membaca mandiri',
      scoreLabel: 'Ketepatan', saidLabel: '🗣️ Yang terdengar', missedTitle: 'Ketuk kata yang salah untuk mendengar lagi 👇',
      retry: 'Ucapkan lagi', nextPassage: 'Bacaan berikutnya →', home: 'Beranda', allDone: 'Semua bacaan selesai! 🎉',
      todayN: '{n} kalimat hari ini', streakN: 'Beruntun {d} hari', completedN: '{d}/{t} selesai',
      installBodyAndroid: '1. Ketuk menu <b>⋮</b> di kanan atas Chrome.<br>2. Ketuk <b>Tambah ke layar utama</b> (atau <b>Instal aplikasi</b>).<br>3. Ketuk <b>Tambah</b> — selesai!',
      installBodyIOS: '1. Ketuk tombol <b>Bagikan</b> (□↑) di bawah Safari.<br>2. Gulir ke bawah dan ketuk <b>Tambah ke Layar Utama</b>.<br>3. Ketuk <b>Tambah</b> — selesai!',
      installBodyPC: 'Klik <b>ikon pasang</b> di ujung kanan bilah alamat Chrome, atau buka menu browser dan pilih <b>Instal ReadClick</b>.',
      installBodyOther: 'Buka menu browser lalu pilih <b>Tambah ke layar utama</b> atau <b>Instal aplikasi</b>.',
      toastWord: '{w} — {m}', noAudio: 'Suara tidak bisa diputar.', listenHint: 'Ketuk kata untuk mendengar dari kata itu',
    },
    ar: {
      docTitle: 'ريد كليك — تدريب قراءة مجاني حسب المستوى',
      targetKoShort: 'الكورية', targetEnShort: 'الإنجليزية', uiLang: 'لغة الواجهة',
      install: 'أضف إلى الشاشة الرئيسية', installTitle: 'تثبيت على الشاشة الرئيسية كتطبيق', ok: 'حسناً',
      heroTitle: 'استمع وردّد وستتحسن قراءتك',
      heroSub: 'مجاني · بدون تسجيل · للأطفال وكبار السن',
      statToday: 'جمل اليوم', statStreak: 'أيام متتالية', statDone: 'نصوص مكتملة',
      footTitle: 'تطبيقات تعلم مجانية تستحق التجربة',
      footTag: 'مجاني · بدون تسجيل · بدون إعلانات · 0 API مدفوع',
      back: 'القائمة', showMeaning: 'إظهار المعنى', hideMeaning: 'إخفاء المعنى',
      play: 'استمع للكل', stop: 'إيقاف', speak: 'ردّد بصوتك', stopSpeak: 'إيقاف الاستماع',
      speed: 'السرعة', repeat: 'تكرار', keyWords: 'الكلمات المهمة',
      manual: 'قرأتُ بنفسي → التالي', contTitle: 'أكمل القراءة',
      g1t: '🎧 أولاً استمع بأذنك', g1d: 'اضغط على جملة أو [استمع للكل]. الكلمات تتحرك مثل الكاريوكي!',
      g2t: '✨ تابع الكلمات المتحركة وردّد بصوت عالٍ', g2d: 'أشر إلى كل كلمة واقرأها بصوت مرتفع.',
      g3t: '🎤 صحّح الكلمات الخاطئة باللون الأحمر!', g3d: 'اضغط [ردّد بصوتك] ثم اقرأ: الكلمات الصحيحة بالأخضر والخاطئة بالأحمر! اضغط الكلمة الحمراء لتسمعها مرة أخرى.',
      next: 'التالي →', start: 'ابدأ!', skip: 'تخطي', guideStep: 'الخطوة {n} / 3', howTo: 'طريقة الاستخدام',
      lvNames: ['مبتدئ', 'أساسي', 'ما قبل المتوسط', 'متوسط', 'متقدم'],
      passCount: '{n} نصوص', progDone: '{d}/{t} مكتمل',
      statusListen: '🎧 يستمع… تابع الكلمات بعينيك',
      statusSpeak: '🎤 يستمع… اقرأ بوضوح وهدوء!',
      micUnsupported: 'هذا المتصفح لا يدعم الميكروفون. استخدم زر [قرأتُ بنفسي → التالي] بالأسفل للمتابعة.',
      micDenied: 'يلزم السماح بالميكروفون. اسمح به ثم أعد المحاولة، أو استخدم الزر بالأسفل.',
      micError: 'لم أسمعك جيداً. أعد المحاولة أو استخدم الزر بالأسفل.',
      micNoSpeech: 'لم أسمع صوتاً. اضغط [ردّد بصوتك] واقرأ بصوت عالٍ، أو استخدم الزر بالأسفل.',
      donePerfect: 'ممتاز!', doneGreat: 'أحسنت!', doneRead: 'لقد قرأت!',
      doneManual: '✍️ أكملت القراءة بنفسك',
      scoreLabel: 'الدقة', saidLabel: '🗣️ ما سمعته', missedTitle: 'اضغط الكلمات الخاطئة لتسمعها مرة أخرى 👇',
      retry: 'ردّد مرة أخرى', nextPassage: 'النص التالي →', home: 'الرئيسية', allDone: 'أكملت جميع النصوص! 🎉',
      todayN: '{n} جملة اليوم', streakN: '{d} أيام متتالية', completedN: '{d}/{t} مكتمل',
      installBodyAndroid: '1. اضغط قائمة <b>⋮</b> أعلى يمين Chrome.<br>2. اضغط <b>إضافة إلى الشاشة الرئيسية</b> (أو <b>تثبيت التطبيق</b>).<br>3. اضغط <b>إضافة</b> — انتهى!',
      installBodyIOS: '1. اضغط زر <b>المشاركة</b> (□↑) أسفل Safari.<br>2. مرّر للأسفل واضغط <b>إضافة إلى الشاشة الرئيسية</b>.<br>3. اضغط <b>إضافة</b> — انتهى!',
      installBodyPC: 'انقر <b>أيقونة التثبيت</b> في نهاية شريط عنوان Chrome، أو افتح قائمة المتصفح واختر <b>تثبيت ReadClick</b>.',
      installBodyOther: 'افتح قائمة المتصفح واختر <b>إضافة إلى الشاشة الرئيسية</b> أو <b>تثبيت التطبيق</b>.',
      toastWord: '{w} — {m}', noAudio: 'تعذّر تشغيل الصوت.', listenHint: 'اضغط كلمة لتسمع منها',
    },
  };
  /* ═══════════════ v1.1.0 신규 문구 (공유 · 후기 · 한 아이디 통합 이력) — 6개 언어 ═══════════════ */
  const EXTRA_I18N = {
    ko: {
      shareTitleBtn: '앱 공유하기', shareBtn: '친구에게 공유하기', shareBtnShort: '공유', shareHeroBtn: '공유하기',
      duetCtaTitle: '15초 듀엣 챌린지', duetCtaSub: 'Can you say it in Korean? · 15초에 따라 말해 보세요 →',
      shareAppTitle: '읽기클릭 — 레벨별 무료 읽기 훈련',
      shareText: '듣고, 따라 말하고, 틀린 단어만 빨간색으로 다시 잡는 무료 읽기 훈련! 한국어·영어 40지문',
      shareCopied: '✅ 링크가 복사됐어요!', shareCardTitle: '친구에게 읽기클릭을 보내 보세요',
      shareCardDesc: '아래 주소를 복사해 카톡·문자로 보내면 돼요.', shareCopyBtn: '링크 복사', shareClose: '닫기',
      shareFail: '링크를 복사하지 못했어요. 위 주소를 길게 눌러 복사해 주세요.',
      loginBtn: '로그인', myHistoryBtn: '내 이력',
      heroAccountGuest: '👤 로그인하면 기록이 합쳐져요',
      heroAccountUser: '📊 {name} 님 · 내 통합 이력 보기',
      authSelectTitle: '로그인 / 회원가입', authTitleLogin: '로그인', authTitleSignup: '회원가입',
      authNote: '말문클릭·영고와 같은 계정으로 로그인해요. 영고에서 Google로 가입했다면 [Google로 로그인]을 누르세요. 비로그인도 읽기는 100% 무료!',
      authName: '이름 (선택)', authEmail: '이메일', authPassword: '비밀번호 (6자 이상)',
      authLoginSubmit: '로그인', authSignupSubmit: '가입하고 시작하기', authGuestTrial: '비로그인으로 계속하기',
      authErrInvalidEmail: '이메일 형식을 확인해 주세요.', authErrWeak: '비밀번호는 6자 이상이어야 해요.',
      authErrWrong: '이메일 또는 비밀번호가 맞지 않아요.', authErrExists: '이미 가입된 이메일이에요. 로그인해 주세요.',
      authErrNetwork: '인터넷 연결을 확인하고 다시 시도해 주세요.', authErrGeneral: '잠시 후 다시 시도해 주세요.',
      authOr: '또는', authGoogle: 'Google로 로그인',
      authGoogleUnavailable: '지금은 Google 로그인을 열 수 없어요. 잠시 후 다시 시도하거나 이메일로 가입해 주세요.',
      authGoogleFailed: 'Google 로그인을 끝내지 못했어요. 다시 시도해 주세요.',
      authForgot: '🔑 비밀번호 재설정 메일 받기', authForgotNeedEmail: '이메일을 먼저 입력하고 눌러 주세요.',
      authForgotSent: '✅ 재설정 메일을 보냈어요. 받은편지함(스팸함 포함)을 확인해 주세요. 메일이 안 오면 이 이메일로 가입한 계정이 없을 수 있어요.',
      authForgotGoogle: '이 이메일은 영고에서 Google 로그인으로 가입한 계정이에요. 아래 [Google로 로그인]을 눌러 주세요.',
      authForgotYounggoPw: '영고에서 이메일·비밀번호로 가입한 계정이에요. 비밀번호가 생각나지 않으면 Google로 로그인하거나 영고에서 확인해 주세요.',
      authForgotNoAccount: '재설정할 계정을 찾지 못했어요. [회원가입]으로 새로 만들거나 [Google로 로그인]을 눌러 보세요.',
      authForgotFail: '지금은 메일을 보낼 수 없어요. 잠시 후 다시 시도해 주세요.',
      authErrUseGoogle: '이 이메일은 영고에서 Google로 가입한 계정이에요. 아래 [Google로 로그인]을 눌러 주세요.',
      authErrCheck: '이메일 또는 비밀번호가 맞지 않아요. 비밀번호를 잊었다면 [🔑 비밀번호 재설정 메일 받기]를, 영고에서 Google로 가입했다면 [Google로 로그인]을 눌러 보세요.',
      histProviderGoogle: '영고 Google 계정',
      meaningOff: '🙈 해석 숨김 · 켜기', meaningOn: '📖 해석 보임 · 끄기',
      micRetryBtn: '다시 말하기', micPreparing: '🎤 마이크 준비 중…', micRestarting: '🎤 다시 듣고 있어요… 또박또박 읽어 보세요!',
      micNoSpeech: '아직 소리가 들리지 않았어요. [🔁 다시 말하기]를 누르고 문장을 또박또박 읽어 보세요. 계속 안 되면 아래 [✍️ 직접 따라 읽었어요 → 다음]을 눌러도 돼요.',
      authBusy: '확인 중…', authWelcome: '✅ {name} 님, 로그인됐어요! 기록이 합쳐져요.',
      authLogout: '로그아웃', authLoggedOut: '로그아웃했어요.',
      reviewTitle: '⭐ 읽기클릭은 어땠나요?', reviewSub: '별을 누르고 한 줄만 남겨 주세요. (10초)',
      reviewNick: '닉네임 (선택)', reviewPh: '한 줄 후기를 남겨 주세요 (최대 200자)',
      reviewSubmit: '후기 남기기', reviewSending: '보내는 중…', reviewThanks: '🙏 후기 감사합니다!',
      reviewNeedStar: '별점을 먼저 눌러 주세요.', reviewTooShort: '한 줄만이라도 써 주세요.',
      reviewTooLong: '200자까지만 써 주세요.', reviewNoUrl: '주소(링크)는 쓸 수 없어요.',
      reviewFail: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.', reviewListTitle: '다른 사람들의 한 줄 후기',
      reviewAvg: '평균 ★ {avg} · {n}개', reviewEmpty: '아직 후기가 없어요. 첫 번째 후기를 남겨 보세요!',
      reviewDelete: '삭제', reviewDeleted: '후기를 지웠어요.', reviewMine: '내 후기', writeReview: '한 줄 후기 남기기',
      reviewStarsAria: '별점 {n}점',
      histTitle: '📊 내 통합 학습 이력', histSub: '말문클릭 · 영고 · 읽기클릭 · 배틀링고',
      histLoading: '불러오는 중…', histSentences: '읽은 문장', histPassages: '완료한 지문',
      histStars: '모은 별', histXp: '총 XP', histStreak: '연속 학습', histDayUnit: '{n}일',
      histAllTotal: '모든 앱 합계', histReadclick: '📖 읽기클릭', histMalmun: '👆 말문클릭', histYounggo: '🎓 영고', histOthers: '기타 앱',
      histSessionsTotal: '통합 이력 {n}판', histSessionLine: '{n}판 · 마지막 {d}',
      histNoOther: '말문클릭·영고에서 #/학습 보상을 열면 그 앱의 별·XP 도 여기 합쳐져요.',
      histRefresh: '새로고침', histError: '이력을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.',
      histNote: '이메일 원문 대신 안전한 해시 키로 playon-academy 통합 기록에 저장해요.',
      histSiteRead: '문장 {s} · 지문 {p} · ★ {st} · ⚡ {xp}', histSiteReward: '★ {st} · ⚡ {xp} · 🔥 {stk}일',
      histProviderMalmun: '말문클릭 계정', histProviderYounggo: '영고 계정',
      histNoData: '아직 기록이 없어요. 지문 하나를 읽으면 여기에 바로 쌓여요.',
    },
    en: {
      shareTitleBtn: 'Share this app', shareBtn: 'Share with friends', shareBtnShort: 'Share', shareHeroBtn: 'Share',
      duetCtaTitle: '15s Duet Challenge', duetCtaSub: 'Can you say it in Korean? · Try in 15 seconds →',
      shareAppTitle: 'ReadClick — Free level-by-level reading practice',
      shareText: 'Listen, repeat, and catch only the missed words in red — free reading practice with 40 passages in Korean & English!',
      shareCopied: '✅ Link copied!', shareCardTitle: 'Send ReadClick to a friend',
      shareCardDesc: 'Copy the address below and send it in a message.', shareCopyBtn: 'Copy link', shareClose: 'Close',
      shareFail: "Couldn't copy the link. Long-press the address above.",
      loginBtn: 'Log in', myHistoryBtn: 'My history',
      heroAccountGuest: '👤 Log in to combine your Malmun Click & YoungGo records too',
      heroAccountUser: '📊 {name} · View my combined history',
      authSelectTitle: 'Log in / Sign up', authTitleLogin: 'Log in', authTitleSignup: 'Sign up',
      authNote: 'Use the same account as Malmun Click or YoungGo. Joined YoungGo with Google? Tap [Sign in with Google]. Reading stays 100% free without logging in!',
      authName: 'Name (optional)', authEmail: 'Email', authPassword: 'Password (6+ characters)',
      authLoginSubmit: 'Log in', authSignupSubmit: 'Sign up & start', authGuestTrial: 'Continue without logging in',
      authErrInvalidEmail: 'Please check your email address.', authErrWeak: 'Password must be at least 6 characters.',
      authErrWrong: 'Email or password is incorrect.', authErrExists: 'This email is already registered. Please log in.',
      authErrNetwork: 'Check your internet connection and try again.', authErrGeneral: 'Please try again in a moment.',
      authOr: 'or', authGoogle: 'Sign in with Google',
      authGoogleUnavailable: "Google sign-in can't open right now. Try again shortly or sign up with email.",
      authGoogleFailed: "Couldn't finish Google sign-in. Please try again.",
      authForgot: '🔑 Send password reset email', authForgotNeedEmail: 'Please type your email first.',
      authForgotSent: "✅ Reset email sent. Check your inbox (and spam). If nothing arrives, this email may not have an account.",
      authForgotGoogle: 'This email joined YoungGo with Google. Tap [Sign in with Google] below.',
      authForgotYounggoPw: 'This is a YoungGo email & password account. If you forgot the password, use Google sign-in or check YoungGo.',
      authForgotNoAccount: "Couldn't find an account to reset. Sign up or try [Sign in with Google].",
      authForgotFail: "Couldn't send the email right now. Please try again in a moment.",
      authErrUseGoogle: 'This email joined YoungGo with Google. Tap [Sign in with Google] below.',
      authErrCheck: 'Email or password is incorrect. If you forgot it, tap [🔑 Send password reset email]; if you joined YoungGo with Google, tap [Sign in with Google].',
      histProviderGoogle: 'YoungGo Google account',
      meaningOff: '🙈 Translation OFF · Tap to show', meaningOn: '📖 Translation ON · Tap to hide',
      micRetryBtn: 'Try again', micPreparing: '🎤 Getting the mic ready…', micRestarting: '🎤 Listening again… read aloud clearly!',
      micNoSpeech: "I still didn't hear you. Tap [🔁 Try again] and read the sentence aloud. You can also tap [✍️ I read it myself → Next] below.",
      authBusy: 'Checking…', authWelcome: '✅ Welcome, {name}! Your records are combined.',
      authLogout: 'Log out', authLoggedOut: 'Logged out.',
      reviewTitle: '⭐ How was ReadClick?', reviewSub: 'Tap the stars and leave one line. (10 seconds)',
      reviewNick: 'Nickname (optional)', reviewPh: 'Leave a one-line review (max 200 characters)',
      reviewSubmit: 'Post review', reviewSending: 'Sending…', reviewThanks: '🙏 Thank you for your review!',
      reviewNeedStar: 'Please tap the stars first.', reviewTooShort: 'Please write at least one line.',
      reviewTooLong: 'Please keep it under 200 characters.', reviewNoUrl: 'Links are not allowed.',
      reviewFail: "Couldn't save. Please try again in a moment.", reviewListTitle: 'One-line reviews from others',
      reviewAvg: 'Avg ★ {avg} · {n}', reviewEmpty: 'No reviews yet. Be the first!',
      reviewDelete: 'Delete', reviewDeleted: 'Review deleted.', reviewMine: 'Mine', writeReview: 'Leave a one-line review',
      reviewStarsAria: '{n} stars',
      histTitle: '📊 My combined learning history', histSub: 'Malmun Click · YoungGo · ReadClick · BattleLingo',
      histLoading: 'Loading…', histSentences: 'Sentences read', histPassages: 'Passages done',
      histStars: 'Stars earned', histXp: 'Total XP', histStreak: 'Day streak', histDayUnit: '{n} days',
      histAllTotal: 'All apps total', histReadclick: '📖 ReadClick', histMalmun: '👆 Malmun Click', histYounggo: '🎓 YoungGo', histOthers: 'Other apps',
      histSessionsTotal: '{n} unified sessions', histSessionLine: '{n} plays · last {d}',
      histNoOther: 'Open Rewards (#/rewards) in Malmun Click or YoungGo to include their stars & XP here too.',
      histRefresh: 'Refresh', histError: "Couldn't load history. Please try again in a moment.",
      histNote: 'Stored in the playon-academy unified record under a secure hash key instead of your raw email.',
      histSiteRead: '{s} sentences · {p} passages · ★ {st} · ⚡ {xp}', histSiteReward: '★ {st} · ⚡ {xp} · 🔥 {stk} days',
      histProviderMalmun: 'Malmun Click account', histProviderYounggo: 'YoungGo account',
      histNoData: 'No records yet. Read one passage and it appears here right away.',
    },
    ja: {
      shareTitleBtn: 'アプリを共有', shareBtn: '友だちに共有する', shareBtnShort: '共有', shareHeroBtn: '共有する',
      duetCtaTitle: '15秒デュエットチャレンジ', duetCtaSub: '韓国語で言える？・15秒で挑戦 →',
      shareAppTitle: '読みクリック — レベル別 無料リーディング練習',
      shareText: '聞いて、まねして、間違えた単語だけ赤でチェック — 韓国語・英語 40文章の無料リーディング練習！',
      shareCopied: '✅ リンクをコピーしました！', shareCardTitle: '友だちに読みクリックを送ろう',
      shareCardDesc: '下のアドレスをコピーしてメッセージで送れます。', shareCopyBtn: 'リンクをコピー', shareClose: '閉じる',
      shareFail: 'リンクをコピーできませんでした。上のアドレスを長押ししてコピーしてください。',
      loginBtn: 'ログイン', myHistoryBtn: 'マイ履歴',
      heroAccountGuest: '👤 ログインするとマルムンクリック・ヨンゴの記録も合算されます',
      heroAccountUser: '📊 {name} さん · 統合履歴を見る',
      authSelectTitle: 'ログイン / 新規登録', authTitleLogin: 'ログイン', authTitleSignup: '新規登録',
      authNote: 'マルムンクリック・ヨンゴと同じアカウントでログインできます。ヨンゴで Google 登録した方は [Googleでログイン] を押してください。ログインなしでも読む練習は100%無料！',
      authName: '名前（任意）', authEmail: 'メール', authPassword: 'パスワード（6文字以上）',
      authLoginSubmit: 'ログイン', authSignupSubmit: '登録して始める', authGuestTrial: 'ログインせずに続ける',
      authErrInvalidEmail: 'メールアドレスを確認してください。', authErrWeak: 'パスワードは6文字以上にしてください。',
      authErrWrong: 'メールまたはパスワードが違います。', authErrExists: 'すでに登録済みのメールです。ログインしてください。',
      authErrNetwork: 'インターネット接続を確認してもう一度お試しください。', authErrGeneral: 'しばらくしてからもう一度お試しください。',
      authOr: 'または', authGoogle: 'Googleでログイン',
      authGoogleUnavailable: '今は Google ログインを開けません。しばらくしてから、またはメール登録をご利用ください。',
      authGoogleFailed: 'Google ログインを完了できませんでした。もう一度お試しください。',
      authForgot: '🔑 パスワード再設定メールを送る', authForgotNeedEmail: '先にメールアドレスを入力してください。',
      authForgotSent: '✅ 再設定メールを送りました。受信箱（迷惑メール含む）を確認してください。届かない場合、このメールのアカウントがない可能性があります。',
      authForgotGoogle: 'このメールはヨンゴで Google ログイン登録したアカウントです。下の [Googleでログイン] を押してください。',
      authForgotYounggoPw: 'ヨンゴのメール・パスワード登録アカウントです。パスワードを忘れた場合は Google ログインを使うかヨンゴで確認してください。',
      authForgotNoAccount: '再設定できるアカウントが見つかりませんでした。新規登録するか [Googleでログイン] をお試しください。',
      authForgotFail: '今はメールを送れません。しばらくしてからもう一度お試しください。',
      authErrUseGoogle: 'このメールはヨンゴで Google 登録したアカウントです。下の [Googleでログイン] を押してください。',
      authErrCheck: 'メールまたはパスワードが違います。忘れた場合は [🔑 パスワード再設定メール] を、ヨンゴで Google 登録した方は [Googleでログイン] をお試しください。',
      histProviderGoogle: 'ヨンゴ Google アカウント',
      meaningOff: '🙈 訳は非表示 · 表示する', meaningOn: '📖 訳を表示中 · 隠す',
      micRetryBtn: 'もう一度話す', micPreparing: '🎤 マイクを準備中…', micRestarting: '🎤 もう一度聞いています… はっきり読みましょう！',
      micNoSpeech: 'まだ声が聞こえませんでした。[🔁 もう一度話す]を押して、ゆっくり読み上げてください。続かないときは下の [✍️ 自分で読めた → 次へ] でも進めます。',
      authBusy: '確認中…', authWelcome: '✅ {name} さん、ログインしました！記録が合算されます。',
      authLogout: 'ログアウト', authLoggedOut: 'ログアウトしました。',
      reviewTitle: '⭐ 読みクリックはどうでしたか？', reviewSub: '星を押して、ひとことだけ残してください。（10秒）',
      reviewNick: 'ニックネーム（任意）', reviewPh: 'ひとことレビュー（最大200字）',
      reviewSubmit: 'レビューを送る', reviewSending: '送信中…', reviewThanks: '🙏 レビューありがとうございます！',
      reviewNeedStar: 'まず星を押してください。', reviewTooShort: 'ひとことだけでも書いてください。',
      reviewTooLong: '200字以内にしてください。', reviewNoUrl: 'URL（リンク）は書けません。',
      reviewFail: '保存できませんでした。しばらくしてからお試しください。', reviewListTitle: 'みんなのひとことレビュー',
      reviewAvg: '平均 ★ {avg} · {n}件', reviewEmpty: 'まだレビューがありません。最初の一人に！',
      reviewDelete: '削除', reviewDeleted: 'レビューを削除しました。', reviewMine: '自分の', writeReview: 'ひとことレビューを残す',
      reviewStarsAria: '星 {n}個',
      histTitle: '📊 統合学習履歴', histSub: 'マルムンクリック · ヨンゴ · 読みクリック · バトルリンゴ',
      histLoading: '読み込み中…', histSentences: '読んだ文', histPassages: '完了した文章',
      histStars: '集めた星', histXp: '合計XP', histStreak: '連続学習', histDayUnit: '{n}日',
      histAllTotal: '全アプリ合計', histReadclick: '📖 読みクリック', histMalmun: '👆 マルムンクリック', histYounggo: '🎓 ヨンゴ', histOthers: 'その他',
      histSessionsTotal: '統合履歴 {n}回', histSessionLine: '{n}回 · 最後 {d}',
      histNoOther: 'マルムンクリック・ヨンゴで #/学習報酬 を開くと、そのアプリの星・XPもここに合算されます。',
      histRefresh: '更新', histError: '履歴を読み込めませんでした。しばらくしてからお試しください。',
      histNote: 'メール原文の代わりに安全なハッシュキーで playon-academy 統合記録に保存します。',
      histSiteRead: '文 {s} · 文章 {p} · ★ {st} · ⚡ {xp}', histSiteReward: '★ {st} · ⚡ {xp} · 🔥 {stk}日',
      histProviderMalmun: 'マルムンクリックのアカウント', histProviderYounggo: 'ヨンゴのアカウント',
      histNoData: 'まだ記録がありません。文章を1つ読むとすぐここに入ります。',
    },
    vi: {
      shareTitleBtn: 'Chia sẻ ứng dụng', shareBtn: 'Chia sẻ với bạn bè', shareBtnShort: 'Chia sẻ', shareHeroBtn: 'Chia sẻ',
      duetCtaTitle: 'Thách thức song ca 15 giây', duetCtaSub: 'Bạn nói được câu tiếng Hàn này không? · Thử trong 15 giây →',
      shareAppTitle: 'ReadClick — Luyện đọc miễn phí theo cấp độ',
      shareText: 'Nghe, nhại lại và chỉ bắt từ sai bằng màu đỏ — luyện đọc miễn phí 40 bài Hàn · Anh!',
      shareCopied: '✅ Đã sao chép liên kết!', shareCardTitle: 'Gửi ReadClick cho bạn bè',
      shareCardDesc: 'Sao chép địa chỉ bên dưới và gửi qua tin nhắn nhé.', shareCopyBtn: 'Sao chép liên kết', shareClose: 'Đóng',
      shareFail: 'Không sao chép được liên kết. Nhấn giữ địa chỉ ở trên để sao chép.',
      loginBtn: 'Đăng nhập', myHistoryBtn: 'Lịch sử của tôi',
      heroAccountGuest: '👤 Đăng nhập để gộp cả lịch sử Malmun Click & YoungGo',
      heroAccountUser: '📊 {name} · Xem lịch sử tổng hợp',
      authSelectTitle: 'Đăng nhập / Đăng ký', authTitleLogin: 'Đăng nhập', authTitleSignup: 'Đăng ký',
      authNote: 'Dùng cùng tài khoản với Malmun Click hoặc YoungGo. Đăng ký YoungGo bằng Google? Hãy nhấn [Đăng nhập bằng Google]. Đọc không cần đăng nhập vẫn 100% miễn phí!',
      authName: 'Tên (không bắt buộc)', authEmail: 'Email', authPassword: 'Mật khẩu (từ 6 ký tự)',
      authLoginSubmit: 'Đăng nhập', authSignupSubmit: 'Đăng ký & bắt đầu', authGuestTrial: 'Tiếp tục không đăng nhập',
      authErrInvalidEmail: 'Vui lòng kiểm tra địa chỉ email.', authErrWeak: 'Mật khẩu phải từ 6 ký tự trở lên.',
      authErrWrong: 'Email hoặc mật khẩu không đúng.', authErrExists: 'Email này đã được đăng ký. Vui lòng đăng nhập.',
      authErrNetwork: 'Kiểm tra kết nối mạng và thử lại.', authErrGeneral: 'Vui lòng thử lại sau giây lát.',
      authOr: 'hoặc', authGoogle: 'Đăng nhập bằng Google',
      authGoogleUnavailable: 'Hiện không mở được đăng nhập Google. Hãy thử lại sau hoặc đăng ký bằng email.',
      authGoogleFailed: 'Chưa hoàn tất đăng nhập Google. Vui lòng thử lại.',
      authForgot: '🔑 Gửi email đặt lại mật khẩu', authForgotNeedEmail: 'Hãy nhập email trước rồi nhấn nhé.',
      authForgotSent: '✅ Đã gửi email đặt lại. Hãy kiểm tra hộp thư (cả thư rác). Nếu không thấy, có thể email này chưa có tài khoản.',
      authForgotGoogle: 'Email này đăng ký YoungGo bằng Google. Hãy nhấn [Đăng nhập bằng Google] bên dưới.',
      authForgotYounggoPw: 'Đây là tài khoản YoungGo đăng ký bằng email & mật khẩu. Nếu quên mật khẩu, hãy dùng đăng nhập Google hoặc kiểm tra trên YoungGo.',
      authForgotNoAccount: 'Không tìm thấy tài khoản để đặt lại. Hãy đăng ký mới hoặc thử [Đăng nhập bằng Google].',
      authForgotFail: 'Hiện chưa gửi được email. Vui lòng thử lại sau.',
      authErrUseGoogle: 'Email này đăng ký YoungGo bằng Google. Hãy nhấn [Đăng nhập bằng Google] bên dưới.',
      authErrCheck: 'Email hoặc mật khẩu không đúng. Quên mật khẩu? Nhấn [🔑 Gửi email đặt lại mật khẩu]; đăng ký YoungGo bằng Google? Nhấn [Đăng nhập bằng Google].',
      histProviderGoogle: 'Tài khoản Google của YoungGo',
      meaningOff: '🙈 Bản dịch ĐANG ẨN · Bật', meaningOn: '📖 Bản dịch ĐANG HIỆN · Tắt',
      micRetryBtn: 'Nói lại', micPreparing: '🎤 Đang chuẩn bị micrô…', micRestarting: '🎤 Đang nghe lại… hãy đọc rõ ràng nhé!',
      micNoSpeech: 'Vẫn chưa nghe được giọng nói. Hãy nhấn [🔁 Nói lại] và đọc to câu nhé. Nếu vẫn không được, nhấn [✍️ Tôi đã tự đọc → Tiếp] bên dưới.',
      authBusy: 'Đang kiểm tra…', authWelcome: '✅ Chào {name}! Lịch sử của bạn đã được gộp.',
      authLogout: 'Đăng xuất', authLoggedOut: 'Đã đăng xuất.',
      reviewTitle: '⭐ Bạn thấy ReadClick thế nào?', reviewSub: 'Chạm vào sao và để lại một dòng. (10 giây)',
      reviewNick: 'Biệt danh (không bắt buộc)', reviewPh: 'Để lại đánh giá một dòng (tối đa 200 ký tự)',
      reviewSubmit: 'Gửi đánh giá', reviewSending: 'Đang gửi…', reviewThanks: '🙏 Cảm ơn bạn đã đánh giá!',
      reviewNeedStar: 'Hãy chạm vào số sao trước.', reviewTooShort: 'Hãy viết ít nhất một dòng.',
      reviewTooLong: 'Tối đa 200 ký tự thôi nhé.', reviewNoUrl: 'Không được dán đường link.',
      reviewFail: 'Không lưu được. Vui lòng thử lại sau.', reviewListTitle: 'Đánh giá một dòng của mọi người',
      reviewAvg: 'TB ★ {avg} · {n}', reviewEmpty: 'Chưa có đánh giá nào. Hãy là người đầu tiên!',
      reviewDelete: 'Xóa', reviewDeleted: 'Đã xóa đánh giá.', reviewMine: 'Của tôi', writeReview: 'Viết đánh giá một dòng',
      reviewStarsAria: '{n} sao',
      histTitle: '📊 Lịch sử học tập tổng hợp', histSub: 'Malmun Click · YoungGo · ReadClick · BattleLingo',
      histLoading: 'Đang tải…', histSentences: 'Câu đã đọc', histPassages: 'Bài đã xong',
      histStars: 'Sao đã gom', histXp: 'Tổng XP', histStreak: 'Chuỗi ngày', histDayUnit: '{n} ngày',
      histAllTotal: 'Tổng tất cả ứng dụng', histReadclick: '📖 ReadClick', histMalmun: '👆 Malmun Click', histYounggo: '🎓 YoungGo', histOthers: 'Ứng dụng khác',
      histSessionsTotal: '{n} lượt tổng hợp', histSessionLine: '{n} lượt · cuối {d}',
      histNoOther: 'Mở #/rewards (Phần thưởng) trong Malmun Click hoặc YoungGo để gộp cả sao & XP của ứng dụng đó vào đây.',
      histRefresh: 'Tải lại', histError: 'Không tải được lịch sử. Vui lòng thử lại sau.',
      histNote: 'Lưu trong bản ghi tổng hợp playon-academy bằng khóa băm an toàn thay vì email gốc.',
      histSiteRead: '{s} câu · {p} bài · ★ {st} · ⚡ {xp}', histSiteReward: '★ {st} · ⚡ {xp} · 🔥 {stk} ngày',
      histProviderMalmun: 'Tài khoản Malmun Click', histProviderYounggo: 'Tài khoản YoungGo',
      histNoData: 'Chưa có dữ liệu. Đọc một bài là sẽ hiện ở đây ngay.',
    },
    id: {
      shareTitleBtn: 'Bagikan aplikasi', shareBtn: 'Bagikan ke teman', shareBtnShort: 'Bagikan', shareHeroBtn: 'Bagikan',
      duetCtaTitle: 'Tantangan Duet 15 Detik', duetCtaSub: 'Bisa bilang ini dalam bahasa Korea? · Coba dalam 15 detik →',
      shareAppTitle: 'ReadClick — Latihan Membaca Gratis per Level',
      shareText: 'Dengar, tirukan, dan tangkap hanya kata yang salah dengan warna merah — latihan baca gratis 40 teks Korea · Inggris!',
      shareCopied: '✅ Tautan disalin!', shareCardTitle: 'Kirim ReadClick ke teman',
      shareCardDesc: 'Salin alamat di bawah dan kirim lewat pesan.', shareCopyBtn: 'Salin tautan', shareClose: 'Tutup',
      shareFail: 'Tautan tidak bisa disalin. Tekan lama alamat di atas untuk menyalin.',
      loginBtn: 'Masuk', myHistoryBtn: 'Riwayat saya',
      heroAccountGuest: '👤 Masuk untuk menggabungkan riwayat Malmun Click & YoungGo',
      heroAccountUser: '📊 {name} · Lihat riwayat gabungan saya',
      authSelectTitle: 'Masuk / Daftar', authTitleLogin: 'Masuk', authTitleSignup: 'Daftar',
      authNote: 'Gunakan akun yang sama dengan Malmun Click atau YoungGo. Daftar YoungGo lewat Google? Ketuk [Masuk dengan Google]. Belajar tanpa masuk tetap 100% gratis!',
      authName: 'Nama (opsional)', authEmail: 'Email', authPassword: 'Kata sandi (6+ karakter)',
      authLoginSubmit: 'Masuk', authSignupSubmit: 'Daftar & mulai', authGuestTrial: 'Lanjut tanpa masuk',
      authErrInvalidEmail: 'Periksa alamat email Anda.', authErrWeak: 'Kata sandi minimal 6 karakter.',
      authErrWrong: 'Email atau kata sandi salah.', authErrExists: 'Email ini sudah terdaftar. Silakan masuk.',
      authErrNetwork: 'Periksa koneksi internet lalu coba lagi.', authErrGeneral: 'Coba lagi sebentar lagi.',
      authOr: 'atau', authGoogle: 'Masuk dengan Google',
      authGoogleUnavailable: 'Masuk dengan Google belum bisa dibuka. Coba lagi nanti atau daftar dengan email.',
      authGoogleFailed: 'Masuk dengan Google belum selesai. Silakan coba lagi.',
      authForgot: '🔑 Kirim email atur ulang kata sandi', authForgotNeedEmail: 'Isi email dulu lalu ketuk lagi ya.',
      authForgotSent: '✅ Email atur ulang sudah dikirim. Cek kotak masuk (termasuk spam). Kalau tidak ada, mungkin email ini belum punya akun.',
      authForgotGoogle: 'Email ini mendaftar YoungGo lewat Google. Ketuk [Masuk dengan Google] di bawah.',
      authForgotYounggoPw: 'Ini akun YoungGo dengan email & kata sandi. Jika lupa kata sandi, coba masuk dengan Google atau cek di YoungGo.',
      authForgotNoAccount: 'Tidak menemukan akun untuk diatur ulang. Silakan daftar baru atau coba [Masuk dengan Google].',
      authForgotFail: 'Belum bisa mengirim email sekarang. Coba lagi sebentar lagi.',
      authErrUseGoogle: 'Email ini mendaftar YoungGo lewat Google. Ketuk [Masuk dengan Google] di bawah.',
      authErrCheck: 'Email atau kata sandi salah. Lupa sandi? Ketuk [🔑 Kirim email atur ulang]; daftar YoungGo lewat Google? Ketuk [Masuk dengan Google].',
      histProviderGoogle: 'Akun Google YoungGo',
      meaningOff: '🙈 Terjemahan NONAKTIF · Tampilkan', meaningOn: '📖 Terjemahan AKTIF · Sembunyikan',
      micRetryBtn: 'Coba lagi', micPreparing: '🎤 Menyiapkan mikrofon…', micRestarting: '🎤 Mendengarkan lagi… baca dengan jelas!',
      micNoSpeech: 'Belum terdengar suara. Ketuk [🔁 Coba lagi] lalu baca kalimatnya dengan jelas. Masih tidak bisa? Ketuk [✍️ Saya sudah baca sendiri → Lanjut] di bawah.',
      authBusy: 'Memeriksa…', authWelcome: '✅ Selamat datang, {name}! Riwayat Anda digabungkan.',
      authLogout: 'Keluar', authLoggedOut: 'Sudah keluar.',
      reviewTitle: '⭐ Bagaimana ReadClick?', reviewSub: 'Ketuk bintang dan tinggalkan satu baris. (10 detik)',
      reviewNick: 'Nama panggilan (opsional)', reviewPh: 'Tulis ulasan satu baris (maks 200 karakter)',
      reviewSubmit: 'Kirim ulasan', reviewSending: 'Mengirim…', reviewThanks: '🙏 Terima kasih atas ulasannya!',
      reviewNeedStar: 'Ketuk bintang dulu ya.', reviewTooShort: 'Tulis minimal satu baris.',
      reviewTooLong: 'Maksimal 200 karakter.', reviewNoUrl: 'Tautan tidak boleh ditulis.',
      reviewFail: 'Gagal menyimpan. Coba lagi sebentar lagi.', reviewListTitle: 'Ulasan satu baris dari orang lain',
      reviewAvg: 'Rata-rata ★ {avg} · {n}', reviewEmpty: 'Belum ada ulasan. Jadilah yang pertama!',
      reviewDelete: 'Hapus', reviewDeleted: 'Ulasan dihapus.', reviewMine: 'Saya', writeReview: 'Tulis ulasan satu baris',
      reviewStarsAria: '{n} bintang',
      histTitle: '📊 Riwayat belajar gabungan', histSub: 'Malmun Click · YoungGo · ReadClick · BattleLingo',
      histLoading: 'Memuat…', histSentences: 'Kalimat dibaca', histPassages: 'Teks selesai',
      histStars: 'Bintang terkumpul', histXp: 'Total XP', histStreak: 'Hari beruntun', histDayUnit: '{n} hari',
      histAllTotal: 'Total semua aplikasi', histReadclick: '📖 ReadClick', histMalmun: '👆 Malmun Click', histYounggo: '🎓 YoungGo', histOthers: 'Aplikasi lain',
      histSessionsTotal: '{n} sesi gabungan', histSessionLine: '{n} sesi · terakhir {d}',
      histNoOther: 'Buka #/rewards di Malmun Click atau YoungGo agar bintang & XP aplikasi itu juga ikut di sini.',
      histRefresh: 'Muat ulang', histError: 'Riwayat gagal dimuat. Coba lagi sebentar lagi.',
      histNote: 'Disimpan di catatan gabungan playon-academy dengan kunci hash aman, bukan email asli.',
      histSiteRead: '{s} kalimat · {p} teks · ★ {st} · ⚡ {xp}', histSiteReward: '★ {st} · ⚡ {xp} · 🔥 {stk} hari',
      histProviderMalmun: 'Akun Malmun Click', histProviderYounggo: 'Akun YoungGo',
      histNoData: 'Belum ada catatan. Baca satu teks, langsung muncul di sini.',
    },
    ar: {
      shareTitleBtn: 'مشاركة التطبيق', shareBtn: 'شارك مع أصدقائك', shareBtnShort: 'مشاركة', shareHeroBtn: 'شارك',
      duetCtaTitle: 'تحدي الثنائي ١٥ ثانية', duetCtaSub: 'هل تستطيع قولها بالكورية؟ · جرّب في ١٥ ثانية →',
      shareAppTitle: 'ريد كليك — تدريب قراءة مجاني حسب المستوى',
      shareText: 'استمع وردّد وصحّح الكلمات الخاطئة بالأحمر — تدريب قراءة مجاني 40 نصاً بالكورية والإنجليزية!',
      shareCopied: '✅ تم نسخ الرابط!', shareCardTitle: 'أرسل ريد كليك إلى صديق',
      shareCardDesc: 'انسخ العنوان أدناه وأرسله في رسالة.', shareCopyBtn: 'نسخ الرابط', shareClose: 'إغلاق',
      shareFail: 'تعذّر نسخ الرابط. اضغط مطولاً على العنوان أعلاه.',
      loginBtn: 'تسجيل الدخول', myHistoryBtn: 'سجلي',
      heroAccountGuest: '👤 سجّل الدخول لتُجمع معك أيضاً نتائج مالمون كليك ويونغو',
      heroAccountUser: '📊 {name} · عرض سجلي المجمّع',
      authSelectTitle: 'تسجيل الدخول / إنشاء حساب', authTitleLogin: 'تسجيل الدخول', authTitleSignup: 'إنشاء حساب',
      authNote: 'استخدم نفس الحساب في مالمون كليك أو يونغو. سجّلت في يونغو عبر Google؟ اضغط [تسجيل الدخول بـ Google]. القراءة مجانية 100% بدون تسجيل!',
      authName: 'الاسم (اختياري)', authEmail: 'البريد الإلكتروني', authPassword: 'كلمة المرور (6 أحرف على الأقل)',
      authLoginSubmit: 'تسجيل الدخول', authSignupSubmit: 'إنشاء الحساب والبدء', authGuestTrial: 'المتابعة بدون تسجيل',
      authErrInvalidEmail: 'تحقق من صيغة البريد الإلكتروني.', authErrWeak: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.',
      authErrWrong: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', authErrExists: 'هذا البريد مسجّل بالفعل. سجّل الدخول.',
      authErrNetwork: 'تحقق من اتصال الإنترنت وحاول مرة أخرى.', authErrGeneral: 'حاول مرة أخرى بعد قليل.',
      authOr: 'أو', authGoogle: 'تسجيل الدخول بـ Google',
      authGoogleUnavailable: 'تعذّر فتح تسجيل الدخول بـ Google الآن. حاول لاحقاً أو سجّل بالبريد.',
      authGoogleFailed: 'لم يكتمل تسجيل الدخول بـ Google. حاول مرة أخرى.',
      authForgot: '🔑 إرسال بريد إعادة تعيين كلمة المرور', authForgotNeedEmail: 'اكتب بريدك الإلكتروني أولاً ثم اضغط.',
      authForgotSent: '✅ أُرسل بريد إعادة التعيين. تحقق من بريدك (ومجلد الرسائل غير المرغوبة). إن لم يصل، فقد لا يوجد حساب بهذا البريد.',
      authForgotGoogle: 'هذا البريد مسجّل في يونغو عبر Google. اضغط [تسجيل الدخول بـ Google] بالأسفل.',
      authForgotYounggoPw: 'هذا حساب يونغو بالبريد وكلمة المرور. إن نسيت كلمة المرور فاستخدم الدخول بـ Google أو تحقق في يونغو.',
      authForgotNoAccount: 'لم أجد حساباً لإعادة تعيينه. سجّل حساباً جديداً أو جرّب [تسجيل الدخول بـ Google].',
      authForgotFail: 'تعذّر إرسال البريد الآن. حاول مرة أخرى بعد قليل.',
      authErrUseGoogle: 'هذا البريد مسجّل في يونغو عبر Google. اضغط [تسجيل الدخول بـ Google] بالأسفل.',
      authErrCheck: 'البريد الإلكتروني أو كلمة المرور غير صحيحة. نسيت كلمة المرور؟ اضغط [🔑 إرسال بريد إعادة التعيين]، وإن كنت مسجلاً عبر Google فاضغط [تسجيل الدخول بـ Google].',
      histProviderGoogle: 'حساب Google في يونغو',
      meaningOff: '🙈 الترجمة مخفية · إظهار', meaningOn: '📖 الترجمة ظاهرة · إخفاء',
      micRetryBtn: 'حاول مرة أخرى', micPreparing: '🎤 جارٍ تجهيز الميكروفون…', micRestarting: '🎤 يستمع مرة أخرى… اقرأ بوضوح!',
      micNoSpeech: 'لم أسمع صوتك بعد. اضغط [🔁 حاول مرة أخرى] واقرأ الجملة بوضوح. وإن لم ينجح، اضغط [✍️ قرأتُ بنفسي → التالي] بالأسفل.',
      authBusy: 'جارٍ التحقق…', authWelcome: '✅ أهلاً {name}! تم تجميع نتائجك.',
      authLogout: 'تسجيل الخروج', authLoggedOut: 'تم تسجيل الخروج.',
      reviewTitle: '⭐ كيف كانت تجربتك مع ريد كليك؟', reviewSub: 'اضغط على النجوم واكتب سطراً واحداً. (10 ثوانٍ)',
      reviewNick: 'الاسم المستعار (اختياري)', reviewPh: 'اكتب تقييماً من سطر واحد (حتى 200 حرف)',
      reviewSubmit: 'إرسال التقييم', reviewSending: 'جارٍ الإرسال…', reviewThanks: '🙏 شكراً على تقييمك!',
      reviewNeedStar: 'اضغط على النجوم أولاً.', reviewTooShort: 'اكتب سطراً واحداً على الأقل.',
      reviewTooLong: 'حتى 200 حرف فقط.', reviewNoUrl: 'لا يُسمح بالروابط.',
      reviewFail: 'تعذّر الحفظ. حاول مرة أخرى بعد قليل.', reviewListTitle: 'تقييمات من سطر واحد من الآخرين',
      reviewAvg: 'المتوسط ★ {avg} · {n}', reviewEmpty: 'لا توجد تقييمات بعد. كن أول المقيّمين!',
      reviewDelete: 'حذف', reviewDeleted: 'تم حذف التقييم.', reviewMine: 'تقييمي', writeReview: 'اكتب تقييماً من سطر واحد',
      reviewStarsAria: '{n} نجوم',
      histTitle: '📊 سجل تعلمي المجمّع', histSub: 'مالمون كليك · يونغو · ريد كليك · باتل لينغو',
      histLoading: 'جارٍ التحميل…', histSentences: 'الجمل المقروءة', histPassages: 'النصوص المكتملة',
      histStars: 'النجوم المجمّعة', histXp: 'إجمالي XP', histStreak: 'أيام متتالية', histDayUnit: '{n} يوم',
      histAllTotal: 'مجموع كل التطبيقات', histReadclick: '📖 ريد كليك', histMalmun: '👆 مالمون كليك', histYounggo: '🎓 يونغو', histOthers: 'تطبيقات أخرى',
      histSessionsTotal: '{n} جلسة مجمّعة', histSessionLine: '{n} جلسة · آخرها {d}',
      histNoOther: 'افتح #/rewards (المكافآت) في مالمون كليك أو يونغو لتُجمع نجوم وXP تلك التطبيقات هنا أيضاً.',
      histRefresh: 'تحديث', histError: 'تعذّر تحميل السجل. حاول مرة أخرى بعد قليل.',
      histNote: 'يُحفظ في سجل playon-academy المجمّع بمفتاح تجزئة آمن بدلاً من بريدك الأصلي.',
      histSiteRead: '{s} جملة · {p} نص · ★ {st} · ⚡ {xp}', histSiteReward: '★ {st} · ⚡ {xp} · 🔥 {stk} يوم',
      histProviderMalmun: 'حساب مالمون كليك', histProviderYounggo: 'حساب يونغو',
      histNoData: 'لا توجد سجلات بعد. اقرأ نصاً واحداً وسيظهر هنا فوراً.',
    },
  };
  Object.keys(EXTRA_I18N).forEach((l) => { if (I18N[l]) Object.assign(I18N[l], EXTRA_I18N[l]); });

  const RTL_LANGS = { ar: true };
  const CLOUD = window.ReadClickCloud || null;

  function t(key, vars) {
    const dict = I18N[state.ui] || I18N.ko;
    let s = dict[key];
    if (s === undefined) s = I18N.ko[key];
    if (s === undefined) s = key;
    if (typeof s !== 'string') return s;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
    return s;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /* ═══════════════ 저장소 ═══════════════ */
  const LS = { stats: 'readclick_stats_v1', set: 'readclick_settings_v1', guide: 'readclick_guide_done_v1', nick: 'readclick_nick_v1', myRev: 'readclick_my_reviews_v1' };
  function lsGet(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }

  const state = {
    target: 'ko', ui: 'ko', rate: 1, repeat: false,
    passage: null, showMeaning: false,
    flat: [], results: null,
    guideIdx: 0, guideOpen: false,
    authMode: 'login',
    reviewStars: 0, reviews: [],
    // v1.1.7 — 🎤 15초 듀엣 챌린지(#/duet) 전용 상태
    duet: { open: false, c: 1, step: 'ready', gen: 0, heard: false, score: 0, transcript: '', rec: null, listenTimer: 0, turnTimer: 0, recTimer: 0 },
  };
  let stats = migrateStats(lsGet(LS.stats, null));

  /* v1.1.0 — 통합 이력용 통계 필드 마이그레이션(별·XP·일별 기록·최고 연속)
     기존 completed{key:{stars,score,day}} 만 있어도 별·XP·일별 기록을 복원한다(문장 수는 기존 total 유지). */
  function migrateStats(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    if (!s.completed || typeof s.completed !== 'object') s.completed = {};
    if (!s.days || typeof s.days !== 'object') s.days = {};
    if (typeof s.total !== 'number' || !isFinite(s.total)) s.total = 0;
    if (typeof s.streak !== 'number' || !isFinite(s.streak)) s.streak = 0;
    if (typeof s.bestStreak !== 'number' || !isFinite(s.bestStreak)) s.bestStreak = s.streak || 0;
    if (!s.lastDay) s.lastDay = '';
    if (!s.today) s.today = '';
    if (typeof s.todaySentences !== 'number' || !isFinite(s.todaySentences)) s.todaySentences = 0;
    // 별 합계 = 완료한 지문별 최고 별의 합
    let starsSum = 0;
    Object.keys(s.completed).forEach((k) => {
      const rec = s.completed[k];
      if (!rec || typeof rec !== 'object') { delete s.completed[k]; return; }
      const st = Math.max(0, Math.min(3, Number(rec.stars) || 0));
      rec.stars = st;
      starsSum += st;
      if (rec.day && !s.days[rec.day]) {
        // 예전 기록: 문장 수가 없어 별만으로 XP(별×5) 복원
        s.days[rec.day] = { sent: 0, pass: 1, stars: st, xp: st * 5 };
      }
    });
    if (typeof s.stars !== 'number' || s.stars !== starsSum) s.stars = starsSum;
    if (typeof s.xp !== 'number' || !isFinite(s.xp) || s.xp < 0) s.xp = s.total * 2 + s.stars * 5;
    return s;
  }
  const saved = lsGet(LS.set, {});
  if (saved.target === 'ko' || saved.target === 'en') state.target = saved.target;
  if (saved.ui && I18N[saved.ui]) state.ui = saved.ui;
  else {
    const nav = (navigator.language || 'ko').slice(0, 2).toLowerCase();
    if (I18N[nav]) state.ui = nav;
  }
  if ([0.75, 1, 1.25].indexOf(saved.rate) >= 0) state.rate = saved.rate;
  function saveSettings() { lsSet(LS.set, { target: state.target, ui: state.ui, rate: state.rate }); }

  function dayStr(d) {
    d = d || new Date();
    const p = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function yesterdayStr() { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); }
  function curStreak() { return (stats.lastDay === dayStr() || stats.lastDay === yesterdayStr()) ? (stats.streak || 0) : 0; }
  function todayCount() { return stats.today === dayStr() ? (stats.todaySentences || 0) : 0; }
  function allPassages() { const out = []; DATA[state.target].levels.forEach((l) => l.ps.forEach((p) => out.push(p))); return out; }
  function doneCount() { let n = 0; allPassages().forEach((p) => { if (stats.completed[state.target + ':' + p.id]) n++; }); return n; }

  /* ═══════════════ DOM 참조 ═══════════════ */
  const viewHome = $('#viewHome'), viewRead = $('#viewRead'), viewDuet = $('#viewDuet');
  const levelList = $('#levelList'), passageEl = $('#passage'), doneCard = $('#doneCard');
  const btnPlay = $('#btnPlay'), btnSpeak = $('#btnSpeak'), btnBack = $('#btnBack'), btnHome = $('#btnHome');
  const btnMeaning = $('#btnMeaning'), btnRepeat = $('#btnRepeat'), btnManual = $('#btnManual');
  const readStatus = $('#readStatus'), micNotice = $('#micNotice'), wordChips = $('#wordChips');
  const readLevel = $('#readLevel'), readTitle = $('#readTitle'), readTitleAlt = $('#readTitleAlt');
  const guideModal = $('#guideModal'), installModal = $('#installModal'), toastEl = $('#toast');
  // v1.1.0 — 공유 · 후기 · 한 아이디 통합 이력 UI
  const shareModal = $('#shareModal'), authModal = $('#authModal'), historyModal = $('#historyModal');
  const btnShareTop = $('#btnShareTop'), heroShareBtn = $('#heroShare'), btnAuth = $('#btnAuth'), heroAuth = $('#heroAuth'), heroAuthText = $('#heroAuthText');
  const reviewSection = $('#reviewSection'), reviewStarsEl = $('#reviewStars'), revNick = $('#revNick'), revText = $('#revText');
  const revCount = $('#revCount'), revSubmit = $('#revSubmit'), revMsg = $('#revMsg'), reviewSummary = $('#reviewSummary'), reviewList = $('#reviewList');
  const authTabLogin = $('#authTabLogin'), authTabSignup = $('#authTabSignup'), authForm = $('#authForm'), authNameField = $('#authNameField');
  const authName = $('#authName'), authEmail = $('#authEmail'), authPassword = $('#authPassword'), authMsg = $('#authMsg'), authSubmit = $('#authSubmit'), authSubmitText = $('#authSubmitText'), authGuest = $('#authGuest');
  const authForgot = $('#authForgot'), authGoogle = $('#authGoogle');
  const histAccount = $('#histAccount'), histBody = $('#histBody'), histRefresh = $('#histRefresh'), histLogout = $('#histLogout');

  /* ═══════════════ 토스트 ═══════════════ */
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1800);
  }

  /* ═══════════════ 단어 정규화·정렬(교정 엔진) ═══════════════ */
  function normWord(s) {
    return String(s || '').normalize('NFKC').toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^\p{L}\p{N}']/gu, '');
  }
  const CONTRACTIONS = {
    "i'm": 'i am', "it's": 'it is', "that's": 'that is', "don't": 'do not', "doesn't": 'does not',
    "can't": 'cannot', "won't": 'will not', "let's": 'let us', "we're": 'we are', "they're": 'they are',
    "you're": 'you are', "i've": 'i have', "i'll": 'i will', "we'll": 'we will', "there's": 'there is',
    "isn't": 'is not', "aren't": 'are not', "didn't": 'did not', "wasn't": 'was not', "weren't": 'were not',
    "haven't": 'have not', "hasn't": 'has not', "couldn't": 'could not', "shouldn't": 'should not',
    "wouldn't": 'would not', "who's": 'who is', "what's": 'what is',
  };
  const NUMWORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 12: 'twelve' };
  function expandParts(norm) {
    if (!norm) return [];
    if (CONTRACTIONS[norm]) return CONTRACTIONS[norm].split(' ');
    if (/^\d+$/.test(norm) && NUMWORDS[Number(norm)]) return [NUMWORDS[Number(norm)]];
    return [norm];
  }
  function lev(a, b) {
    const n = a.length, m = b.length;
    if (!n) return m; if (!m) return n;
    let prev = new Array(m + 1), cur = new Array(m + 1);
    for (let j = 0; j <= m; j++) prev[j] = j;
    for (let i = 1; i <= n; i++) {
      cur[0] = i;
      for (let j = 1; j <= m; j++) {
        const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      }
      const tmp = prev; prev = cur; cur = tmp;
    }
    return prev[m];
  }
  function tokenMatch(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    const d = lev(a, b), L = Math.max(a.length, b.length);
    if (L >= 4 && (1 - d / L) >= 0.74) return 1 - d / L;
    if (HANGUL.test(a) && HANGUL.test(b) && Math.min(a.length, b.length) >= 2 && d <= 1) return 0.8;
    return 0;
  }

  function buildFlat(passage) {
    const flat = [];
    passage.se.forEach((s, si) => {
      s.tok.forEach((tok, wi) => {
        flat.push({ si, wi, text: tok[0], t: tok[1], norm: normWord(tok[0]), el: null });
      });
    });
    return flat;
  }

  /** 발음 인식 결과(문자열)를 지문과 정렬해 단어별 일치도(0~1)와 점수(%)를 계산 */
  function computeResult(transcript) {
    const flat = state.flat;
    const nTok = flat.length;
    const tParts = [];
    flat.forEach((f, g) => {
      const ps = expandParts(f.norm);
      f.parts = ps;
      ps.forEach((p) => tParts.push({ g: g, part: p }));
    });
    const heardWords = String(transcript || '').split(/\s+/).map(normWord).filter(Boolean);
    const hParts = [];
    heardWords.forEach((w) => expandParts(w).forEach((p) => hParts.push(p)));

    const n = tParts.length, m = hParts.length, W = m + 1;
    const dp = new Float64Array((n + 1) * W);
    const cache = new Map();
    const matchAt = (i, j) => {
      const a = tParts[i].part, b = hParts[j];
      const k = a + '\u0001' + b;
      let v = cache.get(k);
      if (v === undefined) { v = tokenMatch(a, b); cache.set(k, v); }
      return v;
    };
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        let best = Math.max(dp[(i - 1) * W + j], dp[i * W + j - 1]);
        const s = matchAt(i - 1, j - 1);
        if (s > 0) {
          const v = dp[(i - 1) * W + j - 1] + s * 100 + 1;
          if (v > best) best = v;
        }
        dp[i * W + j] = best;
      }
    }
    const partScore = new Float64Array(n);
    let i = n, j = m;
    while (i > 0 && j > 0) {
      const cur = dp[i * W + j];
      const s = matchAt(i - 1, j - 1);
      if (s > 0 && Math.abs(cur - (dp[(i - 1) * W + j - 1] + s * 100 + 1)) < 1e-6) {
        partScore[i - 1] = s; i--; j--;
      } else if (dp[(i - 1) * W + j] >= dp[i * W + j - 1] - 1e-6) {
        i--;
      } else {
        j--;
      }
    }
    const sum = new Array(nTok).fill(0), cnt = new Array(nTok).fill(0);
    tParts.forEach((tp, k) => { sum[tp.g] += partScore[k]; cnt[tp.g] += 1; });
    const matched = sum.map((s, g) => (cnt[g] ? s / cnt[g] : 0));
    let total = 0;
    matched.forEach((v) => { total += v; });
    const score = Math.min(100, Math.round((100 * total) / Math.max(1, nTok)));
    const missed = [];
    matched.forEach((v, g) => { if (v < 0.5) missed.push(g); });
    return { matched: matched, score: score, missed: missed, heard: String(transcript || '').trim() };
  }

  /* ═══════════════ 렌더: 홈 ═══════════════ */
  const LV_EMOJI = ['🌱', '☕', '🚇', '🌍', '🎓'];
  function starsHtml(n) {
    let h = '';
    for (let i = 1; i <= 3; i++) h += i <= n ? '★' : '<span class="empty">★</span>';
    return h;
  }
  function renderHome() {
    applyStaticI18n();
    // 통계
    $('#stToday').textContent = todayCount();
    $('#stStreak').textContent = curStreak();
    $('#stDone').textContent = doneCount();
    // 이어서 읽기
    const list = allPassages();
    let next = null;
    for (let k = 0; k < list.length; k++) if (!stats.completed[state.target + ':' + list[k].id]) { next = list[k]; break; }
    const btnCont = $('#btnContinue');
    if (next) {
      btnCont.hidden = false;
      btnCont.querySelector('span').textContent = t('contTitle') + ' · Lv.' + next.lv + ' ' + next.ti;
      btnCont.onclick = () => openPassage(next);
    } else {
      btnCont.hidden = true;
      btnCont.onclick = null;
    }
    // 레벨 카드
    const levels = DATA[state.target].levels;
    const names = t('lvNames');
    levelList.innerHTML = levels.map((lv) => {
      const doneN = lv.ps.filter((p) => stats.completed[state.target + ':' + p.id]).length;
      const cards = lv.ps.map((p, idx) => {
        const rec = stats.completed[state.target + ':' + p.id];
        const st = rec ? rec.stars : 0;
        return '<button type="button" class="pass-btn' + (rec ? ' pass-done' : '') + '" data-id="' + esc(p.id) + '">' +
          '<span class="pass-top"><span class="pass-emoji">' + (rec ? '✅' : LV_EMOJI[lv.lv - 1]) + '</span>' +
          '<span class="pass-stars" aria-label="' + st + '/3">' + starsHtml(st) + '</span></span>' +
          '<span class="pass-title">' + (idx + 1) + '. ' + esc(p.ti) + '</span>' +
          '<span class="pass-alt">' + esc(p.ta) + '</span>' +
          '</button>';
      }).join('');
      return '<div class="level-card lv-' + lv.lv + '">' +
        '<div class="level-head"><div class="level-title"><span class="lv-badge">Lv.' + lv.lv + '</span>' +
        '<span class="lv-name">' + esc(names[lv.lv - 1]) + '</span></div>' +
        '<span class="lv-prog">' + esc(t('progDone', { d: doneN, t: lv.ps.length })) + ' · ' + esc(t('passCount', { n: lv.ps.length })) + '</span></div>' +
        '<div class="pass-grid">' + cards + '</div></div>';
    }).join('');
  }

  $('#levelList').addEventListener('click', (e) => {
    const b = e.target.closest('.pass-btn');
    if (!b) return;
    const p = allPassages().find((x) => x.id === b.getAttribute('data-id'));
    if (p) openPassage(p);
  });

  /* ═══════════════ 화면 전환 ═══════════════ */
  function showView(which) {
    viewHome.hidden = which !== 'home';
    viewRead.hidden = which !== 'read';
    viewDuet.hidden = which !== 'duet';
    document.body.classList.toggle('duet-on', which === 'duet');
    window.scrollTo(0, 0);
  }
  /* v1.1.4 — 지문 전환·목록 이동·언어 전환 때 미디어 세션을 통째로 정리(재생·인식·합성음성·타이머) */
  function resetMediaSession() {
    stopListen(true);
    stopSpeak();
    speak.final = ''; speak.interim = ''; speak.err = '';
    updatePlayBtn(); updateSpeakBtn();
    if (readStatus.classList.contains('speaking')) setStatus('');
  }
  function goHome() {
    resetMediaSession();
    if (state.duet && state.duet.open) exitDuet();
    hideDoneCard();
    hideMicNotice();
    state.passage = null;
    state.results = null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* */ }
    showView('home');
    renderHome();
  }
  function openPassage(p, fromHash) {
    resetMediaSession();
    if (state.duet && state.duet.open) exitDuet();
    state.passage = p;
    state.results = null;
    state.showMeaning = false;
    hideDoneCard(); hideMicNotice();
    setStatus('');
    showView('read');
    renderPassage();
    cloudTrack('start');
    try {
      if (!fromHash) history.replaceState(null, '', '#' + p.id);
      document.title = p.ti + ' — ' + t('docTitle');
    } catch (e) { /* */ }
  }

  /* ═══════════════ 렌더: 지문 화면 ═══════════════ */
  function renderPassage() {
    const p = state.passage;
    if (!p) return;
    const names = t('lvNames');
    readLevel.textContent = 'Lv.' + p.lv + ' · ' + names[p.lv - 1];
    readTitle.textContent = p.ti;
    readTitleAlt.textContent = p.ta;
    const oppLang = state.target === 'ko' ? 'en' : 'ko';
    readTitle.lang = state.target;
    readTitleAlt.lang = oppLang;
    passageEl.lang = state.target;
    document.documentElement.setAttribute('data-target', state.target);
    updateMeaningBtn();
    updatePlayBtn(); updateSpeakBtn(); updateRateButtons(); updateRepeatBtn();

    // 핵심 단어
    wordChips.innerHTML = p.wo.map((w, wi) =>
      '<button type="button" class="word-chip" data-wi="' + wi + '">' +
      '<span class="w" lang="' + state.target + '">🔊 ' + esc(w.w) + '</span><span class="m" lang="' + oppLang + '">' + esc(w.m) + '</span></button>'
    ).join('');

    // 지문 (문장 + 단어 토큰)
    state.flat = buildFlat(p);
    let g = 0;
    passageEl.innerHTML = p.se.map((s, si) => {
      const toks = s.tok.map((tk, wi) => {
        const gi = g++;
        state.flat[gi].el = null;
        return '<span class="kw" data-g="' + gi + '" data-si="' + si + '" data-wi="' + wi + '" role="button" tabindex="0" aria-label="' + esc(tk[0]) + '">' + esc(tk[0]) + '</span>';
      }).join(' ');
      return '<div class="sent" data-si="' + si + '">' +
        '<button type="button" class="sent-play" data-si="' + si + '" aria-label="▶">▶</button>' +
        '<div class="sent-text" lang="' + state.target + '" dir="ltr"><span class="sent-num">' + (si + 1) + '</span>' + toks + '</div>' +
        '<div class="sent-tr" lang="' + oppLang + '"' + (state.showMeaning ? '' : ' hidden') + ' dir="auto">💬 ' + esc(s.tr) + '</div>' +
        '</div>';
    }).join('');
    // el 연결
    $$('.kw', passageEl).forEach((el) => {
      const gi = Number(el.getAttribute('data-g'));
      if (state.flat[gi]) state.flat[gi].el = el;
    });
    sentEls = $$('.sent', passageEl);
  }

  let sentEls = [];
  function updateMeaningBtn() {
    const span = btnMeaning.querySelector('span');
    if (span) span.textContent = state.showMeaning ? t('meaningOn') : t('meaningOff');
    btnMeaning.setAttribute('aria-pressed', state.showMeaning ? 'true' : 'false');
    btnMeaning.classList.toggle('on', !!state.showMeaning);
  }
  btnMeaning.addEventListener('click', () => {
    state.showMeaning = !state.showMeaning;
    $$('.sent-tr', passageEl).forEach((el) => { el.hidden = !state.showMeaning; });
    updateMeaningBtn();
  });

  function updatePlayBtn() {
    const span = btnPlay.querySelector('span');
    if (span) span.textContent = listen.playing ? t('stop') : t('play');
    btnPlay.classList.toggle('recording', listen.playing);
  }
  function updateSpeakBtn() {
    const on = speak.active || speak.pending;
    const span = btnSpeak.querySelector('span');
    if (span) span.textContent = on ? t('stopSpeak') : t('speak');
    btnSpeak.classList.toggle('recording', on);
  }
  function updateRepeatBtn() { btnRepeat.setAttribute('aria-pressed', state.repeat ? 'true' : 'false'); }
  function updateRateButtons() {
    $$('.speed button').forEach((b) => {
      const r = parseFloat(b.getAttribute('data-rate'));
      b.classList.toggle('on', Math.abs(r - state.rate) < 0.001);
    });
  }
  function setStatus(text, isSpeak) {
    readStatus.textContent = text || '';
    readStatus.classList.toggle('speaking', !!isSpeak);
  }

  /* ═══════════════ 듣기(노래방 하이라이트 + 자동 스크롤) — v1.1.4 iOS Safari 안정화 ═══════════════
     · <audio> 는 index.html 에 미리 놓인 단일 엘리먼트(#rcAudio / #rcWordAudio)를 계속 재사용한다.
       → iOS Safari 는 사용자 손가락으로 한 번 재생(잠금 해제)된 엘리먼트면 다음 지문에서도 소리를 낸다.
     · 지문 전환·언어 전환·목록 이동 때는 stopListen/stopSpeak 이 세대(gen)를 올려
       재생·인식·합성음성·타이머를 모두 끊는다. 늦게 도착한 예전 콜백은 gen 이 달라서 무시된다. */
  const player = $('#rcAudio') || new Audio();
  player.preload = 'auto';
  const wordPlayer = $('#rcWordAudio') || new Audio();
  wordPlayer.preload = 'auto';
  const listen = { playing: false, si: 0, activeTok: -1, usingSpeech: false, gen: 0 };
  let rafId = 0;
  let speakUtter = null;
  let listenTimers = [];
  let playingGen = -1;
  let audioUnlocked = false;

  function listenLater(fn, ms) {
    const id = setTimeout(() => {
      const i = listenTimers.indexOf(id); if (i >= 0) listenTimers.splice(i, 1);
      fn();
    }, ms);
    listenTimers.push(id);
    return id;
  }
  function clearListenTimers() { listenTimers.forEach((t) => clearTimeout(t)); listenTimers = []; }

  /* iOS Safari: 첫 손가락 제스처에서 두 <audio> 를 무음 데이터로 한 번 재생해 잠금 해제 */
  function unlockAudio() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    try { if (navigator.audioSession && navigator.audioSession.type === 'auto') navigator.audioSession.type = 'playback'; } catch (e) { /* */ }
    const silent = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
    [player, wordPlayer].forEach((el) => {
      try {
        if (el.getAttribute('data-src-abs')) return;      // 이미 진짜 소리를 재생한 적이 있으면 건드리지 않는다
        if (el.getAttribute('src') && el.getAttribute('src') !== silent) return;
        el.src = silent;
        const pr = el.play(); if (pr && pr.catch) pr.catch(() => {});
      } catch (e) { /* */ }
    });
  }
  window.addEventListener('pointerdown', unlockAudio, { capture: true, passive: true });
  window.addEventListener('touchstart', unlockAudio, { capture: true, passive: true });

  /* 같은 엘리먼트를 재사용해서 소리 파일만 바꿔 끼운다 (iOS 잠금 해제 상태 유지) */
  function loadAudio(el, url, rate) {
    let abs = url;
    try { abs = new URL(url, location.href).href; } catch (e) { /* */ }
    const changed = el.getAttribute('data-src-abs') !== abs;
    if (changed) {
      el.setAttribute('data-src-abs', abs);
      el.src = url;
      try { el.load(); } catch (e) { /* */ }
    } else {
      try { el.currentTime = 0; } catch (e) { /* */ }
    }
    try { el.defaultPlaybackRate = rate; el.playbackRate = rate; } catch (e) { /* */ }
    return changed;
  }

  function clearActiveMarks() {
    $$('.kw-active', passageEl).forEach((e) => e.classList.remove('kw-active'));
    $$('.sent-active', passageEl).forEach((e) => e.classList.remove('sent-active'));
    listen.activeTok = -1;
  }
  function setActiveWord(si, idx) {
    if (listen.activeTok === idx && listen.si === si) return;
    $$('.kw-active', passageEl).forEach((e) => e.classList.remove('kw-active'));
    listen.activeTok = idx;
    const s = state.passage && state.passage.se[si];
    if (!s) return;
    let g = 0;
    for (let a = 0; a < si; a++) g += state.passage.se[a].tok.length;
    g += idx;
    const el = state.flat[g] && state.flat[g].el;
    if (el) el.classList.add('kw-active');
  }
  function scrollToSentence(si) {
    const el = sentEls[si];
    if (!el) return;
    try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
  }

  function stopListen(silent) {
    // 세대를 올려 늦게 도착하는 play()/trySeek/tick/ended 콜백을 모두 무효화한다
    listen.gen += 1;
    playingGen = -1;
    clearListenTimers();
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    const usedSpeech = listen.usingSpeech || !!speakUtter;
    listen.playing = false;
    listen.usingSpeech = false;
    try { player.pause(); } catch (e) { /* */ }
    player.onerror = null; player.onloadedmetadata = null;
    // v1.1.4: speechSynthesis.cancel() 은 합성 음성을 실제로 쓸 때만 (iOS 오디오 세션을 불필요하게 끊지 않는다)
    if (usedSpeech && window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) { /* */ } }
    speakUtter = null;
    clearActiveMarks();
    if (!silent) { updatePlayBtn(); if (readStatus.classList.contains('speaking')) setStatus(''); }
  }

  function playSentence(si, fromMs) {
    const p = state.passage;
    if (!p || !p.se[si]) return;
    fromMs = fromMs || 0;
    if (speak.active || speak.pending) stopSpeak();
    stopListen(true);
    const gen = listen.gen;
    listen.playing = true;
    listen.si = si;
    listen.usingSpeech = false;
    updatePlayBtn();
    const s = p.se[si];
    if (sentEls[si]) sentEls[si].classList.add('sent-active');
    scrollToSentence(si);
    setStatus(t('statusListen'));
    listen.activeTok = -1;

    // 이전 세대(같은 세대라도 si 가 같을 수 있으니 gen 으로 구분)의 콜백은 모두 무시
    const alive = () => listen.playing && listen.gen === gen && listen.si === si;

    const beginTickOnce = () => {
      if (!alive() || playingGen === gen) return;
      playingGen = gen;
      startTick(si, gen);
    };

    const fallback = () => {
      if (!alive()) return;
      player.onerror = null;
      listen.usingSpeech = true;
      speakFallback(si, fromMs, gen);
    };

    const startPlayback = (retried) => {
      if (!alive()) return;
      // iOS: 음성 인식이 오디오 세션을 잡았다 놓은 직후엔 재생이 묻히거나 거절된다 → playback 세션으로 되돌린다
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* */ }
      player.onerror = () => { if (alive()) fallback(); };
      player.onloadedmetadata = () => { if (alive()) { try { player.playbackRate = state.rate; } catch (e) { /* */ } } };
      loadAudio(player, s.au, state.rate);
      let pr;
      try { pr = player.play(); } catch (e) { pr = null; }
      if (pr && pr.then) {
        pr.then(() => {
          if (!alive()) return;
          if (fromMs > 0) {
            // 재생이 시작된 뒤에 위치를 옮긴다. 일부 브라우저는 첫 seek 를 놓치므로 위치가 잡힐 때까지
            // 돌아가다시 한 번씩 옮겨 준다(최대 약 1초).
            let tries = 0;
            const trySeek = () => {
              if (!alive() || playingGen === gen) return;
              if (player.currentTime * 1000 >= fromMs - 150 || tries >= 14) { beginTickOnce(); return; }
              tries += 1;
              try { player.currentTime = fromMs / 1000; } catch (e) { /* */ }
              listenLater(trySeek, 70);
            };
            trySeek();
          } else {
            beginTickOnce();
          }
        }).catch((err) => {
          if (!alive()) return;
          player.onerror = null;
          // iOS 가 첫 재생을 막았을 때(NotAllowedError) 280ms 뒤 한 번만 더 시도 → 그래도 안 되면 무료 합성음성 폴백
          if (!retried && err && err.name === 'NotAllowedError') {
            listenLater(() => { startPlayback(true); }, 280);
            return;
          }
          fallback();
        });
      } else {
        beginTickOnce();
      }
    };

    // 인식이 방금 끝난 직후(iOS 오디오 세션 전환 중)면 300ms 안전 텀을 두고 재생한다
    const gap = 300 - (Date.now() - lastSpeakEndAt);
    if (gap > 0) listenLater(() => startPlayback(false), gap);
    else startPlayback(false);
  }

  function startTick(si, gen) {
    if (rafId) cancelAnimationFrame(rafId);
    const s = state.passage && state.passage.se[si];
    if (!s) return;
    let last = -2;
    const step = () => {
      if (!listen.playing || listen.gen !== gen || listen.si !== si || listen.usingSpeech) return;
      const ms = player.currentTime * 1000;
      let idx = 0;
      for (let k = 0; k < s.tok.length; k++) {
        if (ms >= s.tok[k][1] - 30) idx = k; else break;
      }
      if (idx !== last) { last = idx; setActiveWord(si, idx); }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
  }

  function onSentenceEnd(si) {
    if (!listen.playing) return;
    const p = state.passage;
    if (!p) return;
    if (si + 1 < p.se.length) {
      playSentence(si + 1, 0);
    } else if (state.repeat) {
      playSentence(0, 0);
    } else {
      stopListen();
    }
  }
  player.addEventListener('ended', () => {
    if (!listen.playing || listen.usingSpeech || playingGen !== listen.gen) return;
    onSentenceEnd(listen.si);
  });

  /* MP3를 못 읽을 때만: 브라우저 무료 음성 합성(speechSynthesis) 폴백 */
  function speakFallback(si, fromMs, gen) {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      stopListen();
      setStatus(t('noAudio'));
      return;
    }
    const p = state.passage;
    if (!p || !p.se[si]) return;
    const s = p.se[si];
    const alive = () => listen.playing && listen.gen === gen && listen.si === si;
    let tokIdx = 0;
    for (let k = 0; k < s.tok.length; k++) if (fromMs >= s.tok[k][1] - 30) tokIdx = k;
    const toks = s.tok.slice(tokIdx);
    const text = toks.map((x) => x[0]).join(' ');
    const starts = [];
    let acc = 0;
    toks.forEach((tk) => { starts.push(acc); acc += tk[0].length + 1; });
    try { window.speechSynthesis.cancel(); } catch (e) { /* */ }
    const u = new SpeechSynthesisUtterance(text);
    u.lang = state.target === 'ko' ? 'ko-KR' : 'en-US';
    u.rate = state.rate;
    u.onboundary = (ev) => {
      if (!alive()) return;
      let k = 0;
      for (let i = 0; i < starts.length; i++) if (ev.charIndex >= starts[i] - 1) k = i;
      setActiveWord(si, tokIdx + k);
    };
    u.onend = () => { if (alive()) onSentenceEnd(si); };
    u.onerror = () => { if (alive()) stopListen(); };
    speakUtter = u;
    setActiveWord(si, tokIdx);
    listenLater(() => {
      if (!alive()) return;
      try { window.speechSynthesis.speak(u); } catch (e) { stopListen(); }
    }, 20);
  }

  btnPlay.addEventListener('click', () => {
    if (!state.passage) return;
    if (listen.playing) { stopListen(); return; }
    if (speak.active || speak.pending) stopSpeak();
    playSentence(0, 0);
  });

  // 문장·단어 클릭(이벤트 위임)
  passageEl.addEventListener('click', (e) => {
    const kw = e.target.closest('.kw');
    if (kw) {
      const g = Number(kw.getAttribute('data-g'));
      const f = state.flat[g];
      if (!f) return;
      playSentence(f.si, f.t);
      return;
    }
    const play = e.target.closest('.sent-play');
    const sent = e.target.closest('.sent');
    if (play || sent) {
      const si = Number((play || sent).getAttribute('data-si'));
      playSentence(si, 0);
    }
  });
  passageEl.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('kw')) {
      e.preventDefault();
      const g = Number(e.target.getAttribute('data-g'));
      const f = state.flat[g];
      if (f) playSentence(f.si, f.t);
    }
  });

  // 핵심 단어
  wordChips.addEventListener('click', (e) => {
    const b = e.target.closest('.word-chip');
    if (!b) return;
    const w = state.passage.wo[Number(b.getAttribute('data-wi'))];
    if (!w) return;
    if (listen.playing) stopListen();
    if (speak.active || speak.pending) stopSpeak();
    $$('.word-chip.playing', wordChips).forEach((x) => x.classList.remove('playing'));
    b.classList.add('playing');
    setTimeout(() => b.classList.remove('playing'), 1200);
    toast(t('toastWord', { w: w.w, m: w.m }));
    try { wordPlayer.pause(); } catch (e) { /* */ }
    loadAudio(wordPlayer, w.au, 1);
    try { const pr = wordPlayer.play(); if (pr && pr.catch) pr.catch(() => { /* 자동재생 차단 시 무시 */ }); } catch (e) { /* */ }
  });

  // 속도
  $$('.speed button').forEach((b) => {
    b.addEventListener('click', () => {
      state.rate = parseFloat(b.getAttribute('data-rate')) || 1;
      saveSettings();
      updateRateButtons();
      try { player.playbackRate = state.rate; player.defaultPlaybackRate = state.rate; } catch (e) { /* */ }
      toast('⏩ ' + state.rate + 'x');
    });
  });

  // 반복
  btnRepeat.addEventListener('click', () => {
    state.repeat = !state.repeat;
    updateRepeatBtn();
  });

  /* ═══════════════ 따라 말하기 (SpeechRecognition) — v1.1.4 iOS Safari 안정화 ═══════════════
     · 모든 콜백은 세대(gen)를 확인한다 → 지문 전환·재시작 뒤 늦게 도착한 예전 세션의 onresult/onerror/onend 는 무시.
     · iOS Safari 는 조용하면 no-speech 로 세션을 스스로 끝낸다 → 아직 소리가 없으면 조용히 1~2회 자동으로 다시 듣는다.
     · 그래도 안 되면 [🔁 다시 말하기] 버튼이 있는 친절 안내를 띄운다. */
  const speak = { active: false, pending: false, rec: null, final: '', interim: '', err: '', gen: 0, attempts: 0, stopRequested: false };
  let speakTimers = [];
  let lastSpeakEndAt = 0;
  const SRClass = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  /* v1.1.5 — 🎵 따라 말하기(마이크) 중에는 배경음악을 0% 로 완전히 끈다(에코·오인식 방지). 끝나면 엔진이 부드럽게 복귀 */
  const setBgmMic = (on) => { try { if (window.__bgm && window.__bgm.setMicActive) window.__bgm.setMicActive(!!on); } catch (e) { /* */ } };

  function speakLater(fn, ms) {
    const id = setTimeout(() => {
      const i = speakTimers.indexOf(id); if (i >= 0) speakTimers.splice(i, 1);
      fn();
    }, ms);
    speakTimers.push(id);
    return id;
  }
  function clearSpeakTimers() { speakTimers.forEach((t) => clearTimeout(t)); speakTimers = []; }

  function clearSpeakMarks() {
    $$('.kw.ok, .kw.bad', passageEl).forEach((el) => {
      el.classList.remove('ok'); el.classList.remove('bad'); el.removeAttribute('data-missed');
    });
  }
  function hideMicNotice() { micNotice.hidden = true; micNotice.innerHTML = ''; btnManual.classList.remove('hot'); }
  function showMicNotice(kind) {
    const showRetry = kind === 'micNoSpeech' || kind === 'micError';
    micNotice.innerHTML =
      '<div class="mic-row"><span class="mic-ico" aria-hidden="true">🎤</span><div class="mic-txt">' + esc(t(kind)) + '</div></div>' +
      (showRetry ? '<div class="mic-acts"><button type="button" id="micRetry" class="btn accent mic-retry">🔁 ' + esc(t('micRetryBtn')) + '</button></div>' : '');
    micNotice.hidden = false;
    btnManual.classList.add('hot');
    setStatus('');
    try { micNotice.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { /* */ }
  }
  micNotice.addEventListener('click', (e) => {
    if (!e.target.closest('#micRetry')) return;
    hideMicNotice();
    startSpeak();
  });
  function paintResults(res, final) {
    state.flat.forEach((f, g) => {
      if (!f.el) return;
      const ok = res.matched[g] >= 0.5;
      f.el.classList.toggle('ok', ok);
      f.el.classList.toggle('bad', !!final && !ok);
      if (final && !ok) f.el.setAttribute('data-missed', '1');
      else f.el.removeAttribute('data-missed');
    });
  }

  function abortRecognition(rec) {
    setBgmMic(false);
    if (!rec) return;
    try { rec.onresult = null; rec.onerror = null; rec.onend = null; } catch (e) { /* */ }
    try { rec.abort(); } catch (e) { try { rec.stop(); } catch (e2) { /* */ } }
  }

  function startSpeak() {
    if (!state.passage) return;
    if (speak.active || speak.pending) { stopSpeak({ user: true }); return; }
    stopListen();
    hideDoneCard();
    hideMicNotice();
    clearSpeakMarks();
    state.results = null;
    speak.final = ''; speak.interim = ''; speak.err = ''; speak.attempts = 0; speak.stopRequested = false;
    const SR = SRClass();
    if (!SR) { showMicNotice('micUnsupported'); return; }
    // 남아 있는 예전 인식이 있으면 완전히 끊고, iOS Safari 가 마이크를 놓을 시간(약 300ms)을 준다
    const old = speak.rec; speak.rec = null;
    abortRecognition(old);
    clearSpeakTimers();
    const gen = ++speak.gen;
    const wait = old ? 300 : Math.max(0, 300 - (Date.now() - lastSpeakEndAt));
    if (wait <= 0) { launchRecognition(gen); return; }   // 첫 시작은 손가락 제스처 안에서 바로 시작 (iOS 는 제스처 안 start() 를 선호)
    speak.pending = true;
    updateSpeakBtn();
    setStatus(t('micPreparing'), true);
    speakLater(() => { if (gen === speak.gen) launchRecognition(gen); }, wait);
  }

  function launchRecognition(gen) {
    if (gen !== speak.gen) return;
    const cur = () => gen === speak.gen;
    const SR = SRClass();
    if (!SR) { speak.pending = false; speak.active = false; updateSpeakBtn(); showMicNotice('micUnsupported'); return; }
    let rec;
    try { rec = new SR(); } catch (e) { speak.pending = false; speak.active = false; updateSpeakBtn(); showMicNotice('micUnsupported'); return; }
    rec.lang = state.target === 'ko' ? 'ko-KR' : 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    speak.rec = rec;

    rec.onresult = (ev) => {
      if (!cur()) return;
      let fin = '', int = '';
      try {
        for (let i = 0; i < ev.results.length; i++) {
          const r = ev.results[i];
          const txt = (r[0] && r[0].transcript) || '';
          if (r.isFinal) fin += (fin ? ' ' : '') + txt; else int += (int ? ' ' : '') + txt;
        }
      } catch (e) { return; }
      speak.final = fin.trim(); speak.interim = int.trim();
      const full = (speak.final + ' ' + speak.interim).trim();
      if (full) {
        speak.attempts = 0;                  // 소리가 들어오면 자동 재시도 횟수 초기화
        const res = computeResult(full);
        paintResults(res, false);
        setStatus('🗣️ ' + full, true);
      }
    };
    rec.onerror = (ev) => {
      if (!cur()) return;
      const err = (ev && ev.error) || 'error';
      speak.err = err;
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        lastSpeakEndAt = Date.now();
        speak.pending = false; speak.active = false; speak.rec = null;
        setBgmMic(false);
        updateSpeakBtn();
        showMicNotice('micDenied');
      }
    };
    rec.onend = () => {
      setBgmMic(false);
      if (!cur()) return;                    // 지문 전환·재시작으로 이미 버린 세션의 늦은 onend 는 무시
      lastSpeakEndAt = Date.now();
      const full = (speak.final + ' ' + speak.interim).trim();
      if (full) {
        speak.pending = false; speak.active = false; speak.rec = null;
        updateSpeakBtn();
        // 마지막 조각이 늦게 올 수도 있어 120ms 만 쉬었다가 채점
        speakLater(() => { if (cur()) finishSpeak(full); }, 120);
        return;
      }
      // 아직 아무 소리도 못 들었을 때: iOS 는 가만히 있으면 no-speech/aborted 로 세션을 끝낸다 → 조용히 다시 듣는다
      const soft = speak.err === 'no-speech' || speak.err === 'aborted' || speak.err === '';
      if (soft && !speak.stopRequested && speak.attempts < 2) {
        speak.attempts += 1;
        speak.rec = null;
        setStatus(t('micRestarting'), true);
        speakLater(() => { if (cur()) launchRecognition(gen); }, 320);
        return;
      }
      speak.pending = false; speak.active = false; speak.rec = null;
      updateSpeakBtn();
      if (speak.err === 'not-allowed' || speak.err === 'service-not-allowed') showMicNotice('micDenied');
      else if (speak.err === 'audio-capture' || speak.err === 'network' || speak.err === 'language-not-supported') showMicNotice('micError');
      else showMicNotice('micNoSpeech');
    };
    speak.pending = false;
    speak.active = true;
    updateSpeakBtn();
    setStatus(t('statusSpeak'), true);
    try {
      rec.start();
      if (cur()) setBgmMic(true);
    } catch (e) {
      setBgmMic(false);
      // iOS: 이전 세션이 아직 정리 중이면 여기서 throw → 잠깐 뒤 다시 시작
      if (cur() && speak.attempts < 2) {
        speak.attempts += 1;
        speak.rec = null;
        speakLater(() => { if (cur()) launchRecognition(gen); }, 350);
      } else if (cur()) {
        speak.pending = false; speak.active = false; speak.rec = null;
        updateSpeakBtn();
        showMicNotice('micError');
      }
    }
  }

  /** stopSpeak({user:true}) = [그만 듣기] → 지금까지 들은 소리로 채점 · stopSpeak() = 지문 전환 등 즉시 폐기 */
  function stopSpeak(opts) {
    const userStop = !!(opts && opts.user);
    const rec = speak.rec;
    if (userStop && rec && (speak.active || speak.pending)) {
      speak.stopRequested = true;
      speakLater(() => {                     // onend 가 끝내 안 오는 환경 대비(900ms)
        if (speak.rec !== rec) return;
        speak.gen += 1; clearSpeakTimers();
        speak.active = false; speak.pending = false; speak.rec = null;
        lastSpeakEndAt = Date.now();
        updateSpeakBtn();
        const full = (speak.final + ' ' + speak.interim).trim();
        if (full) finishSpeak(full); else showMicNotice('micNoSpeech');
      }, 900);
      try { rec.stop(); } catch (e) { try { rec.abort(); } catch (e2) { /* */ } }
      return;
    }
    // 즉시 완전 정리: 결과는 쓰지 않는다 (세대를 올리므로 늦게 오는 모든 콜백이 무시됨)
    speak.gen += 1;
    clearSpeakTimers();
    if (rec) abortRecognition(rec);
    setBgmMic(false);
    speak.rec = null;
    speak.active = false; speak.pending = false; speak.stopRequested = false;
    updateSpeakBtn();
    lastSpeakEndAt = Date.now();
  }

  function finishSpeak(transcript) {
    const res = computeResult(transcript);
    state.results = res;
    paintResults(res, true);
    const score = res.score;
    const stars = score >= 90 ? 3 : score >= 70 ? 2 : 1;
    speak.active = false; speak.pending = false; speak.rec = null;
    updateSpeakBtn();
    recordCompletion(stars, score);
    setStatus('');
    showDoneCard({ stars: stars, score: score, manual: false, res: res });
  }

  btnSpeak.addEventListener('click', startSpeak);

  /* ═══════════════ 완료 기록 · 완료 카드 ═══════════════ */
  function recordCompletion(stars, score) {
    const today = dayStr();
    if (stats.today !== today) { stats.today = today; stats.todaySentences = 0; }
    if (stats.lastDay !== today) {
      stats.streak = stats.lastDay === yesterdayStr() ? (stats.streak || 0) + 1 : 1;
      stats.lastDay = today;
    }
    if (stats.streak > (stats.bestStreak || 0)) stats.bestStreak = stats.streak;
    const n = state.passage.se.length;
    stats.todaySentences = (stats.todaySentences || 0) + n;
    stats.total = (stats.total || 0) + n;
    const key = state.target + ':' + state.passage.id;
    const prev = stats.completed[key];
    const prevStars = prev ? prev.stars || 0 : 0;
    const prevScore = prev && typeof prev.score === 'number' ? prev.score : null;
    const nextStars = Math.max(stars, prevStars);
    const deltaStars = Math.max(0, nextStars - prevStars);
    const isNew = !prev;
    const deltaXp = n * 2 + deltaStars * 5; // XP = 문장×2 + 새로 얻은 별×5
    stats.completed[key] = {
      stars: nextStars,
      score: score == null ? prevScore : Math.max(score, prevScore == null ? 0 : prevScore),
      day: today,
    };
    stats.stars = (stats.stars || 0) + deltaStars;
    stats.xp = (stats.xp || 0) + deltaXp;
    if (!stats.days || typeof stats.days !== 'object') stats.days = {};
    const row = stats.days[today] || (stats.days[today] = { sent: 0, pass: 0, stars: 0, xp: 0 });
    row.sent = (row.sent || 0) + n;
    if (isNew) row.pass = (row.pass || 0) + 1;
    row.stars = (row.stars || 0) + deltaStars;
    row.xp = (row.xp || 0) + deltaXp;
    // 일별 기록은 최근 90일만 보관
    const dayKeys = Object.keys(stats.days).sort();
    if (dayKeys.length > 90) dayKeys.slice(0, dayKeys.length - 90).forEach((k) => delete stats.days[k]);
    lsSet(LS.stats, stats);
    // 한 아이디 로그인 상태면 통합 보상·통합 이력으로 바로 합산
    if (CLOUD && CLOUD.getSession()) {
      scheduleCloudSync({
        id: 'readclick:' + key, site: 'readclick', game: 'reading',
        at: new Date().toISOString(), d: today, min: 2,
        score: score == null ? 80 : score, total: n, acc: score == null ? 80 : score,
      });
    }
  }

  function hideDoneCard() { doneCard.hidden = true; doneCard.innerHTML = ''; }
  function showDoneCard(opt) {
    const stars = opt.stars, score = opt.score, manual = !!opt.manual, res = opt.res;
    const title = stars >= 3 ? t('donePerfect') : stars >= 2 ? t('doneGreat') : t('doneRead');
    const total = allPassages().length;
    let missedHtml = '';
    if (res && res.missed && res.missed.length) {
      const chips = res.missed.map((g) => {
        const f = state.flat[g];
        return '<button type="button" class="missed-chip" data-g="' + g + '">🔊 ' + esc(f.text) + '</button>';
      }).join('');
      missedHtml = '<div class="missed"><h4>' + esc(t('missedTitle')) + '</h4><div class="missed-chips">' + chips + '</div></div>';
    }
    doneCard.innerHTML =
      '<div class="done-emoji">🎉</div>' +
      '<div class="done-stars" aria-label="' + stars + '/3">' + starsHtml(stars) + '</div>' +
      '<h3>' + esc(title) + '</h3>' +
      (score != null
        ? '<div class="score-ring" style="--p:' + score + '"><b>' + score + '%</b><small>' + esc(t('scoreLabel')) + '</small></div>' +
          '<div class="done-said">' + esc(t('saidLabel')) + ': “' + esc(res ? res.heard : '') + '”</div>'
        : '<div class="done-said">' + esc(t('doneManual')) + '</div>') +
      '<div class="done-stats">' +
        '<span>📅 ' + esc(t('todayN', { n: todayCount() })) + '</span>' +
        '<span>🔥 ' + esc(t('streakN', { d: curStreak() })) + '</span>' +
        '<span>✅ ' + esc(t('completedN', { d: doneCount(), t: total })) + '</span>' +
      '</div>' +
      missedHtml +
      '<div class="done-actions">' +
        (!manual ? '<button type="button" class="btn ghost big" data-act="retry">🔁 ' + esc(t('retry')) + '</button>' : '') +
        '<button type="button" class="btn primary big" data-act="next">' + esc(t('nextPassage')) + '</button>' +
        '<button type="button" class="btn ghost big" data-act="home">🏠 ' + esc(t('home')) + '</button>' +
      '</div>' +
      '<div class="done-more">' +
        '<button type="button" class="btn ghost big" data-act="share">📤 ' + esc(t('shareBtn')) + '</button>' +
        '<button type="button" class="btn ghost big" data-act="review">⭐ ' + esc(t('writeReview')) + '</button>' +
      '</div>' +
      '<div class="friend-links">' +
        '<div class="foot-title">' + esc(t('footTitle')) + '</div>' +
        '<div class="foot-links">' +
          '<a class="site-link mal" href="https://malmoonclick.com/" target="_blank" rel="noopener">🇰🇷 말문클릭</a>' +
          '<a class="site-link yg" href="https://younggo.kr/" target="_blank" rel="noopener">🇺🇸 영고</a>' +
          '<a class="site-link bl" href="https://battlelingo.com/" target="_blank" rel="noopener">⚔️ 배틀링고</a>' +
        '</div>' +
      '</div>';
    doneCard.hidden = false;
    setTimeout(() => { try { doneCard.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { /* */ } }, 60);
  }

  doneCard.addEventListener('click', (e) => {
    const chip = e.target.closest('.missed-chip');
    if (chip) {
      const g = Number(chip.getAttribute('data-g'));
      const f = state.flat[g];
      if (f) playSentence(f.si, f.t);
      return;
    }
    const act = e.target.closest('[data-act]');
    if (!act) return;
    const a = act.getAttribute('data-act');
    if (a === 'retry') { hideDoneCard(); clearSpeakMarks(); startSpeak(); }
    else if (a === 'next') nextPassage();
    else if (a === 'home') goHome();
    else if (a === 'share') doShare();
    else if (a === 'review') { goHome(); focusReviewForm(); }
  });

  function nextPassage() {
    const list = allPassages();
    const cur = state.passage;
    const i = list.findIndex((p) => p.id === cur.id);
    if (i >= 0 && i + 1 < list.length) {
      openPassage(list[i + 1]);
    } else {
      toast(t('allDone'));
      goHome();
    }
  }

  /* 직접 따라 읽었어요 → 다음 (마이크 미지원/거부 환경 폴백) */
  btnManual.addEventListener('click', () => {
    if (!state.passage) return;
    resetMediaSession();
    clearSpeakMarks();
    state.results = null;
    recordCompletion(2, null);
    showDoneCard({ stars: 2, score: null, manual: true, res: null });
  });

  /* ═══════════════ 상단 바 · 언어 · 가이드 · 설치 ═══════════════ */
  function refreshTargetButtons() {
    $('#tgKo').classList.toggle('on', state.target === 'ko');
    $('#tgEn').classList.toggle('on', state.target === 'en');
    $('#tgKo').setAttribute('aria-pressed', state.target === 'ko' ? 'true' : 'false');
    $('#tgEn').setAttribute('aria-pressed', state.target === 'en' ? 'true' : 'false');
  }
  $$('.target-switch button').forEach((b) => {
    b.addEventListener('click', () => {
      const tg = b.getAttribute('data-target');
      if (tg === state.target) return;
      state.target = tg;
      saveSettings();
      refreshTargetButtons();
      resetMediaSession();
      if (state.passage) goHome(); else renderHome();
    });
  });

  function applyStaticI18n() {
    document.documentElement.lang = state.ui;
    document.documentElement.dir = RTL_LANGS[state.ui] ? 'rtl' : 'ltr';
    document.title = t('docTitle');
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.getAttribute('data-i18n')); });
    $$('[data-i18n-placeholder]').forEach((el) => { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'))); });
    $('#btnGuide').setAttribute('aria-label', t('howTo'));
    $('#btnGuide').title = t('howTo');
    $('#btnInstall').title = t('install');
    $('#btnInstall').setAttribute('aria-label', t('install'));
    $('#btnShareTop').title = t('shareTitleBtn');
    $('#btnShareTop').setAttribute('aria-label', t('shareTitleBtn'));
    if (heroShareBtn) { heroShareBtn.title = t('shareHeroBtn'); heroShareBtn.setAttribute('aria-label', t('shareHeroBtn')); }
    $('#uiLang').value = state.ui;
    refreshTargetButtons();
    updatePlayBtn(); updateSpeakBtn(); updateMeaningBtn(); updateRateButtons(); updateRepeatBtn();
    if (state.guideOpen) renderGuide();
    refreshAuthUi();
    renderReviewStars();
    renderReviews();
    if (!historyModal.hidden && state.histData) renderHistory();
  }
  function applyI18n() {
    resetMediaSession();
    applyStaticI18n();
    if (state.passage && !viewRead.hidden) {
      // 지문 화면: 제목·버튼·단어칩은 다시 그림 (교정 표시 초기화)
      state.results = null; hideDoneCard(); hideMicNotice(); setStatus('');
      renderPassage();
    } else {
      renderHome();
    }
  }
  $('#uiLang').addEventListener('change', (e) => {
    const v = e.target.value;
    if (!I18N[v]) return;
    state.ui = v;
    saveSettings();
    applyI18n();
  });

  btnHome.addEventListener('click', () => { if (state.passage) goHome(); else window.scrollTo({ top: 0, behavior: 'smooth' }); });
  btnBack.addEventListener('click', goHome);

  /* 3단계 안내 카드 */
  const GUIDE = [
    { emoji: '🎧', t: 'g1t', d: 'g1d' },
    { emoji: '✨', t: 'g2t', d: 'g2d' },
    { emoji: '🎤', t: 'g3t', d: 'g3d' },
  ];
  function renderGuide() {
    const i = state.guideIdx;
    const step = GUIDE[i];
    $('#guideStep').textContent = t('guideStep', { n: i + 1 });
    $('#guideEmoji').textContent = step.emoji;
    $('#guideTitle').textContent = t(step.t);
    $('#guideDesc').textContent = t(step.d);
    $('#guideDots').innerHTML = GUIDE.map((_, k) => '<i class="' + (k === i ? 'on' : '') + '"></i>').join('');
    $('#guidePrev').hidden = i === 0;
    $('#guideNext').textContent = i === GUIDE.length - 1 ? t('start') : t('next');
  }
  function openGuide() {
    state.guideIdx = 0; state.guideOpen = true;
    renderGuide();
    guideModal.hidden = false;
  }
  function closeGuide() {
    state.guideOpen = false;
    guideModal.hidden = true;
    try { localStorage.setItem(LS.guide, '1'); } catch (e) { /* */ }
  }
  $('#guideNext').addEventListener('click', () => {
    if (state.guideIdx < GUIDE.length - 1) { state.guideIdx++; renderGuide(); }
    else closeGuide();
  });
  $('#guidePrev').addEventListener('click', () => {
    if (state.guideIdx > 0) { state.guideIdx--; renderGuide(); }
  });
  $('#guideSkip').addEventListener('click', closeGuide);
  $('#guideSkipText').addEventListener('click', closeGuide);
  $('#btnGuide').addEventListener('click', openGuide);
  guideModal.addEventListener('click', (e) => { if (e.target === guideModal) closeGuide(); });

  /* 설치(PWA) */
  let deferredPrompt = null;
  const standalone = () => (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  function syncInstallBtn() {
    const b = $('#btnInstall');
    if (standalone()) { b.hidden = true; return; }
    b.hidden = false;
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    syncInstallBtn();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    toast('✅ ' + t('install'));
  });
  function installInstructionsHtml() {
    const ua = navigator.userAgent || '';
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    if (isAndroid) return t('installBodyAndroid');
    if (isIOS) return t('installBodyIOS');
    const isPC = /Windows|Macintosh|Linux|CrOS/i.test(ua) && !/Mobile/i.test(ua);
    return isPC ? t('installBodyPC') : t('installBodyOther');
  }
  $('#btnInstall').addEventListener('click', async () => {
    cloudTrack('install_click');
    if (deferredPrompt && deferredPrompt.prompt) {
      try { deferredPrompt.prompt(); const c = await deferredPrompt.userChoice; if (c && c.outcome === 'accepted') toast('✅ ' + t('install')); } catch (e) { /* */ }
      deferredPrompt = null;
      return;
    }
    $('#installBody').innerHTML = installInstructionsHtml();
    $('#installClose').setAttribute('aria-label', t('ok'));
    $('#installOk').textContent = t('ok');
    $('#installTitle').textContent = t('installTitle');
    installModal.hidden = false;
  });
  $('#installClose').addEventListener('click', () => { installModal.hidden = true; });
  $('#installOk').addEventListener('click', () => { installModal.hidden = true; });
  installModal.addEventListener('click', (e) => { if (e.target === installModal) installModal.hidden = true; });

  /* ══════════════════════════════════════════════════════════════════════
     v1.1.0 신규 — 📤 공유 · ⭐ 후기 · 👤 한 아이디 로그인 · 📊 통합 이력
     ══════════════════════════════════════════════════════════════════════ */
  const APP_URL = 'https://henry88587113-tech.github.io/read-click/';
  let cloudSyncTimer = 0;
  let cloudPendingSess = null;

  function cloudTrack(event) { try { if (CLOUD && CLOUD.track) CLOUD.track(event).catch(() => {}); } catch (e) { /* */ } }

  function findPassage(tg, pid) {
    const d = DATA[tg]; if (!d) return null;
    for (let i = 0; i < d.levels.length; i += 1) {
      const ps = d.levels[i].ps || [];
      for (let j = 0; j < ps.length; j += 1) if (ps[j].id === pid) return ps[j];
    }
    return null;
  }

  /** 통합 보상 · 통합 이력에 올릴 이 기기의 읽기클릭 요약 */
  function summaryFromStats() {
    const days = {};
    const src = stats.days || {};
    Object.keys(src).sort().slice(-90).forEach((d) => {
      const r = src[d] || {};
      days[d] = { sent: Number(r.sent) || 0, pass: Number(r.pass) || 0, stars: Number(r.stars) || 0, xp: Number(r.xp) || 0 };
    });
    return {
      sentences: stats.total || 0,
      passages: Object.keys(stats.completed || {}).length,
      stars: stats.stars || 0,
      xp: stats.xp || 0,
      streak: curStreak(),
      bestStreak: stats.bestStreak || stats.streak || 0,
      lastDay: stats.lastDay || '',
      days,
    };
  }

  /** 완료 직후 통합 보상·통합 이력에 반영 (약간 묶어서 보냄 · 실패해도 앱 흐름은 그대로) */
  function scheduleCloudSync(sess) {
    if (!CLOUD || !CLOUD.getSession()) return;
    if (sess) cloudPendingSess = sess;
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(async () => {
      const s = cloudPendingSess; cloudPendingSess = null;
      try {
        if (s) await CLOUD.pushSession(s);
        await CLOUD.syncReadclick(summaryFromStats());
        if (!historyModal.hidden && !state.histBusy) loadHistory(); else state.histDirty = true;
      } catch (e) { /* 무시 */ }
    }, 450);
  }

  /** 로그인 직후 — 이 기기(localStorage)의 읽기클릭 기록을 계정으로 합치기(같은 id 는 한 번만 = 중복 합산 0) */
  async function seedLocalToCloud() {
    if (!CLOUD || !CLOUD.getSession()) return { ok: false };
    let added = 0;
    try {
      const keys = Object.keys(stats.completed || {});
      for (let i = 0; i < keys.length; i += 1) {
        const key = keys[i];
        const rec = stats.completed[key] || {};
        const cut = key.indexOf(':');
        const tg = cut > 0 ? key.slice(0, cut) : '';
        const pid = cut > 0 ? key.slice(cut + 1) : key;
        const p = findPassage(tg, pid);
        const n = p && p.se ? p.se.length : 1;
        const score = typeof rec.score === 'number' ? rec.score : 80;
        const d = rec.day || dayStr();
        const r = await CLOUD.pushSession({ id: 'readclick:' + key, site: 'readclick', game: 'reading', at: d + 'T12:00:00+09:00', d: d, min: 2, score: score, total: n, acc: score });
        if (r && r.added) added += 1;
      }
      await CLOUD.syncReadclick(summaryFromStats());
      return { ok: true, added };
    } catch (e) { return { ok: false }; }
  }

  /* ─────────── 📤 앱 공유하기 (네이티브 공유 우선 → 링크 복사 + 토스트 + 공유 카드) ─────────── */
  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* 권한 거부 → 폴백 */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return !!ok;
    } catch (e) { return false; }
  }
  function openShareCard(url) {
    const u = url || APP_URL;
    const text = t('shareText');
    const title = t('shareAppTitle');
    $('#shareLink').value = u;
    $('#shareWa').href = 'https://wa.me/?text=' + encodeURIComponent(text + ' ' + u);
    $('#shareTg').href = 'https://t.me/share/url?url=' + encodeURIComponent(u) + '&text=' + encodeURIComponent(text);
    $('#shareX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(u);
    $('#shareMail').href = 'mailto:?subject=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(text + '\n' + u);
    shareModal.hidden = false;
  }
  function closeShareCard() { shareModal.hidden = true; }
  async function doShare() {
    cloudTrack('share_click');
    const url = APP_URL;
    const data = { title: t('shareAppTitle'), text: t('shareText'), url: url };
    if (typeof navigator.share === 'function') {
      try { await navigator.share(data); return; }
      catch (e) { if (e && e.name === 'AbortError') return; /* 사용자가 취소 */ }
    }
    const ok = await copyText(url);
    toast(ok ? t('shareCopied') : t('shareFail'));
    openShareCard(url);
  }
  btnShareTop.addEventListener('click', doShare);
  if (heroShareBtn) heroShareBtn.addEventListener('click', doShare);
  $('#shareClose').addEventListener('click', closeShareCard);
  $('#shareOk').addEventListener('click', closeShareCard);
  shareModal.addEventListener('click', (e) => { if (e.target === shareModal) closeShareCard(); });
  $('#shareCopyBtn').addEventListener('click', async () => {
    const ok = await copyText($('#shareLink').value || APP_URL);
    toast(ok ? t('shareCopied') : t('shareFail'));
  });

  /* ─────────── ⭐ 별점 · 한 줄 후기 (playon-academy readclick_reviews) ─────────── */
  function renderReviewStars() {
    $$('.rev-star', reviewStarsEl).forEach((b) => {
      const n = Number(b.getAttribute('data-star'));
      const on = n <= state.reviewStars;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', n === state.reviewStars ? 'true' : 'false');
      b.setAttribute('aria-label', t('reviewStarsAria', { n: n }));
    });
  }
  function setReviewMsg(text, kind) {
    revMsg.textContent = text || '';
    revMsg.className = 'rev-msg' + (kind ? ' ' + kind : '');
  }
  function renderReviews() {
    const list = state.reviews || [];
    const myIds = lsGet(LS.myRev, []);
    if (!list.length) {
      reviewSummary.innerHTML = '';
      reviewList.innerHTML = '<div class="review-empty">' + esc(t('reviewEmpty')) + '</div>';
      return;
    }
    const sum = list.reduce((a, r) => a + (Number(r.rating) || 0), 0);
    const avg = (Math.round((sum / list.length) * 10) / 10).toFixed(1);
    reviewSummary.innerHTML =
      '<span class="rev-list-title">' + esc(t('reviewListTitle')) + '</span>' +
      '<span class="rev-avg">' + esc(t('reviewAvg', { avg: avg, n: list.length })) + '</span>';
    reviewList.innerHTML = list.slice(0, 30).map((r) => {
      const mine = myIds.indexOf(r.id) >= 0;
      const date = String(r.created_at || r.day || '').slice(0, 10).replace(/-/g, '.');
      const stars = Math.max(1, Math.min(5, Number(r.rating) || 5));
      return '<div class="review-item' + (mine ? ' mine' : '') + '" data-rev-id="' + esc(r.id) + '">' +
        '<div class="review-item-top">' +
          '<span class="review-item-stars" aria-label="' + stars + '/5">' + '★'.repeat(stars) + '<span class="empty">' + '★'.repeat(5 - stars) + '</span></span>' +
          '<b class="review-nick">' + esc(r.nick || '익명') + '</b>' +
          (mine ? '<span class="review-mine">' + esc(t('reviewMine')) + '</span>' : '') +
          '<span class="review-date">' + esc(date) + '</span>' +
          (mine ? '<button type="button" class="review-del" data-del="' + esc(r.id) + '">' + esc(t('reviewDelete')) + '</button>' : '') +
        '</div>' +
        '<p class="review-text">' + esc(r.text) + '</p>' +
      '</div>';
    }).join('');
  }
  async function loadReviews() {
    if (!CLOUD || !CLOUD.fetchReviews) return;
    const res = await CLOUD.fetchReviews(60);
    if (res && res.ok) { state.reviews = res.reviews || []; renderReviews(); }
  }
  reviewStarsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.rev-star'); if (!b) return;
    state.reviewStars = Number(b.getAttribute('data-star')) || 0;
    renderReviewStars();
    setReviewMsg('', '');
  });
  revText.addEventListener('input', () => { revCount.textContent = revText.value.length + ' / 200'; });
  revSubmit.addEventListener('click', async () => {
    if (!CLOUD) return;
    const payload = { rating: state.reviewStars, nick: revNick.value, text: revText.value, lang: state.ui };
    const v = CLOUD.validateReview(payload);
    if (!v.ok) {
      const map = { NEED_RATING: 'reviewNeedStar', TOO_SHORT: 'reviewTooShort', TOO_LONG: 'reviewTooLong', NO_URL: 'reviewNoUrl' };
      setReviewMsg(t(map[v.code] || 'reviewFail'), 'err');
      return;
    }
    revSubmit.disabled = true;
    const oldLabel = revSubmit.innerHTML;
    revSubmit.textContent = t('reviewSending');
    setReviewMsg('', '');
    const res = await CLOUD.submitReview(payload);
    revSubmit.disabled = false;
    revSubmit.innerHTML = oldLabel;
    if (!res.ok) { setReviewMsg(t('reviewFail'), 'err'); return; }
    try {
      const my = lsGet(LS.myRev, []);
      if (Array.isArray(my)) { my.push(res.id); lsSet(LS.myRev, my.slice(-50)); }
    } catch (e) { /* */ }
    if (revNick.value.trim()) lsSet(LS.nick, revNick.value.trim().slice(0, 20));
    state.reviews = [res.review].concat((state.reviews || []).filter((r) => r.id !== res.id));
    state.reviewStars = 0;
    renderReviewStars();
    revText.value = '';
    revCount.textContent = '0 / 200';
    setReviewMsg(t('reviewThanks'), 'ok');
    toast(t('reviewThanks'));
    renderReviews();
    cloudTrack('review_submit');
  });
  reviewList.addEventListener('click', async (e) => {
    const del = e.target.closest('[data-del]');
    if (!del || !CLOUD) return;
    const id = del.getAttribute('data-del');
    del.disabled = true;
    const res = await CLOUD.deleteReview(id);
    if (!res.ok) { del.disabled = false; return; }
    state.reviews = (state.reviews || []).filter((r) => r.id !== id);
    const my = lsGet(LS.myRev, []);
    if (Array.isArray(my)) lsSet(LS.myRev, my.filter((x) => x !== id));
    renderReviews();
    toast(t('reviewDeleted'));
  });
  function focusReviewForm() {
    try {
      reviewSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      reviewSection.classList.add('flash');
      setTimeout(() => reviewSection.classList.remove('flash'), 1600);
      setTimeout(() => { try { revText.focus({ preventScroll: true }); } catch (e) { /* */ } }, 420);
    } catch (e) { /* */ }
  }

  /* ─────────── 👤 로그인 / 회원가입 (말문클릭·영고와 같은 한 아이디) ─────────── */
  function setAuthMode(mode) {
    state.authMode = mode === 'signup' ? 'signup' : 'login';
    const login = state.authMode === 'login';
    authTabLogin.classList.toggle('on', login);
    authTabSignup.classList.toggle('on', !login);
    authTabLogin.setAttribute('aria-selected', login ? 'true' : 'false');
    authTabSignup.setAttribute('aria-selected', !login ? 'true' : 'false');
    const titleEl = $('#authTitle');
    if (titleEl) titleEl.textContent = t(login ? 'authTitleLogin' : 'authTitleSignup');
    authNameField.hidden = login;
    if (authForgot) authForgot.hidden = !login;   // 비밀번호 재설정은 로그인 모드에서만
    authSubmitText.textContent = t(login ? 'authLoginSubmit' : 'authSignupSubmit');
    authPassword.setAttribute('autocomplete', login ? 'current-password' : 'new-password');
    authMsg.textContent = '';
    authMsg.className = 'auth-msg';
  }
  function openAuthModal(mode) {
    setAuthMode(mode || 'login');
    authModal.hidden = false;
    setTimeout(() => { try { authEmail.focus(); } catch (e) { /* */ } }, 80);
  }
  function closeAuthModal() { authModal.hidden = true; }
  function authErrText(code) {
    if (code === 'INVALID_EMAIL') return t('authErrInvalidEmail');
    if (code === 'WEAK_PASSWORD') return t('authErrWeak');
    if (code === 'EMAIL_EXISTS') return t('authErrExists');
    if (code === 'USE_GOOGLE') return t('authErrUseGoogle');
    if (code === 'CHECK_CREDENTIALS') return t('authErrCheck');
    if (code === 'INVALID_LOGIN_CREDENTIALS' || code === 'EMAIL_NOT_FOUND' || code === 'USER_DISABLED') return t('authErrWrong');
    if (code === 'NETWORK' || code === 'TIMEOUT') return t('authErrNetwork');
    if (code === 'TOO_MANY_ATTEMPTS_TRY_LATER') return t('authErrGeneral');
    return t('authErrGeneral');
  }
  function showAuthMsg(text, ok) {
    authMsg.textContent = text || '';
    authMsg.className = 'auth-msg' + (text ? (ok ? ' ok' : ' err') : '');
  }
  /** ① 비밀번호 / ② 회원가입 / ③ Google 로그인 — 성공 뒤 공통 처리 */
  async function afterAuthSuccess(res) {
    closeAuthModal();
    authPassword.value = '';
    refreshAuthUi();
    const s = res.session || {};
    toast(t('authWelcome', { name: s.name || String(s.email || '').split('@')[0] }));
    await seedLocalToCloud();
    state.histDirty = true;
    if (!historyModal.hidden) loadHistory();
  }
  authTabLogin.addEventListener('click', () => setAuthMode('login'));
  authTabSignup.addEventListener('click', () => setAuthMode('signup'));
  $('#authClose').addEventListener('click', closeAuthModal);
  authGuest.addEventListener('click', closeAuthModal);
  authModal.addEventListener('click', (e) => { if (e.target === authModal) closeAuthModal(); });
  authForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!CLOUD) return;
    const email = authEmail.value.trim();
    const pw = authPassword.value;
    const name = authName.value.trim();
    authSubmit.disabled = true;
    authSubmitText.textContent = t('authBusy');
    showAuthMsg('');
    const res = state.authMode === 'signup' ? await CLOUD.signUpEmail(email, pw, name) : await CLOUD.signInEmail(email, pw);
    authSubmit.disabled = false;
    setAuthMode(state.authMode);
    if (!res.ok) {
      showAuthMsg(authErrText(res.code), false);
      if (res.code === 'USE_GOOGLE' && authGoogle) authGoogle.classList.add('pulse');
      return;
    }
    await afterAuthSuccess(res);
  });

  /* 🔑 비밀번호 재설정 메일 — 말문클릭 Firebase Auth 계정용. 영고 Google 가입 계정은 [Google로 로그인] 으로 안내 */
  if (authForgot) {
    authForgot.addEventListener('click', async () => {
      if (!CLOUD || !CLOUD.sendPasswordReset) return;
      const email = authEmail.value.trim();
      if (!email) { showAuthMsg(t('authForgotNeedEmail'), false); try { authEmail.focus(); } catch (e) { /* */ } return; }
      if (CLOUD.validEmail && !CLOUD.validEmail(email)) { showAuthMsg(t('authErrInvalidEmail'), false); return; }
      authForgot.disabled = true;
      showAuthMsg(t('authBusy'), true);
      const res = await CLOUD.sendPasswordReset(email);
      authForgot.disabled = false;
      const hint = res && res.hint;
      if (hint === 'sent') showAuthMsg(t('authForgotSent'), true);
      else if (hint === 'google') { showAuthMsg(t('authForgotGoogle'), false); if (authGoogle) authGoogle.classList.add('pulse'); }
      else if (hint === 'younggo-pw') showAuthMsg(t('authForgotYounggoPw'), false);
      else if (hint === 'no-account') showAuthMsg(t('authForgotNoAccount'), false);
      else if (hint === 'invalid') showAuthMsg(t('authErrInvalidEmail'), false);
      else showAuthMsg(t('authForgotFail'), false);
    });
  }

  /* Google 로그인 — 영고와 같은 speak-young-go-live Google 계정 (팝업 → 막히면 리디렉트) */
  if (authGoogle) {
    authGoogle.addEventListener('click', async () => {
      if (!CLOUD || !CLOUD.signInWithGoogle) return;
      authGoogle.disabled = true;
      showAuthMsg('');
      let settled = false;
      const pending = CLOUD.signInWithGoogle().then((r) => { settled = true; return r; });
      // 팝업을 닫고 돌아오면 창이 focus 된다 — SDK 가 닫힘을 늦게(또는 못) 감지해도 버튼이 잠긴 채 남지 않게
      const onFocus = () => {
        setTimeout(() => { if (!settled && authGoogle.disabled) authGoogle.disabled = false; }, 700);
      };
      window.addEventListener('focus', onFocus);
      const res = await pending;
      window.removeEventListener('focus', onFocus);
      authGoogle.disabled = false;
      if (!res.ok) {
        if (res.code === 'GOOGLE_CANCELLED' || res.code === 'GOOGLE_REDIRECT') return;
        if (res.code === 'GOOGLE_UNAVAILABLE') showAuthMsg(t('authGoogleUnavailable'), false);
        else showAuthMsg(t('authGoogleFailed'), false);
        return;
      }
      await afterAuthSuccess(res);
    });
  }

  function refreshAuthUi() {
    const s = CLOUD && CLOUD.getSession ? CLOUD.getSession() : null;
    const logged = !!(s && s.email);
    btnAuth.classList.toggle('on', logged);
    btnAuth.innerHTML = (logged ? '📊' : '👤') + ' <span class="auth-label">' + esc(logged ? t('myHistoryBtn') : t('loginBtn')) + '</span>';
    btnAuth.setAttribute('aria-label', logged ? t('myHistoryBtn') : t('loginBtn'));
    btnAuth.title = logged ? t('myHistoryBtn') : t('loginBtn');
    heroAuthText.textContent = logged ? t('heroAccountUser', { name: s.name || String(s.email || '').split('@')[0] }) : t('heroAccountGuest');
    if (logged && !revNick.value) {
      const nick = s.name || String(s.email || '').split('@')[0];
      revNick.value = String(nick).slice(0, 20);
    }
  }
  btnAuth.addEventListener('click', () => {
    const s = CLOUD && CLOUD.getSession ? CLOUD.getSession() : null;
    if (s && s.email) openHistoryModal(); else openAuthModal('login');
  });
  heroAuth.addEventListener('click', () => {
    const s = CLOUD && CLOUD.getSession ? CLOUD.getSession() : null;
    if (s && s.email) openHistoryModal(); else openAuthModal('login');
  });

  /* ─────────── 📊 내 통합 학습 이력 (말문클릭 · 영고 · 읽기클릭 · 배틀링고 합계) ─────────── */
  function closeHistoryModal() { historyModal.hidden = true; }
  function siteLabel(site) {
    if (site === 'readclick') return t('histReadclick');
    if (site === 'malmun') return t('histMalmun');
    if (site === 'younggo') return t('histYounggo');
    if (site === 'battlelingo') return '⚔️ BattleLingo';
    if (site === 'playon3d') return '🎮 PLAY ON 3D';
    if (site === 'animalhunter') return '🐾 Animal Hunter';
    return site;
  }
  function dayKeysOf(site) { return site && site.days && typeof site.days === 'object' ? Object.keys(site.days) : []; }
  function dateKeyToUtc(key) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || '')); return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN; }
  function kstDayShift(key, n) {
    const ms = dateKeyToUtc(key); if (!isFinite(ms)) return '';
    const d = new Date(ms + n * 86400000);
    const p = (x) => (x < 10 ? '0' : '') + x;
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }
  function unionStreak(daySet) {
    const today = CLOUD ? CLOUD.kstDay() : dayStr();
    const yest = kstDayShift(today, -1);
    let cur = daySet.has(today) ? today : (daySet.has(yest) ? yest : '');
    if (!cur) return 0;
    let n = 0;
    while (cur && daySet.has(cur)) { n += 1; cur = kstDayShift(cur, -1); }
    return n;
  }
  async function openHistoryModal() {
    const s = CLOUD && CLOUD.getSession ? CLOUD.getSession() : null;
    if (!s || !s.email) { openAuthModal('login'); return; }
    state.histDirty = false;
    state.histData = null;
    historyModal.hidden = false;
    await loadHistory();
  }
  async function loadHistory() {
    const s = CLOUD && CLOUD.getSession ? CLOUD.getSession() : null;
    if (!s || !s.email) return;
    const prov = s.via === 'google' ? t('histProviderGoogle') : (s.provider === 'younggo' ? t('histProviderYounggo') : t('histProviderMalmun'));
    histAccount.innerHTML = '<b>' + esc(s.name || String(s.email).split('@')[0]) + '</b> <span>' + esc(s.email) + '</span> <em>' + esc(prov) + '</em>';
    state.histBusy = true;
    histBody.innerHTML = '<div class="hist-loading">' + esc(t('histLoading')) + '</div>';
    let res = null;
    try {
      await CLOUD.syncReadclick(summaryFromStats()); // 이 기기 기록을 먼저 합쳐 두고
      res = await CLOUD.readUnified();
    } catch (e) { res = { ok: false }; }
    state.histBusy = false;
    if (!res || !res.ok) {
      histBody.innerHTML = '<div class="hist-error">' + esc(t('histError')) + '</div>';
      return;
    }
    state.histData = res;
    state.histDirty = false;
    renderHistory();
  }
  function renderHistory() {
    const res = state.histData;
    if (!res) return;
    const sites = (res.rewards && res.rewards.sites) || {};
    const localS = summaryFromStats();
    const cloudRc = sites.readclick || {};
    const rc = {
      sentences: Math.max(Number(cloudRc.sentences) || 0, localS.sentences || 0),
      passages: Math.max(Number(cloudRc.passages) || 0, localS.passages || 0),
      stars: Math.max(Number(cloudRc.stars) || 0, localS.stars || 0),
      xp: Math.max(Number(cloudRc.xp) || 0, localS.xp || 0),
      streak: Math.max(Number(cloudRc.streak) || 0, localS.streak || 0),
      lastDay: '',
      days: Object.assign({}, localS.days || {}, cloudRc.days || {}),
    };
    const otherKeys = Object.keys(sites).filter((k) => k !== 'readclick' && sites[k] && typeof sites[k] === 'object');
    const sessions = (res.history && Array.isArray(res.history.sessions)) ? res.history.sessions : [];
    const sessBySite = {};
    sessions.forEach((x) => { if (!x || !x.site) return; sessBySite[x.site] = (sessBySite[x.site] || 0) + 1; });

    // 모든 앱 연속 학습(일별 기록 합집합) + 별·XP 합계
    const daySet = new Set();
    Object.keys(rc.days || {}).forEach((d) => daySet.add(d));
    let starsTotal = rc.stars || 0;
    let xpTotal = rc.xp || 0;
    otherKeys.forEach((k) => {
      const s = sites[k];
      dayKeysOf(s).forEach((d) => daySet.add(d));
      starsTotal += Number(s.stars) || 0;
      xpTotal += Number(s.xp) || 0;
    });
    const streakAll = unionStreak(daySet) || rc.streak || 0;
    const hasAny = (rc.sentences > 0) || otherKeys.length > 0 || sessions.length > 0;

    if (!hasAny) {
      histBody.innerHTML = '<div class="hist-empty">' + esc(t('histNoData')) + '</div>';
      return;
    }

    const tile = (label, value) => '<div class="hist-tile"><small>' + esc(label) + '</small><b>' + esc(value) + '</b></div>';
    let html = '<div class="hist-tiles">' +
      tile(t('histSentences'), String(rc.sentences || 0)) +
      tile(t('histStars'), '★ ' + (starsTotal || 0)) +
      tile(t('histXp'), '⚡ ' + (xpTotal || 0)) +
      tile(t('histStreak'), '🔥 ' + t('histDayUnit', { n: streakAll || 0 })) +
      '</div>';

    // 앱별 합계
    let apps = '<div class="hist-apps">';
    apps += '<div class="hist-app"><span class="hist-app-name">' + esc(t('histReadclick')) + '</span><span class="hist-app-val">' +
      esc(t('histSiteRead', { s: rc.sentences || 0, p: rc.passages || 0, st: rc.stars || 0, xp: rc.xp || 0 })) + '</span></div>';
    otherKeys.forEach((k) => {
      const s = sites[k];
      const pl = (sessBySite[k] || 0) > 0 ? ' · ' + esc(t('histSessionsTotal', { n: sessBySite[k] })) : '';
      const detail = (k === 'malmun' || k === 'younggo')
        ? t('histSiteReward', { st: Number(s.stars) || 0, xp: Number(s.xp) || 0, stk: Number(s.streak) || 0 })
        : t('histSiteReward', { st: Number(s.stars) || 0, xp: Number(s.xp) || 0, stk: Number(s.streak) || 0 });
      apps += '<div class="hist-app"><span class="hist-app-name">' + esc(siteLabel(k)) + '</span><span class="hist-app-val">' + esc(detail) + pl + '</span></div>';
    });
    apps += '</div>';
    html += apps;

    // 통합 이력(판 수) — student_history
    if (sessions.length) {
      const parts = Object.keys(sessBySite).sort((a, b) => sessBySite[b] - sessBySite[a]).map((k) => siteLabel(k) + ' ' + sessBySite[k]);
      html += '<div class="hist-sessions"><b>🗂️ ' + esc(t('histSessionsTotal', { n: sessions.length })) + '</b><span>' + parts.map(esc).join(' · ') + '</span></div>';
    }
    if (otherKeys.indexOf('malmun') < 0 || otherKeys.indexOf('younggo') < 0) {
      html += '<p class="hist-hint">💡 ' + esc(t('histNoOther')) + '</p>';
    }
    histBody.innerHTML = html;
  }
  $('#histClose').addEventListener('click', closeHistoryModal);
  historyModal.addEventListener('click', (e) => { if (e.target === historyModal) closeHistoryModal(); });
  histRefresh.addEventListener('click', () => { loadHistory(); });
  histLogout.addEventListener('click', () => {
    if (CLOUD) CLOUD.signOut();
    state.histData = null;
    closeHistoryModal();
    refreshAuthUi();
    toast(t('authLoggedOut'));
  });

  /* ══════════════════════════════════════════════════════════════════════
     v1.1.7 신규 — 🎤 15초 듀엣 챌린지 (#/duet) · 외국인도 1탭 [▶ Try in 15 Seconds]
     · 10개 챌린지(한국어 문장 + 로마자 강세 힌트 + 영어 뜻 + 발음 팁)
     · ① 들어보기(무료 브라우저 TTS ko-KR · 0.8x) → ② 내 차례(3·2·1 카운트다운 +
       선택형 Web Speech API 따라 말하기, 미지원/거부도 "말해 봤어요! 👍")
       → ③ 완료(축하 이펙트 + 10개 챌린지 도장) + + 친구에게 도전장 보내기
     · 카메라 없음 · 녹음 파일 서버 업로드 0% · ₩0 · 로그인 없음
     ══════════════════════════════════════════════════════════════════════ */
  const DUET_CHALLENGES = [
    { c: 1, ko: '오랜만이에요!', say: '오랜만이에요', rom: 'o-RAEN-man-i-e-yo', en: 'Long time no see!', tip: 'Stress RAEN in the middle. Say the last “-yo” softly.', emoji: '👋' },
    { c: 2, ko: '안녕하세요', say: '안녕하세요', rom: 'an-nyeong-ha-SE-yo', en: 'Hello', tip: 'Say it in one smooth breath: an-nyeong-ha-SE-yo. Stress SE.', emoji: '🙇' },
    { c: 3, ko: '감사합니다', say: '감사합니다', rom: 'gam-SA-ham-ni-da', en: 'Thank you', tip: 'Stress SA. The “m” before “n” is light and quick.', emoji: '🙏' },
    { c: 4, ko: '잘 먹겠습니다', say: '잘 먹겠습니다', rom: 'jal meok-GET-seum-ni-da', en: 'I will eat well! (said before eating)', tip: 'Stress GET. Say it to the cook before you eat.', emoji: '🍚' },
    { c: 5, ko: '괜찮아요', say: '괜찮아요', rom: 'gwaen-CHA-na-yo', en: "It's okay / I'm fine", tip: 'Stress CHA. “gwaen” rhymes with “when”.', emoji: '👌' },
    { c: 6, ko: '진짜요?', say: '진짜요', rom: 'JIN-jja-yo?', en: 'Really?', tip: 'Stress JIN. Double “jj”: press your tongue and pop it.', emoji: '😲' },
    { c: 7, ko: '잠시만요', say: '잠시만요', rom: 'JAM-si-man-yo', en: 'Just a moment, please', tip: 'Stress JAM. Super useful at shops and cafés.', emoji: '✋' },
    { c: 8, ko: '얼마예요?', say: '얼마예요', rom: 'EOL-ma-ye-yo?', en: 'How much is it?', tip: 'Stress EOL. Say the last “ye-yo” softly.', emoji: '💰' },
    { c: 9, ko: '화장실 어디예요?', say: '화장실 어디예요', rom: 'hwa-jang-sil EO-di-ye-yo?', en: 'Where is the restroom?', tip: 'Stress EO. Pause a little between “hwa-jang-sil” and “EO-di-ye-yo”.', emoji: '🚻' },
    { c: 10, ko: '다음에 또 봐요', say: '다음에 또 봐요', rom: 'DA-eu-me tto BWA-yo', en: 'See you again next time', tip: 'Stress DA and BWA. “tto” means “once again”.', emoji: '🤗' },
  ];
  const DUET_LS = 'readclick_duet_v1';
  const duetEl = {
    view: viewDuet, card: $('#duetCard'), steps: $('#duetSteps'),
    sentence: $('#duetSentence'), rom: $('#duetRom'), en: $('#duetEn'), emoji: $('#duetEmoji'), tip: $('#duetTip'),
    no: $('#duetChallengeNo'), progressTop: $('#duetProgressTop'),
    ready: $('#duetReady'), listen: $('#duetListen'), turn: $('#duetTurn'), done: $('#duetDone'),
    startBtn: $('#duetStartBtn'), replay: $('#duetReplay'), listenText: $('#duetListenText'),
    countdown: $('#duetCountdown'), cheer: $('#duetCheer'), turnSub: $('#duetTurnSub'),
    doneEmoji: $('#duetDoneEmoji'), doneTitle: $('#duetDoneTitle'), doneSub: $('#duetDoneSub'),
    stamps: $('#duetStamps'), stampCount: $('#duetStampCount'),
    shareBtn: $('#duetShareBtn'), shareLinkRow: $('#duetShareLinkRow'), shareLink: $('#duetShareLink'),
    copyBtn: $('#duetCopyBtn'), shareMsg: $('#duetShareMsg'),
    nextBtn: $('#duetNextBtn'), chips: $('#duetChips'), confetti: $('#duetConfetti'),
    more: $('#duetMore'), brand: $('#duetBrand'), exit: $('#duetExit'), homeBtn: $('#btnDuetHome'),
  };

  function duetLoad() {
    const raw = lsGet(DUET_LS, {});
    const d = (raw && typeof raw === 'object') ? raw : {};
    if (!d.stamps || typeof d.stamps !== 'object') d.stamps = {};
    return d;
  }
  function duetStamps() { return duetLoad().stamps; }
  function duetStampCount() { const s = duetStamps(); return DUET_CHALLENGES.filter((x) => !!s[x.c]).length; }
  function duetSaveStamp(c, score) {
    const d = duetLoad();
    const prev = d.stamps[c] || {};
    d.stamps[c] = { day: dayStr(), score: Math.max(Number(prev.score) || 0, Number(score) || 0) };
    d.last = c;
    lsSet(DUET_LS, d);
  }
  function duetChallenge(c) { return DUET_CHALLENGES.find((x) => x.c === c) || DUET_CHALLENGES[0]; }
  function duetLink(c) { return APP_URL + '?from=duet&c=' + c + '#/duet'; }
  function duetShareLead(ch) { return "I just tried the 15s Korean Duet Challenge! Can you say '" + ch.say + "'? Try FREE 👉"; }
  function duetShareText(ch) { return duetShareLead(ch) + ' ' + duetLink(ch.c); }

  function duetNorm(s) {
    return String(s || '').normalize('NFKC').replace(/[^0-9A-Za-z\uAC00-\uD7A3\s]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function duetScore(heard, target) {
    const hw = duetNorm(heard).split(' ').filter(Boolean);
    const tw = duetNorm(target).split(' ').filter(Boolean);
    if (!tw.length || !hw.length) return 0;
    let hit = 0;
    tw.forEach((w) => {
      let best = 0;
      hw.forEach((h) => {
        const dd = lev(w, h), L = Math.max(w.length, h.length);
        const sim = L ? 1 - dd / L : 0;
        if (sim > best) best = sim;
      });
      if (best >= 0.55) hit += 1;
    });
    return Math.round((100 * hit) / tw.length);
  }

  function duetCanSpeak() {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';
  }
  function duetKillTimers() {
    const d = state.duet;
    if (d.listenTimer) { clearTimeout(d.listenTimer); d.listenTimer = 0; }
    if (d.turnTimer) { clearTimeout(d.turnTimer); d.turnTimer = 0; }
    if (d.recTimer) { clearTimeout(d.recTimer); d.recTimer = 0; }
  }
  function duetSetBgMic(on) {
    try { if (window.__bgm && window.__bgm.setMicActive) window.__bgm.setMicActive(!!on); } catch (e) { /* */ }
  }
  function duetStopAudio() {
    const d = state.duet;
    try { if (duetCanSpeak()) window.speechSynthesis.cancel(); } catch (e) { /* */ }
    if (d.rec) {
      try { d.rec.onresult = null; d.rec.onerror = null; d.rec.onend = null; if (d.rec.abort) d.rec.abort(); else d.rec.stop(); } catch (e) { /* */ }
      d.rec = null;
    }
    duetSetBgMic(false);
  }
  /** 느리게 1번 듣기 — 무료 브라우저 TTS(ko-KR · 0.8x). onEnd 는 말이 끝나거나 안전 타이머가 울리면 한 번만 불린다. */
  function duetSpeak(ch, onEnd) {
    const d = state.duet;
    const gen = d.gen;
    let ended = false;
    const done = () => { if (ended) return; ended = true; if (d.gen === gen && onEnd) onEnd(); };
    const chars = ch.say.replace(/\s/g, '').length;
    const estMs = Math.max(2600, Math.min(6000, 1700 + chars * 170));
    const timer = setTimeout(done, estMs + (duetCanSpeak() ? 1300 : 0));
    if (onEnd) d.listenTimer = timer;
    if (!duetCanSpeak()) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new window.SpeechSynthesisUtterance(ch.say);
      u.lang = 'ko-KR';
      u.rate = 0.8;
      u.pitch = 1;
      try {
        const vs = synth.getVoices ? synth.getVoices() : [];
        const ko = vs.find((v) => /^ko([-_]|$)/i.test(v.lang || '')) || vs.find((v) => /korean/i.test(v.name || ''));
        if (ko) u.voice = ko;
      } catch (e) { /* */ }
      u.onend = done;
      u.onerror = done;
      synth.speak(u);
    } catch (e) { /* 안전 타이머가 진행 */ }
  }

  function duetResetShare() {
    if (!duetEl.shareMsg) return;
    duetEl.shareMsg.textContent = '';
    duetEl.shareLinkRow.hidden = true;
    duetEl.shareLink.value = '';
  }
  function duetShowShareLink(link) {
    try {
      duetEl.shareLink.value = link;
      duetEl.shareLinkRow.hidden = false;
    } catch (e) { /* */ }
  }

  function duetRenderChips() {
    if (!duetEl.chips) return;
    const d = state.duet, st = duetStamps();
    let html = '';
    DUET_CHALLENGES.forEach((ch) => {
      const done = !!st[ch.c];
      const cls = 'duet-chip' + (done ? ' done' : '') + (ch.c === d.c ? ' on' : '');
      html += '<button type="button" class="' + cls + '" data-c="' + ch.c + '">' + (done ? '✅ ' : '') + ch.c + '. ' + esc(ch.ko) + '</button>';
    });
    duetEl.chips.innerHTML = html;
  }

  function duetRender() {
    const d = state.duet;
    if (!duetEl.view || !d) return;
    const ch = duetChallenge(d.c);
    duetEl.sentence.textContent = ch.ko;
    duetEl.rom.textContent = ch.rom;
    duetEl.en.textContent = '“' + ch.en + '”';
    duetEl.emoji.textContent = ch.emoji;
    duetEl.tip.innerHTML = '💡 ' + esc(ch.tip);
    duetEl.no.textContent = 'Challenge ' + ch.c + ' / ' + DUET_CHALLENGES.length;
    duetEl.progressTop.textContent = '🏅 ' + duetStampCount() + '/' + DUET_CHALLENGES.length;
    duetEl.ready.hidden = d.step !== 'ready';
    duetEl.listen.hidden = d.step !== 'listen';
    duetEl.turn.hidden = d.step !== 'turn';
    duetEl.done.hidden = d.step !== 'done';
    const order = { ready: 0, listen: 1, turn: 2, done: 3 };
    $$('.duet-step', duetEl.steps).forEach((el) => {
      const n = Number(el.getAttribute('data-step'));
      el.classList.toggle('on', d.step !== 'ready' && n === order[d.step]);
      el.classList.toggle('done', n < order[d.step]);
    });
    if (d.step === 'done') {
      const st = duetStamps();
      let title = '말해 봤어요! 👍';
      let sub = 'You said it in Korean! 다음 문장도 도전해 보세요 — it is FREE!';
      let em = '👏';
      if (d.heard && d.score >= 60) {
        title = '🎉 완벽해요! Perfect!'; em = '🎉';
        sub = 'Accuracy ' + d.score + '% · You said “' + ch.say + '” in Korean!';
      } else if (d.heard && d.score > 0) {
        title = '👏 좋아요! Nice try!'; em = '🌟';
        sub = 'Accuracy ' + d.score + '% · You said “' + ch.say + '” — say it again, it is FREE!';
      }
      duetEl.doneEmoji.textContent = em;
      duetEl.doneTitle.textContent = title;
      duetEl.doneSub.textContent = sub;
      let sh = '';
      for (let i = 0; i < DUET_CHALLENGES.length; i += 1) {
        const x = DUET_CHALLENGES[i];
        const done = !!st[x.c];
        sh += '<span class="duet-stamp' + (done ? ' done' : '') + (x.c === d.c ? ' now' : '') + '">' +
          (done ? '<em>🎉</em><span>' + x.c + '</span>' : '<em>' + x.c + '</em>') + '</span>';
      }
      duetEl.stamps.innerHTML = sh;
      duetEl.stampCount.textContent = '🎁 10개 챌린지 도장 · ' + duetStampCount() + '/' + DUET_CHALLENGES.length;
    }
    duetRenderChips();
  }

  function exitDuet() {
    const d = state.duet;
    if (!d || !d.open) return;
    d.gen += 1;
    duetKillTimers();
    duetStopAudio();
    d.open = false; d.step = 'ready'; d.rec = null;
    document.body.classList.remove('duet-on');
  }

  function openDuet() {
    const d = state.duet;
    resetMediaSession(); hideDoneCard(); hideMicNotice();
    try { if (state.guideOpen) closeGuide(); } catch (e) { /* */ }
    [installModal, shareModal, authModal, historyModal].forEach((m) => { if (m) m.hidden = true; });
    let c = d.c || 1;
    try {
      const q = Number(new URLSearchParams(location.search).get('c'));
      if (q >= 1 && q <= DUET_CHALLENGES.length) c = q;
    } catch (e) { /* */ }
    if (!d.open) {
      d.gen += 1; duetKillTimers(); duetStopAudio();
      d.step = 'ready'; d.c = c; d.heard = false; d.score = 0; d.transcript = '';
    } else if (d.step === 'ready') {
      d.c = c;
    }
    d.open = true;
    duetResetShare();
    showView('duet');
    document.title = '🎤 Can you say this in Korean? 15s Duet Challenge — 읽기클릭';
    duetRender();
  }

  function duetSelect(c, keepUrl) {
    const d = state.duet;
    const n = Number(c);
    if (!(n >= 1 && n <= DUET_CHALLENGES.length)) return;
    d.gen += 1; duetKillTimers(); duetStopAudio();
    d.c = n; d.step = 'ready'; d.heard = false; d.score = 0; d.transcript = '';
    duetResetShare();
    if (!keepUrl) {
      try {
        const qs = new URLSearchParams(location.search);
        qs.set('from', qs.get('from') || 'duet');
        qs.set('c', String(n));
        history.replaceState(null, '', location.pathname + '?' + qs.toString() + '#/duet');
      } catch (e) { /* */ }
    }
    showView('duet');
    duetRender();
  }

  function duetListenPhase(gen) {
    const d = state.duet;
    const ch = duetChallenge(d.c);
    duetSpeak(ch, () => {
      if (d.gen !== gen || d.step !== 'listen') return;
      d.turnTimer = setTimeout(() => { if (d.gen === gen && d.step === 'listen') duetStartTurn(); }, 350);
    });
  }

  function duetStart() {
    const d = state.duet;
    if (!d.open) return;
    if (d.step === 'listen' || d.step === 'turn') return;
    d.gen += 1;
    duetKillTimers(); duetStopAudio();
    cloudTrack('duet_start');
    d.step = 'listen'; d.heard = false; d.score = 0; d.transcript = '';
    duetResetShare();
    duetRender();
    try { if (duetEl.card && duetEl.card.scrollIntoView) duetEl.card.scrollIntoView({ block: 'start' }); } catch (e) { /* */ }
    duetListenPhase(d.gen);
  }

  function duetReplay() {
    const d = state.duet;
    if (d.step !== 'listen') return;
    d.gen += 1; duetKillTimers(); duetStopAudio();
    duetListenPhase(d.gen);
  }

  function duetStartTurn() {
    const d = state.duet;
    const ch = duetChallenge(d.c);
    const gen = d.gen;
    d.step = 'turn'; d.heard = false; d.score = 0; d.transcript = '';
    duetRender();
    try { if (duetEl.turn && duetEl.turn.scrollIntoView) duetEl.turn.scrollIntoView({ block: 'center' }); } catch (e) { /* */ }
    duetEl.countdown.textContent = '3';
    duetEl.turnSub.textContent = '🎤 내 차례! Your turn';
    duetEl.cheer.textContent = 'You got this! Say it out loud!';
    let n = 3;
    const tick = () => {
      if (d.gen !== gen || d.step !== 'turn') return;
      n -= 1;
      if (n > 0) {
        duetEl.countdown.textContent = String(n);
        d.turnTimer = setTimeout(tick, 1000);
      } else {
        duetEl.countdown.textContent = 'GO!';
        duetEl.cheer.textContent = '🎤 ' + ch.ko + ' — say it NOW!';
        d.turnTimer = setTimeout(() => { if (d.gen === gen && d.step === 'turn') duetListenToUser(ch, gen); }, 400);
      }
    };
    d.turnTimer = setTimeout(tick, 1000);
  }

  function duetListenToUser(ch, gen) {
    const d = state.duet;
    if (d.gen !== gen || d.step !== 'turn') return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      duetEl.turnSub.textContent = '🎤 말해 봤어요? 👍';
      d.turnTimer = setTimeout(() => { if (d.gen === gen && d.step === 'turn') duetFinish(''); }, 900);
      return;
    }
    let settled = false;
    let transcript = '';
    const settle = (text) => {
      if (settled) return;
      settled = true;
      if (d.rec) {
        try { d.rec.onresult = null; d.rec.onerror = null; d.rec.onend = null; if (d.rec.abort) d.rec.abort(); } catch (e) { /* */ }
        d.rec = null;
      }
      duetSetBgMic(false);
      if (d.gen !== gen || d.step !== 'turn') return;
      duetFinish(text || '');
    };
    try {
      const rec = new SR();
      d.rec = rec;
      rec.lang = 'ko-KR';
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 3;
      rec.onresult = (ev) => {
        try {
          let tt = '';
          for (let i = 0; i < ev.results.length; i += 1) tt += ' ' + ev.results[i][0].transcript;
          transcript = tt.trim();
        } catch (e) { /* */ }
      };
      rec.onerror = () => { settle(transcript); };
      rec.onend = () => { settle(transcript); };
      duetEl.turnSub.textContent = '🎤 Say it out loud! · 크게 말해 보세요';
      duetSetBgMic(true);
      rec.start();
      d.recTimer = setTimeout(() => {
        if (settled) return;
        try { rec.stop(); } catch (e) { /* */ }
        d.recTimer = setTimeout(() => settle(transcript), 1200);
      }, 4500);
    } catch (e) {
      settle('');
    }
  }

  function duetConfetti() {
    const box = duetEl.confetti;
    if (!box) return;
    box.innerHTML = '';
    const colors = ['#ff7a2f', '#5b5bd6', '#16a34a', '#f59e0b', '#e11d48', '#0ea5e9'];
    for (let i = 0; i < 36; i += 1) {
      const s = document.createElement('i');
      s.style.left = (Math.random() * 100).toFixed(1) + '%';
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's';
      s.style.animationDuration = (1.1 + Math.random() * 0.9).toFixed(2) + 's';
      box.appendChild(s);
    }
    setTimeout(() => { try { box.innerHTML = ''; } catch (e) { /* */ } }, 3400);
  }

  function duetFinish(transcript) {
    const d = state.duet;
    if (!d.open) return;
    const ch = duetChallenge(d.c);
    d.gen += 1; duetKillTimers(); duetStopAudio();
    d.heard = !!String(transcript || '').trim();
    d.transcript = String(transcript || '').trim();
    d.score = d.heard ? duetScore(d.transcript, ch.say) : 0;
    d.step = 'done';
    duetSaveStamp(ch.c, d.score);
    duetResetShare();
    duetRender();
    duetConfetti();
    cloudTrack('duet_complete');
    try { if (duetEl.done && duetEl.done.scrollIntoView) duetEl.done.scrollIntoView({ block: 'center' }); } catch (e) { /* */ }
  }

  function duetNext() {
    const d = state.duet;
    const n = d.c >= DUET_CHALLENGES.length ? 1 : d.c + 1;
    duetSelect(n);
    duetStart();
  }

  async function duetShare() {
    const d = state.duet;
    const ch = duetChallenge(d.c);
    cloudTrack('duet_share');
    const link = duetLink(ch.c);
    const full = duetShareText(ch);
    let shared = false;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: '15s Korean Duet Challenge 🎤', text: duetShareLead(ch), url: link });
        shared = true;
      } catch (e) {
        if (e && e.name === 'AbortError') return; /* 사용자가 취소 */
      }
    }
    duetShowShareLink(link);
    if (shared) {
      duetEl.shareMsg.textContent = '🎉 도전장을 보냈어요! 친구가 이 문장에 도전해요.';
      return;
    }
    const ok = await copyText(full);
    duetEl.shareMsg.textContent = ok ? '✅ 도전장이 복사됐어요! 카톡·문자에 붙여넣기만 하면 돼요.' : '👇 아래 링크를 길게 눌러 복사해 보내 주세요.';
    toast(ok ? '✅ 도전장 링크가 복사됐어요!' : '아래 링크를 길게 눌러 복사해 주세요');
  }

  async function duetCopyLink() {
    const ch = duetChallenge(state.duet.c);
    const ok = await copyText(duetShareText(ch));
    duetEl.shareMsg.textContent = ok ? '✅ 도전장이 복사됐어요! 카톡·문자에 붙여넣기만 하면 돼요.' : '👇 아래 링크를 길게 눌러 복사해 보내 주세요.';
    toast(ok ? '✅ 도전장 링크가 복사됐어요!' : '아래 링크를 길게 눌러 복사해 주세요');
  }

  if (duetEl.startBtn) duetEl.startBtn.addEventListener('click', duetStart);
  if (duetEl.replay) duetEl.replay.addEventListener('click', duetReplay);
  if (duetEl.shareBtn) duetEl.shareBtn.addEventListener('click', duetShare);
  if (duetEl.copyBtn) duetEl.copyBtn.addEventListener('click', duetCopyLink);
  if (duetEl.nextBtn) duetEl.nextBtn.addEventListener('click', duetNext);
  if (duetEl.brand) duetEl.brand.addEventListener('click', goHome);
  if (duetEl.exit) duetEl.exit.addEventListener('click', goHome);
  if (duetEl.homeBtn) duetEl.homeBtn.addEventListener('click', () => { location.hash = '#/duet'; });
  if (duetEl.chips) duetEl.chips.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.duet-chip') : null;
    if (!b) return;
    duetSelect(b.getAttribute('data-c'));
  });
  if (duetEl.shareLink) {
    duetEl.shareLink.addEventListener('focus', () => { try { duetEl.shareLink.select(); } catch (e) { /* */ } });
    duetEl.shareLink.addEventListener('click', () => { try { duetEl.shareLink.select(); } catch (e) { /* */ } });
  }

  /* ═══════════════ 해시 라우팅 · 초기화 ═══════════════ */
  function openFromHash() {
    const h = decodeURIComponent((location.hash || '').slice(1));
    if (!h) return false;
    // v1.1.7 — 🎤 15초 듀엣 챌린지 전용 모드 (틱톡·QR 도착지: ?from=duet&c=1#/duet)
    if (h === '/duet' || h.indexOf('/duet?') === 0 || h.indexOf('/duet/') === 0) { openDuet(); return true; }
    const p = allPassages().find((x) => x.id === h);
    if (p) { openPassage(p, true); return true; }
    return false;
  }

  function init() {
    // PWA 바로가기(?t=ko / ?t=en)
    try {
      const tg = new URLSearchParams(location.search).get('t');
      if (tg === 'ko' || tg === 'en') { state.target = tg; saveSettings(); }
    } catch (e) { /* */ }
    applyStaticI18n();
    // 오늘 날짜 갱신
    const today = dayStr();
    if (stats.today !== today) { stats.today = today; stats.todaySentences = 0; lsSet(LS.stats, stats); }
    syncInstallBtn();
    if (!openFromHash()) { showView('home'); renderHome(); }
    let guideDone = false;
    try { guideDone = localStorage.getItem(LS.guide) === '1'; } catch (e) { /* */ }
    if (!guideDone && !(state.duet && state.duet.open)) openGuide();
    // v1.1.0 — 로그인 상태 · 후기 목록 · 비콘(방문/입장 기록)
    refreshAuthUi();
    try { const savedNick = lsGet(LS.nick, ''); if (savedNick && !revNick.value) revNick.value = String(savedNick).slice(0, 20); } catch (e) { /* */ }
    renderReviewStars();
    renderReviews();
    loadReviews();
    if (CLOUD) {
      setTimeout(() => { try { CLOUD.countSiteVisit(); CLOUD.track('visit'); } catch (e) { /* */ } }, 1600);
      let leaveSent = false;
      const sendLeave = () => { if (!leaveSent) { leaveSent = true; cloudTrack('leave'); } };
      window.addEventListener('pagehide', sendLeave);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sendLeave(); });
      // v1.1.4 — Google 로그인 리디렉트 폴백으로 돌아왔으면 결과를 이어받는다
      if (CLOUD.hasPendingGoogleRedirect && CLOUD.hasPendingGoogleRedirect()) {
        CLOUD.completeGoogleRedirect().then(async (res) => {
          if (res && res.ok) { await afterAuthSuccess(res); }
        }).catch(() => {});
      }
    }
    // 서비스 워커 (v1.1.4 — 구/신 캐시 혼용 원천 차단 + 새 SW 로 1회 자동 새로고침)
    //   · 버전 쿼리로 등록 + updateViaCache:'none' → 구 SW(v1.0·v1.1.x) 가 있어도 새 sw.js 를 즉시 확인
    //   · 기존 SW 가 제어하던 폰은 새 SW(readclick-v1.1.4)가 제어를 넘겨받는 순간(controllerchange) 한 번만 새로고침
    //     → 구 CSS/JS 가 남은 페이지가 새 HTML 과 섞여 깨지는 일이 다시는 없음
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      const hadController = !!navigator.serviceWorker.controller;
      let swReloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || swReloading) return;
        swReloading = true;
        try { sessionStorage.setItem('readclick_sw_reloaded_v', '1.1.8'); } catch (e) { /* */ }
        location.reload();
      });
      let swReg = null;
      const checkSwUpdate = () => { if (swReg && swReg.update) swReg.update().catch(() => {}); };
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js?v=1.1.8', { updateViaCache: 'none' })
          .then((reg) => { swReg = reg; checkSwUpdate(); })
          .catch(() => { /* */ });
      });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkSwUpdate(); });
    }
  }

  window.addEventListener('hashchange', () => {
    if (!openFromHash()) { if (state.passage || (state.duet && state.duet.open)) goHome(); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!authModal.hidden) closeAuthModal();
      else if (!historyModal.hidden) closeHistoryModal();
      else if (!shareModal.hidden) closeShareCard();
      else if (!guideModal.hidden) closeGuide();
      else if (!installModal.hidden) installModal.hidden = true;
    }
  });

  /* 검증용 훅(테스트·QA 전용, 화면에는 노출되지 않음) */
  window.__readclick = {
    version: '1.1.8',
    state: state, listen: listen, speak: speak, I18N: I18N,
    resetMediaSession: resetMediaSession,
    lastSpeakEndAt: () => lastSpeakEndAt,
    getStats: () => stats,
    openPassageById: (id) => { const p = allPassages().find((x) => x.id === id); if (p) openPassage(p); return !!p; },
    playSentence: playSentence, stopListen: stopListen, startSpeak: startSpeak, stopSpeak: stopSpeak,
    manualComplete: () => btnManual.click(),
    computeResult: computeResult,
    applyTranscript: (text) => { finishSpeak(text); return state.results; },
    paintResults: paintResults,
    goHome: goHome, renderHome: renderHome,
    getAudio: () => player, getWordAudio: () => wordPlayer,
    dayStr: dayStr,
    // v1.1.0 — 공유 · 후기 · 한 아이디 통합 이력
    cloud: CLOUD, share: doShare, copyText: copyText,
    openAuthModal: openAuthModal, openHistoryModal: openHistoryModal, loadHistory: loadHistory,
    getSession: () => (CLOUD ? CLOUD.getSession() : null),
    getSummary: summaryFromStats, seedLocalToCloud: seedLocalToCloud,
    fetchReviews: loadReviews, getReviews: () => state.reviews,
    renderHistoryNow: renderHistory,
    // v1.1.7 — 🎤 15초 듀엣 챌린지
    duet: {
      open: openDuet, start: duetStart, finish: duetFinish, select: duetSelect, next: duetNext, replay: duetReplay, share: duetShare,
      challenge: () => duetChallenge(state.duet.c), link: duetLink, stamps: duetStamps, getState: () => state.duet,
      challenges: DUET_CHALLENGES, score: duetScore, shareText: () => duetShareText(duetChallenge(state.duet.c)),
    },
  };

  init();
})();
