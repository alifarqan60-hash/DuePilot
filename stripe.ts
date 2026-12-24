export type StripeSession = { id: string; url: string | null; status: string; payment_status: string; amount_total: number | null; currency: string | null };
export type CheckoutInput = { invoiceId: string; number: string; amount: number; currency: string; email: string };
export type StripeGateway = {
  configured: boolean;
  create: (input: CheckoutInput) => Promise<StripeSession>;
  retrieve: (id: string) => Promise<StripeSession>;
  expire: (id: string) => Promise<StripeSession>;
};
export const checkoutCurrencies = ['USD','EUR','GBP','CAD','AUD'];
export function stripeGateway(): StripeGateway {
  const key=process.env.STRIPE_SECRET_KEY;
  const base=process.env.DUEPILOT_PUBLIC_URL || 'http://localhost:3000';
  async function request(path: string, method: string, params?: URLSearchParams): Promise<StripeSession> {
    if (!key) throw Error('Stripe is not configured');
    const res=await fetch('https://api.stripe.com/v1/checkout/sessions'+path,{
      method, headers:{Authorization:'Bearer '+key,...(params?{'Content-Type':'application/x-www-form-urlencoded'}:{})},
      body:params?.toString(), signal:AbortSignal.timeout(15000)
    });
    if (!res.ok) throw Error('Stripe could not complete the request. Check your Stripe dashboard before retrying.');
    return await res.json() as StripeSession;
  }
  return {
    configured:!!key,
    create: async i => {
      const p=new URLSearchParams({
        mode:'payment',success_url:base+'/?checkout=complete',cancel_url:base+'/?checkout=cancelled',
        'line_items[0][price_data][currency]':i.currency.toLowerCase(),
        'line_items[0][price_data][unit_amount]':String(i.amount),
        'line_items[0][price_data][product_data][name]':'Invoice '+i.number,
        'line_items[0][quantity]':'1',client_reference_id:i.invoiceId
      });
      if (i.email) p.set('customer_email',i.email);
      return request('','POST',p);
    },
    retrieve: id=>request('/'+encodeURIComponent(id),'GET'),
    expire: id=>request('/'+encodeURIComponent(id)+'/expire','POST')
  };
}
