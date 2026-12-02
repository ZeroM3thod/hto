import { defineConfig, loadEnv } from 'vite';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function loadApiHandler(relPath) {
  const fullPath = path.resolve(process.cwd(), relPath);
  const mod = await import(pathToFileURL(fullPath).href);
  return mod.default || mod;
}

function apiDepositPlugin() {
  return {
    name: 'api-deposit-plugin',
    configureServer(server) {
      try {
        const loaded = loadEnv(server.config.mode || 'development', process.cwd(), '');
        if (loaded) {
          ['GEMINI_API_KEY', 'CPANEL_OTP_URL', 'BD_SMS_PROVIDER', 'BD_SMS_API_KEY', 'BD_SMS_SENDER_ID', 'BD_SMS_BRAND_NAME', 'OTP_SECRET', 'RESEND_API_KEY', 'RESEND_FROM_EMAIL'].forEach((k) => {
            if (loaded[k] && !process.env[k]) {
              process.env[k] = loaded[k];
            }
          });
        }
      } catch (e) {}
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, `http://${req.headers.host || 'localhost:3000'}`);
        if (url.pathname === '/checkout' || url.pathname === '/payment') {
          req.url = '/checkout.html';
          return next();
        }
        if (url.pathname === '/admin' || url.pathname === '/admin/') {
          req.url = '/admin.html';
          return next();
        }
        if (url.pathname === '/api/email-otp' || url.pathname === '/api/otp' || url.pathname === '/api/deposit' || url.pathname === '/api/create-payment' || url.pathname === '/api/notify' || url.pathname === '/api/verify-like' || url.pathname.startsWith('/api/crypto')) {
          let bodyStr = '';
          req.on('data', chunk => { bodyStr += chunk; });
          req.on('end', async () => {
            try {
              req.body = bodyStr ? JSON.parse(bodyStr) : {};
            } catch (e) {
              try {
                req.body = Object.fromEntries(new URLSearchParams(bodyStr));
              } catch (e2) {
                req.body = {};
              }
            }
            req.query = Object.fromEntries(url.searchParams.entries());

            // Express/Vercel-like response helpers
            res.status = (code) => {
              res.statusCode = code;
              return res;
            };
            res.json = (data) => {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(data));
              return res;
            };
            res.send = (text) => {
              res.end(String(text));
              return res;
            };

            try {
              if (url.pathname === '/api/email-otp') {
                const emailOtpHandler = await loadApiHandler('api/email-otp.js');
                await emailOtpHandler(req, res);
              } else if (url.pathname === '/api/otp') {
                const otpHandler = await loadApiHandler('api/otp.js');
                await otpHandler(req, res);
              } else if (url.pathname.startsWith('/api/crypto')) {
                const cryptoHandler = await loadApiHandler('api/crypto.js');
                await cryptoHandler(req, res);
              } else if (url.pathname === '/api/verify-like') {
                const verifyLikeHandler = await loadApiHandler('api/verify-like.js');
                await verifyLikeHandler(req, res);
              } else if (url.pathname === '/api/deposit') {
                const depositHandler = await loadApiHandler('api/deposit.js');
                await depositHandler(req, res);
              } else if (url.pathname === '/api/create-payment') {
                const createPaymentHandler = await loadApiHandler('api/create-payment.js');
                await createPaymentHandler(req, res);
              } else if (url.pathname === '/api/notify') {
                const notifyHandler = await loadApiHandler('api/notify.js');
                await notifyHandler(req, res);
              }
            } catch (err) {
              console.error('[API Dev Middleware] Error:', err);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ success: false, message: 'অভ্যন্তরীণ ত্রুটি ঘটেছে' }));
            }
          });
          return;
        }
        next();
      });
    }
  };
}

export default defineConfig({
  plugins: [apiDepositPlugin()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    strictPort: true,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
    watch: process.env.DISABLE_HMR === 'true' ? null : {}
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    strictPort: true,
    allowedHosts: true
  }
});
