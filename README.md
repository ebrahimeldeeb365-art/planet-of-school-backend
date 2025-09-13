Planet of School - Backend (for Render)
-------------------------------------
Instructions:
1. Set environment variables on Render:
   - ADMIN_PASSWORD : (your admin password)
   - SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS  (optional, for sending emails)
2. Start: `npm install` then `npm start`
3. The server exposes:
   - POST /api/subscribe  (multipart/form-data: name,email,whatsapp,course,amount,screenshot)
   - POST /api/admin/login (json: {password})
   - GET  /api/admin/subscriptions
   - POST /api/admin/verify (json: {id})
   - POST /api/login (json: {email,password})
4. Uploaded screenshots are saved in /uploads and served at /uploads/<filename>

Notes:
- Payment method: Vodafone Cash to 01065067395 — students must upload screenshot.
- The admin verifies payments via admin panel and clicks 'اعتماد الدفع' which calls /api/admin/verify.
- When verifying, the server generates a password and (if SMTP configured) emails the student the credentials.
