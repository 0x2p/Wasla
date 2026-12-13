<p align="center"><img src="assets/logo.png" width="275" alt="وصلة | Wasla"></p>
<p align="center"><a href="https://waslaa-app.pages.dev/">جرّب وصلة · Try Wasla</a></p>

<div dir="rtl">

## وصلة

شارك الملفات والمجلدات مباشرة بين جهازين عبر WebRTC دون حساب أو رفع المحتوى إلى خادم تخزين.

- أنشئ رابطًا مؤقتًا مع إمكانية تحديد عدد مرات الاستلام وإضافة كلمة مرور.
- اكتشف أجهزة وصلة على الشبكة المحلية أو افتح غرفة خاصة للمحادثة وتبادل الملفات.
- انقل ملفات كبيرة واستأنف النقل عند انقطاع الاتصال مع إبقاء الصفحتين مفتوحتين.

قارن رمز الاتصال على الجهازين قبل القبول. يلزم الإنترنت لتنسيق الاتصال، وقد تمنع بعض الشبكات النقل المباشر. تحتاج المجلدات إلى مساحة مؤقتة لإنشاء ملف ZIP.

</div>

## Wasla

Share files and folders directly between devices over WebRTC without an account or cloud file storage.

- Create expiring links with optional passwords and download limits.
- Discover nearby devices or start a private room for chat and file transfers.
- Resume interrupted transfers while both pages remain open.

Compare connection codes before accepting. Signaling requires internet access. Some networks block direct connections. Folder transfers require temporary space for a ZIP archive.

## Local development

With Node.js 22 or newer, run these commands from the repository root.

```sh
npm install --no-save --package-lock=false miniflare@4
node server/dev.cjs
```

Open http://127.0.0.1:8870/ in two browser profiles. The local signaling service uses port 8871. For self-hosting, update the signaling endpoint in p2p.js, the origin allowlist in server/worker.mjs and the connection policy in _headers. Deploy the worker separately with its ROOMS Durable Object binding.

Third-party license notices are included in assets/.
