import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface PaymentRequestBody {
  tourId?: unknown;
  tourTitle?: unknown;
  guests?: unknown;
  unitPriceUsd?: unknown;
  paymentMethod?: unknown;
  customerName?: unknown;
  customerEmail?: unknown;
  customerPhone?: unknown;
  cardNumber?: unknown;
  cardExpiry?: unknown;
  cardCvv?: unknown;
  cardHolder?: unknown;
  transferBank?: unknown;
  transferCode?: unknown;
  qrConfirmationCode?: unknown;
}

interface CuboCreateLinkBody {
  tourId?: unknown;
  tourTitle?: unknown;
  tourDate?: unknown;
  guests?: unknown;
  unitPriceUsd?: unknown;
  customerName?: unknown;
  customerEmail?: unknown;
  customerPhone?: unknown;
  userId?: unknown;
  returnBaseUrl?: unknown;
}

const confirmedCuboOrders = new Map<string, { paidAt: string; rawStatus: string }>();

function resolveSafeOrigin(candidate: unknown, req: Request): string {
  const fromEnv = (process.env.APP_URL || '').trim();
  const raw = typeof candidate === 'string' && candidate.trim() ? candidate.trim() : fromEnv;
  if (raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // fall through to request origin
    }
  }
  const host = req.get('host');
  if (host) {
    return `${req.protocol || 'https'}://${host}`;
  }
  return 'https://igleturismo.sv';
}

function luhnCheck(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) {
    return false;
  }
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits.charAt(i));
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function detectCardBrand(digits: string): string {
  if (/^4/.test(digits)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^3[47]/.test(digits)) return 'American Express';
  return 'Tarjeta';
}

