export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const callback = req.body?.Body?.stkCallback;
  console.log('M-Pesa Callback Payload:', JSON.stringify(callback, null, 2));

  if (callback?.ResultCode === 0) {
    console.log('Donation confirmed:', callback.CheckoutRequestID);
  } else {
    console.log('Donation failed or cancelled:', callback?.ResultDesc);
  }

  return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
}
