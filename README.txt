1) npm i -g wrangler && wrangler login
2) wrangler d1 create statsmedics-db        -> انسخ database_id إلى wrangler.toml
3) wrangler r2 bucket create statsmedics-licenses
4) wrangler d1 execute statsmedics-db --remote --file=schema.sql
5) wrangler pages deploy public --project-name statsmedics-form
6) Cloudflare Dashboard > Zero Trust > Access > Applications > Add > Self-hosted
   - الدومين: موقعك (و *.pages.dev إن لزم)
   - Policy: Allow > Emails = إيميلات المصرّح لهم (متطوعين + إداريين + المسؤول)
   - Login method: One-time PIN
   انسخ Application Audience (AUD) و Team domain إلى wrangler.toml ثم أعد النشر.
7) ضع banner.jpg داخل public/    