function validateExpiry(expiry: string): boolean {
  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry.trim());
  if (!match) return false;
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;
  if (year < currentYear) return false;
  if (year === currentYear && month < currentMonth) return false;
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'igle-turismo-gateway' });
  });

  app.get('/api/payments/cubo/status', (_req: Request, res: Response) => {
    const cuboKey = (process.env.CUBO_API_KEY || '').trim();
    res.json({
      configured: cuboKey.length > 5,
    });
  });

  app.get('/api/payments/cubo/order-status/:orderId', (req: Request, res: Response) => {
    const orderId = String(req.params.orderId || '').trim();
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(orderId)) {
      res.status(400).json({ error: 'Referencia inválida.' });
      return;
    }
    const record = confirmedCuboOrders.get(orderId);
    res.json({
      confirmed: Boolean(record),
      paidAt: record?.paidAt || null,
    });
  });

  app.post('/api/payments/cubo/webhook', (req: Request, res: Response) => {
    const payload = (req.body || {}) as Record<string, unknown>;
    const eventName = typeof payload.event === 'string' ? payload.event.toLowerCase() : '';
    const dataObj =
      payload.data && typeof payload.data === 'object'
        ? (payload.data as Record<string, unknown>)
        : payload;
    const metadata =
      dataObj.metadata && typeof dataObj.metadata === 'object'
        ? (dataObj.metadata as Record<string, unknown>)
        : payload.metadata && typeof payload.metadata === 'object'
          ? (payload.metadata as Record<string, unknown>)
          : null;
    const statusStr = typeof dataObj.status === 'string' ? dataObj.status.toLowerCase() : '';
    const orderId = metadata && typeof metadata.orderId === 'string' ? metadata.orderId.trim() : '';

    if (
      orderId &&
      /^[a-zA-Z0-9_-]{4,64}$/.test(orderId) &&
      (eventName.includes('succeed') ||
        eventName.includes('paid') ||
        statusStr === 'succeeded' ||
        statusStr === 'paid' ||
        statusStr === 'approved')
    ) {
      confirmedCuboOrders.set(orderId, {
        paidAt: new Date().toISOString(),
        rawStatus: statusStr || eventName || 'paid',
      });
    }

    res.status(200).json({ received: true });
  });

  app.post('/api/payments/cubo/create-link', async (req: Request, res: Response) => {
    const body = (req.body || {}) as CuboCreateLinkBody;
    const cuboApiKey = (process.env.CUBO_API_KEY || '').trim();
    if (cuboApiKey.length <= 5) {
      res.status(503).json({
        configured: false,
        error:
          'Falta configurar CUBO_API_KEY en el panel de Secrets para generar links reales de pago con Cubo.',
      });
      return;
    }

    const tourId = typeof body.tourId === 'string' ? body.tourId.trim() : '';
    const tourTitle = typeof body.tourTitle === 'string' ? body.tourTitle.trim() : '';
    const tourDate = typeof body.tourDate === 'string' ? body.tourDate.trim() : '';
    const guests = typeof body.guests === 'number' ? Math.floor(body.guests) : 0;
    const unitPriceUsd = typeof body.unitPriceUsd === 'number' ? body.unitPriceUsd : 0;
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(tourId) || tourTitle.length < 3 || tourTitle.length > 120) {
      res.status(400).json({ error: 'Datos de la ruta turística inválidos.' });
      return;
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
      res.status(400).json({ error: 'La cantidad de viajeros debe estar entre 1 y 20 personas.' });
      return;
    }
    if (!Number.isFinite(unitPriceUsd) || unitPriceUsd < 1 || unitPriceUsd > 5000) {
      res.status(400).json({ error: 'Tarifa unitaria inválida.' });
      return;
    }
    if (customerName.length < 2 || customerName.length > 100) {
      res.status(400).json({ error: 'Ingresa el nombre completo del titular.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || customerEmail.length > 120) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }
    if (customerPhone.length < 7 || customerPhone.length > 25) {
      res.status(400).json({ error: 'Ingresa un número de teléfono válido.' });
      return;
    }

    const totalUsd = Number((unitPriceUsd * guests).toFixed(2));
    const amountCents = Math.round(totalUsd * 100);
    const paymentReference = `CUBO-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const safeOrigin = resolveSafeOrigin(body.returnBaseUrl, req);

    const cuboPayload: Record<string, unknown> = {
      description: `Igle Turismo - ${tourTitle} (${guests} ${guests === 1 ? 'viajero' : 'viajeros'})`.slice(
        0,
        200,
      ),
      amount: amountCents,
      redirectUri: `${safeOrigin}/?cubo_return=1&ref=${paymentReference}`,
      clientName: customerName,
      clientEmail: customerEmail,
      clientPhone: customerPhone,
      items: [
        {
          name: tourTitle,
          price: unitPriceUsd.toFixed(2),
          quantity: guests,
          url: safeOrigin,
        },
      ],
      metadata: {
        orderId: paymentReference,
        tourId,
        tourDate,
        userId,
      },
    };

    const rawInstallment = Number(process.env.CUBO_MONTHLY_INSTALLMENT_ID);
    if (Number.isInteger(rawInstallment) && rawInstallment > 0) {
      cuboPayload.monthlyInstallmentId = rawInstallment;
    }
    const rawBranch = Number(process.env.CUBO_BRANCH_ID);
    if (Number.isInteger(rawBranch) && rawBranch > 0) {
      cuboPayload.branchId = rawBranch;
    }

    const cuboBaseUrl = (process.env.CUBO_API_URL || 'https://api.cubopago.com').replace(
      /\/+$/,
      '',
    );

    try {
      const cuboResp = await fetch(`${cuboBaseUrl}/api/v1/links/one-use`, {
        method: 'POST',
        headers: {
          'X-API-KEY': cuboApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(cuboPayload),
      });

      const data = (await cuboResp.json().catch(() => ({}))) as {
        link?: string;
        url?: string;
        data?: { link?: string; url?: string };
        message?: string | string[];
        error?: string;
      };

      const generatedLink = data.link || data.url || data.data?.link || data.data?.url || '';
      if (!cuboResp.ok || !generatedLink) {
        const msg = Array.isArray(data.message)
          ? data.message.join(', ')
          : data.message || data.error || 'No se pudo generar el link de pago en Cubo.';
        res.status(502).json({ error: msg });
        return;
      }

      res.status(200).json({
        link: generatedLink,
        paymentReference,
        amountCents,
        totalUsd,
        currency: 'USD',
        paymentChannelLabel: 'Cubo Pago (Link seguro 3DS)',
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Error conectando con Cubo Pago: ${err.message}`
            : 'No fue posible conectar con el servidor de Cubo Pago.',
      });
    }
  });

  app.post('/api/payments/process', (req: Request, res: Response) => {
    const body = (req.body || {}) as PaymentRequestBody;

    const tourId = typeof body.tourId === 'string' ? body.tourId.trim() : '';
    const tourTitle = typeof body.tourTitle === 'string' ? body.tourTitle.trim() : '';
    const guests = typeof body.guests === 'number' ? Math.floor(body.guests) : 0;
    const unitPriceUsd = typeof body.unitPriceUsd === 'number' ? body.unitPriceUsd : 0;
    const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod : '';
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';

    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(tourId) || tourTitle.length < 3 || tourTitle.length > 120) {
      res.status(400).json({ error: 'Datos de la ruta turística inválidos.' });
      return;
    }
    if (!Number.isInteger(guests) || guests < 1 || guests > 20) {
      res.status(400).json({ error: 'La cantidad de viajeros debe estar entre 1 y 20 personas.' });
      return;
    }
    if (!Number.isFinite(unitPriceUsd) || unitPriceUsd < 1 || unitPriceUsd > 5000) {
      res.status(400).json({ error: 'Tarifa unitaria inválida.' });
      return;
    }
    if (customerName.length < 2 || customerName.length > 100) {
      res.status(400).json({ error: 'Ingresa el nombre completo del titular.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || customerEmail.length > 120) {
      res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
      return;
    }
    if (customerPhone.length < 7 || customerPhone.length > 25) {
      res.status(400).json({ error: 'Ingresa un número de teléfono válido.' });
      return;
    }
    if (!['card', 'transfer', 'qr_pago'].includes(paymentMethod)) {
      res.status(400).json({ error: 'Método de pago no soportado.' });
      return;
    }

    let cardLast4 = '';
    let paymentChannelLabel = '';

    if (paymentMethod === 'card') {
      const rawCard = typeof body.cardNumber === 'string' ? body.cardNumber.replace(/\D/g, '') : '';
      const cardExpiry = typeof body.cardExpiry === 'string' ? body.cardExpiry.trim() : '';
      const cardCvv = typeof body.cardCvv === 'string' ? body.cardCvv.replace(/\D/g, '') : '';
      const cardHolder = typeof body.cardHolder === 'string' ? body.cardHolder.trim() : '';

      if (cardHolder.length < 3 || cardHolder.length > 100) {
        res.status(400).json({ error: 'Ingresa el nombre tal como aparece en la tarjeta.' });
        return;
      }
      if (!luhnCheck(rawCard)) {
        res.status(400).json({ error: 'El número de tarjeta no pasó la verificación de seguridad.' });
        return;
      }
      if (!validateExpiry(cardExpiry)) {
        res.status(400).json({ error: 'La fecha de vencimiento (MM/AA) es inválida o está expirada.' });
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvv)) {
        res.status(400).json({ error: 'El código de seguridad CVV debe tener 3 o 4 dígitos.' });
        return;
      }

      cardLast4 = rawCard.slice(-4);
      paymentChannelLabel = `${detectCardBrand(rawCard)} terminada en ${cardLast4}`;
    } else if (paymentMethod === 'transfer') {
      const bank = typeof body.transferBank === 'string' ? body.transferBank.trim() : '';
      const code = typeof body.transferCode === 'string' ? body.transferCode.trim() : '';
      if (bank.length < 3 || bank.length > 60) {
        res.status(400).json({ error: 'Selecciona el banco emisor de la transferencia.' });
        return;
      }
      if (!/^[a-zA-Z0-9-]{4,30}$/.test(code)) {
        res.status(400).json({ error: 'Ingresa el número de comprobante o referencia bancaria.' });
        return;
      }
      paymentChannelLabel = `Transferencia ${bank} (${code})`;
    } else {
      const qrCode = typeof body.qrConfirmationCode === 'string' ? body.qrConfirmationCode.trim() : '';
      if (!/^[a-zA-Z0-9-]{4,30}$/.test(qrCode)) {
        res.status(400).json({ error: 'Ingresa el código de confirmación generado al escanear el QR.' });
        return;
      }
      paymentChannelLabel = `Pago QR Digital (${qrCode})`;
    }

    const totalUsd = Number((unitPriceUsd * guests).toFixed(2));
    const paymentReference = `IGLE-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

    res.status(200).json({
      authorized: true,
      paymentReference,
      paymentMethod,
      cardLast4,
      paymentChannelLabel,
      totalUsd,
      currency: 'USD',
      authorizedAt: new Date().toISOString(),
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('/{*splat}', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Igle Turismo server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
