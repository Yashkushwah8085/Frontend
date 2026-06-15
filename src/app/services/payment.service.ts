import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface OrderResponse {
  success: boolean;
  message: string;
  order: {
    id: string;
    entity: string;
    amount: number;
    amount_paid: number;
    amount_due: number;
    currency: string;
    receipt: string;
    status: string;
    attempts: number;
    notes: any;
    created_at: number;
    isMock: boolean;
    key_id: string;
  };
}

export interface VerificationResponse {
  success: boolean;
  message: string;
  error?: string;
  payment?: any;
}

export interface HealthResponse {
  status: string;
  mode: 'mock' | 'live/test';
  razorpayKeyId: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class PaymentService {
  private http = inject(HttpClient);
  private apiUrl = 'http://localhost:5000/api';

  getHealth(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.apiUrl}/health`);
  }

  createOrder(amount: number, currency: string = 'INR'): Observable<OrderResponse> {
    return this.http.post<OrderResponse>(`${this.apiUrl}/payment/order`, {
      amount,
      currency
    });
  }

  verifyPayment(verificationData: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature?: string;
  }): Observable<VerificationResponse> {
    return this.http.post<VerificationResponse>(`${this.apiUrl}/payment/verify`, verificationData);
  }
}
