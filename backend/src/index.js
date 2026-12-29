const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const signIns = require('./utils/signIns');
const authRoutes = require('./routes/auth');
const visitRoutes = require('./routes/visits');
const hostRoutes = require('./routes/hosts');
const visitorTypeRoutes = require('./routes/visitorTypes');
const preRegRoutes = require('./routes/preRegistered');
const deliveryRoutes = require('./routes/deliveries');
const evacuationRoutes = require('./routes/evacuations');
const dashboardRoutes = require('./routes/dashboard');
const eventRoutes = require('./routes/events');
const documentRoutes = require('./routes/documents');
const superAdminRoutes = require('./routes/superAdmin');
const userRoutes = require('./routes/users');
const kioskRoutes = require('./routes/kiosk');
const settingsRoutes = require('./routes/settings');
const deviceRoutes = require('./routes/devices');
const accessRequestRoutes = require('./routes/accessRequests');
const complianceRoutes = require('./routes/compliance');
const reportsRoutes = require('./routes/reports');
const rolesRoutes = require('./routes/roles');
const { router: backupsRoutes, startNightlyJob } = require('./routes/backups');
const { router: flagsRoutes } = require('./routes/flags');
const { router: frequentVisitorsRoutes } = require('./routes/frequentVisitors');
const { router: rfidRoutes } = require('./routes/rfid');

const app = express();
const PORT = process.env.PORT || 3001;

// Security middleware
app.use(helmet());
// Allow multiple origins (Vercel preview + production + custom domain + localhost)
const allowedOrigins = [
  'http://localhost:3000',
  'https://sentinels-signin.vercel.app',
  'https://sentinels-signin-90myhqvsl-sentinels-it.vercel.app',
  'https://sentinels-signin-fjsex8f73-sentinels-it.vercel.app',
  'https://sentinelskiosk.com',
  'https://www.sentinelskiosk.com',
  'https://sentinels-kiosk.com',
  'https://www.sentinels-kiosk.com',
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    console.log('CORS blocked origin:', origin);
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use('/api/', limiter);

// Stripe's webhook signature check needs the exact raw request body — mount it
// BEFORE express.json, which would otherwise parse (and destroy) it
app.use('/api/billing/webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'Sentinels Kiosk API', version: '1.0.0' });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/hosts', hostRoutes);
app.use('/api/visitor-types', visitorTypeRoutes);
app.use('/api/pre-registered', preRegRoutes);
app.use('/api/deliveries', deliveryRoutes);
app.use('/api/evacuations', evacuationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/super-admin', superAdminRoutes);
app.use('/api/users', userRoutes);
app.use('/api/kiosk', kioskRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/devices', deviceRoutes);
app.use('/api/access-requests', accessRequestRoutes);
app.use('/api/compliance', complianceRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/backups', backupsRoutes);
app.use('/api/flags', flagsRoutes);
app.use('/api/frequent-visitors', frequentVisitorsRoutes);
app.use('/api/rfid-cards', rfidRoutes);
app.use('/api/api-keys', require('./routes/apiKeys'));
app.use('/api/billing', require('./routes/billing'));
app.use('/api/integrations', require('./routes/integrations'));
app.use('/api/security', require('./routes/security'));

// Error handling
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

signIns.prepare().then(() => {
  app.listen(PORT, () => {
    console.log(`\uD83D\uDE80 Sentinels Kiosk API running on port ${PORT}`);
  });
}).catch((err) => {
  console.error('The table for sign-ins could not be prepared:', err.message);
  process.exit(1);
});
