# 🤖 DZ BOT — بوت ديسكورد شامل

بوت واحد فيه: تذاكر دعم + طلبات متجر، بنك، ألعاب، جيفاواي، ترحيب + رتبة تلقائية، لفلات، حماية، رومات صوتية مؤقتة، وأوامر إدارة.

## التشغيل
1. ثبّت Node.js 18 أو أحدث.
2. أنشئ بوت من https://discord.com/developers/applications ثم **Bot** وفعّل الـ 3 Intents:
   `Presence` غير مطلوب — المطلوب: **Server Members Intent** و **Message Content Intent**.
3. انسخ `.env.example` إلى `.env` وضع `TOKEN` (و `GUILD_ID` ايدي سيرفرك لتسجيل الأوامر فوراً).
4. شغّل:
   ```
   npm install
   npm start
   ```
5. ادعُ البوت بصلاحية **Administrator** (أسهل) مع scope: `bot` و `applications.commands`.
6. ارفع رتبة البوت فوق الرتب التي سيعطيها (autorole / لفل).

## ترتيب الإعداد المقترح
| الخطوة | الأمر |
|---|---|
| تذاكر الدعم | `/ticket setup` ثم `/ticket panel type:دعم فني` |
| تذاكر الطلبات | `/ticket panel type:طلبات المتجر` (روم مستقل) |
| تقييد الأوامر | `/setchannel type:البنك` و `/setchannel type:الألعاب` (رومين مختلفين) |
| الترحيب | `/welcome setup` ← `/welcome channels` ← `/welcome design` ← `/welcome test` |
| رتبة تلقائية | `/autorole set member_role:@رتبة` |
| اللفلات | `/levels channel` (روم تحسينات اللفل) + `/levels reward-add` |
| الحماية | `/protection status` ثم `/protection toggle` |
| الصوت المؤقت | `/tempvoice setup` |
| جيفاواي | `/giveaway start prize:... duration:1h winners:2` |
| مسح الشات | `/clear amount:100` أو `/nuke` (يمسح كل شيء) |

## ملاحظات
- البيانات تنحفظ في `data/db.json` — خذ نسخة احتياطية منه دورياً.
- أي أمر بنك/ألعاب/رانك يُستخدم في غير رومه يرد عليه البوت برسالة تدله على الروم الصحيح (الأدمن مستثنى).
- كل نصوص البانلات (دعم / طلبات / ترحيب / إمبد) قابلة للتعديل من النافذة المنبثقة قبل الإرسال.
