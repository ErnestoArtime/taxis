import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CashPaymentProvider,
  TransferPaymentProvider,
  type PaymentInput,
  type PaymentMethod,
  type PaymentProvider,
  type PaymentResult,
  type PaymentStatus,
} from './payments';

export class OperatorCollectPaymentProvider implements PaymentProvider {
  constructor(private readonly supabase: SupabaseClient) {}

  async createPayment(input: PaymentInput): Promise<PaymentResult> {
    const { data, error } = await this.supabase.rpc('record_payment', {
      p_tenant_id: input.tenantId,
      p_ride_request_id: input.rideRequestId,
      p_amount: input.amount,
      p_currency: input.currency,
      p_method: 'operator_collect',
      p_customer_id: input.customerId,
      p_status: 'pending',
    });

    if (error) {
      return { success: false, status: 'failed', error: error.message };
    }

    const providerReference =
      (data as { id?: string } | null)?.id ??
      `op-collect-${input.rideRequestId}-${Date.now()}`;

    return { success: true, status: 'pending', providerReference };
  }

  async verifyPayment(reference: string): Promise<PaymentStatus> {
    const { data, error } = await this.supabase
      .from('payments')
      .select('status')
      .eq('id', reference)
      .single();

    if (error || !data) return 'failed';
    return (data as { status: string }).status as PaymentStatus;
  }

  async refundPayment(reference: string): Promise<PaymentResult> {
    const { error } = await this.supabase
      .from('payments')
      .update({ status: 'refunded', updated_at: new Date().toISOString() })
      .eq('id', reference);

    if (error) {
      return { success: false, status: 'failed', error: error.message };
    }

    return {
      success: true,
      status: 'refunded',
      providerReference: `refund-${reference}`,
    };
  }
}

export class PaymentService {
  private readonly providers = new Map<PaymentMethod, PaymentProvider>();

  constructor(supabase?: SupabaseClient) {
    this.register('cash', new CashPaymentProvider());
    this.register('transfer', new TransferPaymentProvider());
    if (supabase) {
      this.register('operator_collect', new OperatorCollectPaymentProvider(supabase));
    }
  }

  register(method: PaymentMethod, provider: PaymentProvider): void {
    this.providers.set(method, provider);
  }

  async processPayment(
    input: PaymentInput,
    method: PaymentMethod,
  ): Promise<PaymentResult> {
    const provider = this.providers.get(method);
    if (!provider) {
      return {
        success: false,
        status: 'failed',
        error: `No payment provider registered for method: ${method}`,
      };
    }
    return provider.createPayment(input);
  }
}
