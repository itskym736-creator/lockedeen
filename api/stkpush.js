export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { phone, amount } = req.body;

    // Normalize Kenyan phone format: 07XXXXXXXX or +2547XXXXXXXX -> 2547XXXXXXXX
    let cleanPhone = String(phone || '').replace(/\s+/g, '').replace(/^\+/, '');
    if (cleanPhone.startsWith('0')) {
      cleanPhone = '254' + cleanPhone.slice(1);
    }

    const wholeAmount = Math.round(Number(amount));
    if (!/^254(7|1)\d{8}$/.test(cleanPhone) || wholeAmount < 1) {
      return res.status(400).json({ error: 'Enter a valid Kenyan phone number and amount (KES 1+).' });
    }

    const consumerKey = process.env.MPESA_CONSUMER_KEY;
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET;
    const shortcode = process.env.MPESA_SHORTCODE;
    const passkey = process.env.MPESA_PASSKEY;
    const callbackUrl = process.env.MPESA_CALLBACK_URL;

    // 1. Get OAuth Access Token from Daraja Sandbox
    const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const tokenRes = await fetch(
      'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials',
      { headers: { Authorization: `Basic ${auth}` } }
    );
    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      return res.status(502).json({ error: 'Failed to authenticate with Daraja.' });
    }

    // 2. Build Timestamp (YYYYMMDDHHmmss in EAT / UTC+3) and Base64 Password
    const now = new Date(Date.now() + 3 * 60 * 60 * 1000);
    const timestamp = now.toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');

    // 3. Send STK Push Request
    const stkRes = await fetch(
      'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: shortcode,
          Password: password,
          Timestamp: timestamp,
          TransactionType: 'CustomerPayBillOnline',
          Amount: wholeAmount,
          PartyA: cleanPhone,
          PartyB: shortcode,
          PhoneNumber: cleanPhone,
          CallBackURL: callbackUrl,
          AccountReference: 'Donation',
          TransactionDesc: 'Website Donation',
        }),
      }
    );

    const stkData = await stkRes.json();
    return res.status(stkRes.ok ? 200 : 400).json(stkData);
  } catch (err) {
    return res.status(500).json({ error: 'Server error initiating STK push.' });
  }
}
