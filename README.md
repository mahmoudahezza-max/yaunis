# يُؤنِس

يوميات خاصة لشخصين (محمود وزينه). كل واحد يكتب خانته كل يوم: المزاج، الإنجاز،
حالة العلاقة، نوت، أيقونة، صورة، وأغنية. الدخول بحساب جوجل لحسابين بس،
والتحقق من الإيميل بيحصل على السيرفر، وأي حساب تالت بيترفض.

## المعمارية

- **الواجهة**: ملفات ثابتة (`index.html` + `css/` + `js/` + `assets/`)، عربي RTL،
  بتتنشر على GitHub Pages:
  https://mahmoudahezza-max.github.io/yaunis/
- **الباك إند**: Cloudflare Worker في `worker/worker.js`:
  https://younes-api.shipopt-calc.workers.dev
- **التخزين**: Cloudflare KV (binding اسمه `YOUNES_KV`) — الخانات في مفتاح
  `entries:all`، والصور والملفات الصوتية في مفاتيح `media:<uuid>`.
- **الدخول**: Google Identity Services في الواجهة، والوركر بيتحقق من التوكن
  عبر `oauth2.googleapis.com/tokeninfo` (الـ `aud` + `email_verified` +
  الإيميلان المسموحان فقط). اللي بيتحفظ في المتصفح هو توكن جوجل بس،
  البيانات كلها على السيرفر.

## شكل البيانات

الخانة زي ما الواجهة بتستخدمها:

```json
{
  "id": "2026-12-18-mahmoud",
  "date": "2026-12-18",
  "authorId": "mahmoud",
  "mood": 4,
  "achievement": 3,
  "relation": "tamam",
  "note": "نوت اليوم",
  "icon": "heart",
  "photo": "media:<uuid>",
  "music": { "kind": "link", "url": "https://…", "title": "أغنية" },
  "createdAt": "2026-12-18T18:00:00.000Z"
}
```

- خانة واحدة لكل شخص في اليوم (`date` + `authorId`).
- كل واحد يعدّل ويحذف خانته بس، والمؤلف بيتاخد من التوكن مش من الجسم.
- `createdAt` وقت الكتابة الأول ومبيتغيرش مع التعديل.
- الصورة حد أقصى ٥ ميجا (`image/*`)، والملف الصوتي ٨ ميجا (`audio/*`).

## Endpoints الوركر

| الطريقة | المسار | الوصف |
|---|---|---|
| GET | `/me` | المستخدم الحالي من التوكن |
| GET | `/entries` | كل الخانات |
| POST | `/entries` | حفظ/تعديل خانة المؤلف (upsert) |
| DELETE | `/entries/:id` | حذف خانة المؤلف |
| POST | `/upload` | رفع صورة/صوت `{kind, content_type, data_base64}` |
| GET | `/media/:key` | جلب ملف مرفوع (للمسموحين بس) |

كل الطلبات محتاجة `Authorization: Bearer <google id_token>`،
وCORS مقفول على `https://mahmoudahezza-max.github.io`.

## خطوات النشر

1. **إنشاء KV namespace** (مرة واحدة):
   ```sh
   cd worker
   npx wrangler kv namespace create YOUNES_KV
   ```
   وحط الـ `id` اللي يطلع مكان `REPLACE_WITH_KV_NAMESPACE_ID` في `wrangler.toml`.
2. **نشر الوركر**:
   ```sh
   cd worker
   npx wrangler deploy
   ```
   (محتاج `CLOUDFLARE_API_TOKEN` في البيئة وقت النشر، ومبيتحفظش في الريبو.)
3. **نشر الواجهة**: ارفع الريبو على GitHub وفعّل GitHub Pages من فرع `main`
   (الجذر). أي تعديل بعد كده بيتنشر أوتوماتيك.
4. **جوجل**: الـ OAuth client لازم يكون الـ origin بتاعه
   `https://mahmoudahezza-max.github.io` (موجود أصلًا)، والـ Client ID
   مضبوط في `js/config.js` وفي `worker/wrangler.toml`.

## ملحوظات

- الإيميلان المسموحان مضبوطين في `js/config.js` وفي `worker/worker.js`،
  ولازم يفضلوا متطابقين. التحقق الحقيقي على السيرفر.
- مفيش بيانات تجريبية: `seedDemoOnFirstRun` مقفولة، والشاشات بتبدأ فاضية
  لحد أول خانة حقيقية.
- أغنية اللينك بتتفتح في تبويب جديد (يوتيوب/سبوتيفاي)، والملف الصوتي
  المرفوع بيشتغل من المشغّل جوه الصفحة.
