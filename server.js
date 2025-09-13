const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const cors = require('cors');
const bodyParser = require('body-parser');
const nodemailer = require('nodemailer');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

const DATA_FILE = path.join(__dirname, 'db.json');
if(!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify({subs:[]}));

function readDB(){ return JSON.parse(fs.readFileSync(DATA_FILE)); }
function writeDB(d){ fs.writeFileSync(DATA_FILE, JSON.stringify(d, null, 2)); }

// Multer setup
const storage = multer.diskStorage({
  destination: (req,file,cb)=> cb(null, path.join(__dirname,'uploads')),
  filename: (req,file,cb)=>{
    const ext = path.extname(file.originalname);
    cb(null, Date.now() + '-' + Math.random().toString(36).slice(2,9) + ext);
  }
});
const upload = multer({storage});

// API: subscribe
app.post('/api/subscribe', upload.single('screenshot'), (req,res)=>{
  const { name, email, whatsapp, course, amount } = req.body;
  if(!name || !email || !course || !req.file){
    return res.status(400).json({ message: 'Please provide required fields' });
  }
  const db = readDB();
  const id = uuidv4();
  const entry = {
    id, name, email, whatsapp, course, amount, screenshot: req.file.filename,
    screenshot_url: req.protocol + '://' + req.get('host') + '/uploads/' + req.file.filename,
    status: 'pending', created_at: new Date().toISOString()
  };
  db.subs.push(entry);
  writeDB(db);
  res.json({ message: 'تم إرسال بياناتك. سيتم التدقيق من الادمن قريبا.', id });
});

// Admin login (password in env ADMIN_PASSWORD)
app.post('/api/admin/login', (req,res)=>{
  const pass = req.body.password;
  const ADMIN = process.env.ADMIN_PASSWORD || 'please-set-admin-pass';
  if(pass === ADMIN) return res.json({ success:true, message:'تم التحقق' });
  return res.json({ success:false, message:'باسورد خطأ' });
});

// Get subscriptions
app.get('/api/admin/subscriptions', (req,res)=>{
  const db = readDB();
  // prepend full screenshot_url if missing
  const subs = db.subs.map(s=>({
    ...s,
    screenshot_url: s.screenshot_url || (req.protocol + '://' + req.get('host') + '/uploads/' + s.screenshot)
  }));
  res.json({ subs });
});

// Verify payment and create user credentials, send email
app.post('/api/admin/verify', async (req,res)=>{
  const { id } = req.body;
  const db = readDB();
  const sub = db.subs.find(s=>s.id === id);
  if(!sub) return res.status(404).json({ message:'طلب غير موجود' });
  if(sub.status === 'approved') return res.json({ message:'تمت الموافقة سابقًا' });

  // Create credentials
  const userEmail = sub.email;
  const password = Math.random().toString(36).slice(2,10);

  sub.status = 'approved';
  sub.approved_at = new Date().toISOString();
  sub.generated_credentials = { email: userEmail, password };

  writeDB(db);

  // Try to send email using SMTP env vars; if not configured, return credentials in response
  const SMTP_HOST = process.env.SMTP_HOST;
  const SMTP_PORT = process.env.SMTP_PORT || 587;
  const SMTP_USER = process.env.SMTP_USER;
  const SMTP_PASS = process.env.SMTP_PASS;

  if(SMTP_HOST && SMTP_USER && SMTP_PASS){
    try{
      let transporter = nodemailer.createTransport({
        host: SMTP_HOST,
        port: SMTP_PORT,
        secure: SMTP_PORT==465,
        auth: { user: SMTP_USER, pass: SMTP_PASS }
      });
      await transporter.sendMail({
        from: SMTP_USER,
        to: userEmail,
        subject: 'Planet of School - بيانات الدخول',
        text: `مرحبا ${sub.name}\nتم تفعيل اشتراكك في ${sub.course}.\nالبريد: ${userEmail}\nكلمة المرور: ${password}`
      });
      return res.json({ message: 'تم الموافقة وإرسال بيانات الدخول عبر الإيميل.'});
    }catch(e){
      return res.json({ message: 'تم الموافقة ولكن لم نتمكن من إرسال الإيميل. ارجع للايميل والباكدج.', credentials: sub.generated_credentials });
    }
  } else {
    // SMTP not configured
    return res.json({ message:'تمت الموافقة (SMTP غير مكون). استخدم البيانات المرفقة لإعطائها للطالب.', credentials: sub.generated_credentials });
  }
});

// Simple login endpoint for students (checks db.json)
app.post('/api/login', (req,res)=>{
  const { email, password } = req.body;
  const db = readDB();
  const sub = db.subs.find(s=>s.email === email && s.generated_credentials && s.generated_credentials.password === password);
  if(sub && sub.status === 'approved'){
    return res.json({ success:true, message:'تم تسجيل الدخول', course: sub.course });
  }
  return res.json({ success:false, message:'بيانات خاطئة أو لم يتم تفعيل اشتراكك بعد' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, ()=> console.log('Server running on', PORT));
