export type PodcastEpisode = {
  videoId: string;
  title: string;
};

export type PodcastShow = {
  id: string;
  playlistId: string;
  title: { en: string; ar: string };
  description: { en: string; ar: string };
  accent: string;
  episodes: PodcastEpisode[];
};

export function podcastThumbnail(videoId: string) {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function podcastEmbedUrl(videoId: string, playlistId: string) {
  const params = new URLSearchParams({
    list: playlistId,
    playsinline: "1",
    rel: "0",
    modestbranding: "1",
  });
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function podcastPlaylistUrl(playlistId: string) {
  return `https://www.youtube.com/playlist?list=${playlistId}`;
}

export const podcastShows: PodcastShow[] = [
  {
    id: "karim-and-the-market",
    playlistId: "PLLHIYYlcgk6KEF_hzon8XCF92r4rEZvbI",
    title: {
      en: "Karim and the Market",
      ar: "كريم والسوق",
    },
    description: {
      en: "Conversations with industry experts about careers, skills, and how real markets work.",
      ar: "حوارات مع خبراء من مجالات مختلفة عن المسارات المهنية والمهارات وكيف يعمل السوق فعليًا.",
    },
    accent: "hsl(210 80% 42%)",
    episodes: [
      { videoId: "4MFUSPGmxy4", title: "كريم والسوق | إزاي تكسب شركة بتخسر! | م. عمر قنديل" },
      { videoId: "W06mY7cxcyQ", title: "كريم والسوق | مجال الذكاء الاصطناعي | م. أحمد حافظ" },
      { videoId: "PsXJkymyTYI", title: "كريم والسوق | سلاسل الإمداد والتوريد | م. أحمد موسى" },
      { videoId: "fenPjBL5LQY", title: "كريم والسوق | تعليم الأطفال البرمجة | م. محمد محجوب" },
      { videoId: "_GvGLIHS2wo", title: "كريم والسوق | روبوتات البحر | ROV | م. شريف راشد" },
      { videoId: "fPUZuq9Xq-c", title: "كريم والسوق | إدارة خطوط الإنتاج | م. عاطف عبدالفتاح" },
      { videoId: "kIxPwbnlPPY", title: "كريم والسوق | صناعة الدواء | د. وائل جودت" },
      { videoId: "YEsPMdK_E8E", title: "كريم والسوق | قبل بداية مشروعك | م.محمود دسوقي" },
      { videoId: "vLNGCZAD8TY", title: "كريم والسوق | كاريرك بيبدأ في الجامعة | أحمد أبوالخير" },
      { videoId: "ZFA8i8RR7fc", title: "كريم والسوق | الكنز في لينكدإن | آلاء المصري" },
      { videoId: "JeFPjYcLRI8", title: "كريم والسوق | صناعة الالعاب | م. عمر شلاطة" },
      { videoId: "dwkjcRwGvk0", title: "كريم والسوق | من صفر امتحان للأمم المتحدة  | عمرو رمضان" },
      { videoId: "Y_G4ZdZfAhg", title: "كريم والسوق | عملية التوظيف | إسلام حمدي" },
      { videoId: "Dai2rXN0lHo", title: "كريم والسوق | العالمية في سلاسل الإمداد والتوريد | شادي أبوزيد" },
      { videoId: "TExsHgWSkwo", title: "كريم والسوق | UX | نشوى نصار" },
      { videoId: "qy3z3AILtcw", title: "كريم والسوق | هندسة الكهرباء في مجال الإنشاءات | محمد فرماوي" },
      { videoId: "aWzlpgITVX0", title: "كريم والسوق | Steel Structure | عاصم صلاح" },
      { videoId: "GkdV_4Bwuq0", title: "كريم والسوق | ERP Systems | محمد عامر" },
      { videoId: "0ySHOtFzkws", title: "كريم والسوق | هندسة الكهرباء في محطات الجهد العالي | خالد سيف" },
      { videoId: "fVZPRL2zR6c", title: "كريم والسوق | إدارة الجودة | محمد محمدي" },
      { videoId: "zg6sAX9PPl8", title: "كريم والسوق | البحث والتطوير | R&D | محمد الصباحي" },
      { videoId: "KLdzpgYPzso", title: "كريم والسوق | IoT | إنترنت الأشياء | هاني خلف" },
      { videoId: "uMRzHEJJe2g", title: "كريم والسوق | Backend | أحمد الإمام" },
      { videoId: "sZoZic8FSZs", title: "كريم والسوق | تحليل البيانات | هبة جنيدي" },
      { videoId: "yATHTE3qi-4", title: "كريم والسوق | هندسة الطرق والسلامة المرورية | الهادي محمد" },
      { videoId: "JLPqqBKiTMQ", title: "كريم والسوق | الفرص الشبابية في الأردن | خليل الأستاذ وبتول عناب" },
      { videoId: "QYkmJqk_b8s", title: "كريم والسوق | Branding | عمر سرايا" },
      { videoId: "SjUOk6AAswY", title: "كريم والسوق | استثمر فترة الجامعة | د. محمد إسماعيل" },
      { videoId: "7Nan_5mTqcA", title: "كريم والسوق | MEP | فريد مسلم" },
      { videoId: "6TNbOWTHzDk", title: "كريم والسوق | صناعة البرمجيات | أحمد عبدالمنعم" },
      { videoId: "sL1Z4hZSONE", title: "كريم والسوق | المهندسين وسوق العمل | عمرو إبراهيم" },
      { videoId: "D43j9g3RRdE", title: "كريم والسوق | معالجة المياه | هيثم القط" },
      { videoId: "rkrEwILsWCA", title: "026 | إزاي محمود وصل لخمسة أضعاف دخله من n8n" },
    ],
  },
  {
    id: "engineering-departments",
    playlistId: "PLLHIYYlcgk6LRwOMUoFrJSq3RKeV35cnl",
    title: {
      en: "Engineering Departments",
      ar: "أقسام هندسة",
    },
    description: {
      en: "Deep dives into engineering disciplines — from electrical and steel structures to quality, R&D, and software.",
      ar: "حلقات متعمقة في تخصصات الهندسة — من الكهرباء والمنشآت المعدنية إلى الجودة والبحث والتطوير والبرمجيات.",
    },
    accent: "hsl(168 55% 32%)",
    episodes: [
      { videoId: "qy3z3AILtcw", title: "كريم والسوق | هندسة الكهرباء في مجال الإنشاءات | محمد فرماوي" },
      { videoId: "aWzlpgITVX0", title: "كريم والسوق | Steel Structure | عاصم صلاح" },
      { videoId: "0ySHOtFzkws", title: "كريم والسوق | هندسة الكهرباء في محطات الجهد العالي | خالد سيف" },
      { videoId: "fVZPRL2zR6c", title: "كريم والسوق | إدارة الجودة | محمد محمدي" },
      { videoId: "zg6sAX9PPl8", title: "كريم والسوق | البحث والتطوير | R&D | محمد الصباحي" },
      { videoId: "yATHTE3qi-4", title: "كريم والسوق | هندسة الطرق والسلامة المرورية | الهادي محمد" },
      { videoId: "7Nan_5mTqcA", title: "كريم والسوق | MEP | فريد مسلم" },
      { videoId: "D43j9g3RRdE", title: "كريم والسوق | معالجة المياه | هيثم القط" },
      { videoId: "6TNbOWTHzDk", title: "كريم والسوق | صناعة البرمجيات | أحمد عبدالمنعم" },
      { videoId: "KLdzpgYPzso", title: "كريم والسوق | IoT | إنترنت الأشياء | هاني خلف" },
    ],
  },
];

export function totalPodcastEpisodes() {
  return podcastShows.reduce((sum, show) => sum + show.episodes.length, 0);
}
