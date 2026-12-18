/* =========================================================
   config.js — إعدادات التطبيق
   كل حاجة بتتظبط من هنا: المسموح لهم بالدخول، المزاج،
   حالة العلاقة، الأيقونات، ومفاتيح التخزين.
   ========================================================= */
window.TOL_CONFIG = {
  appName: 'يُؤنِس',   /* ← الاسم النهائي بيتغير من هنا وبس (وبيتغير في العنوان والشاشات) */
  locale: 'ar-EG',
  /* السنة الحالية بتوقيت القاهرة، بتتحدث لوحدها مع كل سنة جديدة */
  year: Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric' }).format(new Date())),

  /* ---------------------------------------------------------
     المسموح لهم بالدخول (whitelist)
     لازم يطابق نفس اللستة اللي على السيرفر.
     نفس الإيميلين دول موجودين في whitelist السيرفر،
     والسيرفر هو اللي بيتحقق ويرفض أي حساب تالت.
     --------------------------------------------------------- */
  allowedUsers: [
    {
      id: 'mahmoud',
      name: 'محمود',
      email: 'mahmoudahezza@gmail.com',
      initials: 'م',
      icon: 'heart',
      tone: 'rose'
    },
    {
      id: 'zeinab',
      name: 'زينه',
      email: 'zeinab90hdt@gmail.com',
      initials: 'ز',
      icon: 'spark',
      tone: 'blue'
    }
  ],

  /* مقياس المزاج: من ١ (وحش) لـ ٥ (ممتاز) */
  moods: [
    { value: 1, label: 'وحش' },
    { value: 2, label: 'مش حلو' },
    { value: 3, label: 'عادي' },
    { value: 4, label: 'حلو' },
    { value: 5, label: 'مبسوط' }
  ],

  /* حالة العلاقة النهاردة */
  relations: [
    { id: 'tamam',      label: 'تمام' },
    { id: 'meshtaq',    label: 'مشتاقين' },
    { id: 'mutaaker',   label: 'متعكرين' },
    { id: 'baeed',      label: 'بعيدين' },
    { id: 'etsalemna',  label: 'اتصالحنا' }
  ],

  /* أيقونة اليوم (أسماء من sprite الأيقونات في index.html) */
  icons: ['heart', 'star', 'moon', 'sun', 'coffee', 'music', 'gift', 'spark'],

  /* الباك إند (Cloudflare Worker) ودخول جوجل */
  apiBase: 'https://yaunis-api.yaunis.workers.dev',
  googleClientId: '479303717530-jsmngnpu2hd7jhsc8rbnarpugtnm1agr.apps.googleusercontent.com',

  /* اللي بيتحفظ محليًا هو توكن جوجل بس، البيانات على السيرفر */
  storage: {
    token: 'younes.token.v1'
  },

  limits: {
    noteMax: 600,
    photoMaxBytes: 5 * 1024 * 1024,  // ٥ ميجا
    musicMaxBytes: 8 * 1024 * 1024   // ٨ ميجا للملف الصوتي
  },

  /* مفيش بيانات تجريبية في النسخة الحقيقية */
  seedDemoOnFirstRun: false
};
