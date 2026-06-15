import { Component, OnInit, signal, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { PaymentService, OrderResponse } from './services/payment.service';

@Component({
  selector: 'app-root',
  imports: [FormsModule, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  private paymentService = inject(PaymentService);

  // Form Signals
  name = signal('');
  email = signal('');
  phone = signal('');
  amount = signal<number>(499);
  currency = signal('INR');

  // App State Signals
  loading = signal(false);
  backendStatus = signal<{ status: string; mode: 'mock' | 'live/test'; razorpayKeyId: string | null } | null>(null);
  
  // Payment Flow Signals
  paymentStatus = signal<'idle' | 'processing' | 'success' | 'failed' | 'dismissed'>('idle');
  currentOrderId = signal('');
  currentOrderData = signal<any>(null);
  paymentDetails = signal<any>(null);

  // Mock Modal Signals
  showMockModal = signal(false);
  activeMockMethod = signal<'card' | 'upi' | 'netbanking'>('card');
  mockCardNumber = signal('4321 8765 9012 3456');
  mockCardExpiry = signal('12/29');
  mockCardCvv = signal('123');
  mockCardName = signal('John Doe');
  mockUpiId = signal('john@okaxis');
  mockBank = signal('sbi');

  ngOnInit() {
    this.checkBackendStatus();
  }

  checkBackendStatus() {
    this.paymentService.getHealth().subscribe({
      next: (status) => {
        this.backendStatus.set({
          status: status.status,
          mode: status.mode,
          razorpayKeyId: status.razorpayKeyId
        });
      },
      error: (err) => {
        console.error('Backend is offline or unreachable.', err);
        // Default to mock mode offline
        this.backendStatus.set({
          status: 'offline',
          mode: 'mock',
          razorpayKeyId: null
        });
      }
    });
  }

  onSubmitPayment() {
    if (!this.name() || !this.email() || !this.phone() || !this.amount()) {
      alert('Please fill in all the details.');
      return;
    }

    if (this.amount() <= 0) {
      alert('Amount must be greater than 0.');
      return;
    }

    this.loading.set(true);
    this.paymentStatus.set('processing');

    this.paymentService.createOrder(this.amount(), this.currency()).subscribe({
      next: (response) => {
        this.loading.set(false);
        if (response.success && response.order) {
          this.currentOrderId.set(response.order.id);
          this.currentOrderData.set(response.order);

          if (response.order.isMock) {
            // Open Mock Modal
            this.showMockModal.set(true);
          } else {
            // Open Real Razorpay Gateway
            this.launchRazorpay(response.order);
          }
        } else {
          this.paymentStatus.set('failed');
          this.paymentDetails.set({ error: 'Failed to create order from server' });
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.paymentStatus.set('failed');
        this.paymentDetails.set({ 
          error: err.error?.error || 'Server connection error. Please make sure the backend server is running.' 
        });
      }
    });
  }

  // Real Razorpay SDK integration
  launchRazorpay(order: any) {
    const options: any = {
      key: order.key_id,
      amount: order.amount,
      currency: order.currency,
      name: 'Premium Checkout',
      description: 'Razorpay Payment Integration Demo',
      order_id: order.id,
      image: 'https://cdn.pixabay.com/photo/2017/01/31/22/32/express-2027786_1280.png',
      handler: (response: any) => {
        this.loading.set(true);
        // Call backend signature verification
        this.paymentService.verifyPayment({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature
        }).subscribe({
          next: (res) => {
            this.loading.set(false);
            if (res.success) {
              this.paymentStatus.set('success');
              this.paymentDetails.set({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                amount: this.amount(),
                currency: this.currency(),
                date: new Date(),
                method: 'Razorpay Gateway',
                customerName: this.name(),
                customerEmail: this.email()
              });
            } else {
              this.paymentStatus.set('failed');
              this.paymentDetails.set({ error: res.error || 'Signature verification failed' });
            }
          },
          error: (err) => {
            this.loading.set(false);
            this.paymentStatus.set('failed');
            this.paymentDetails.set({ error: err.error?.error || 'Verification API call failed' });
          }
        });
      },
      prefill: {
        name: this.name(),
        email: this.email(),
        contact: this.phone()
      },
      notes: {
        address: 'Razorpay Corporate Office'
      },
      theme: {
        color: '#6366F1' // Indigo-600
      },
      modal: {
        ondismiss: () => {
          this.loading.set(false);
          this.paymentStatus.set('dismissed');
        }
      }
    };

    try {
      const rzp = new (window as any).Razorpay(options);
      
      rzp.on('payment.failed', (response: any) => {
        this.paymentStatus.set('failed');
        this.paymentDetails.set({
          error: response.error.description,
          orderId: response.error.metadata.order_id,
          paymentId: response.error.metadata.payment_id
        });
      });

      rzp.open();
    } catch (error) {
      console.error('Failed to open Razorpay SDK', error);
      // Fallback to Mock modal if SDK fails (e.g. adblocker, network issues)
      alert('Razorpay SDK failed to open. Falling back to Mock Payment simulation.');
      this.showMockModal.set(true);
    }
  }

  // Mock Payment Simulator functions
  simulateMockPayment(success: boolean) {
    this.showMockModal.set(false);
    
    if (!success) {
      this.paymentStatus.set('failed');
      this.paymentDetails.set({
        error: 'Payment failed/declined by user simulation.',
        orderId: this.currentOrderId(),
        paymentId: 'pay_mock_failed'
      });
      return;
    }

    // Generate simulated details
    const mockPaymentId = `pay_mock_${Math.random().toString(36).substring(2, 12)}`;
    
    this.loading.set(true);
    this.paymentService.verifyPayment({
      razorpay_order_id: this.currentOrderId(),
      razorpay_payment_id: mockPaymentId
    }).subscribe({
      next: (res) => {
        this.loading.set(false);
        if (res.success) {
          this.paymentStatus.set('success');
          this.paymentDetails.set({
            orderId: this.currentOrderId(),
            paymentId: mockPaymentId,
            amount: this.amount(),
            currency: this.currency(),
            date: new Date(),
            method: this.activeMockMethod().toUpperCase() + ' (Mock)',
            customerName: this.name(),
            customerEmail: this.email()
          });
        } else {
          this.paymentStatus.set('failed');
          this.paymentDetails.set({ error: res.error || 'Mock signature verification failed' });
        }
      },
      error: (err) => {
        this.loading.set(false);
        this.paymentStatus.set('failed');
        this.paymentDetails.set({ error: err.error?.error || 'Verification API call failed' });
      }
    });
  }

  resetCheckout() {
    this.paymentStatus.set('idle');
    this.paymentDetails.set(null);
    this.currentOrderId.set('');
    this.currentOrderData.set(null);
  }

  getBankName(code: string): string {
    switch (code) {
      case 'sbi': return 'State Bank of India';
      case 'hdfc': return 'HDFC Bank';
      case 'icici': return 'ICICI Bank';
      case 'axis': return 'Axis Bank';
      default: return 'Other Bank';
    }
  }
}
