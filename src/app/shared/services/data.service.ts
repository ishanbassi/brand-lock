export interface RestResponse<T = any> {
    message: string;
    status: boolean;
    data: any;
  }
  
import { HttpClient, HttpErrorResponse, HttpResponse } from "@angular/common/http";
import { Injectable, inject } from "@angular/core";
import { LeadAcquisitionService } from "./lead-acquisition.service";
import { environment } from "../../../environments/environment";
import { catchError, map, Observable } from "rxjs";
import { CreateOrder } from "../../../models/create-order-request.model";
import { CreateOrderResponse } from "../../../models/create-order-response.model";
import { TrademarkOrderSummary } from "../../../models/trademark-order-summary.model";
import { RazorPayOrderResponse, RazorPaySignatureVerificationDTO } from "../../../models/razorpay-order-response.model";
import { ILead } from "../../../models/lead.model";
import { Account } from "../../../models/account.model";
import { JwtToken } from "../../../models/jwt.token";
import { IUserProfile } from "../../../models/user-profile.model";
import { DashboardStats, StatsDTO } from "../../../models/dashboard-stats.model";
import { ResetPassword } from "./reset.password";
import { ITrademark } from "../../../models/trademark.model";
import { TrademarkStats } from "../../../models/trademark-stats.dto";

@Injectable({
    providedIn: 'root'
  })
  export class DataService {
  private readonly acquisition = inject(LeadAcquisitionService);
  
    
  
    
  constructor(private http: HttpClient) {   
    }

    getRecords(path: string): Observable<any> {
        return this.http
          .get(environment.BaseApiUrl + path, { headers: environment.AppHeaders , observe: 'response' })
          .pipe(catchError(this.handleError));
      }
    
      saveRecord(path: string, resource: any): Observable<any> {
        return this.http
          .post(environment.BaseApiUrl + path, resource, { headers: environment.AppHeaders, observe: 'response' })
          .pipe(catchError(this.handleError));
      }
    
      updateRecord(path: string, resource: any): Observable<any> {
        return this.http
          .put(environment.BaseApiUrl + path, resource, { headers: environment.AppHeaders })
          .pipe(catchError(this.handleError));
      }
    
      partialUpdateRecord(path: string, resource: any): Observable<any> {
        return this.http
          .patch(environment.BaseApiUrl + path, resource, { headers: environment.AppHeaders })
          .pipe(catchError(this.handleError));
      }
    
      removeRecord(path: string): Observable<any> {
        return this.http
          .delete(environment.BaseApiUrl + path, { headers: environment.AppHeaders })
          .pipe(catchError(this.handleError));
      }
    
    
      protected handleError(error: HttpErrorResponse): Promise<any> {
        if (error.status === 404) {
          return Promise.reject({ "message": error.message });
        }
        return Promise.reject(error.error);
      }
    
      public catchRestResponseError<T>(rawResponse$: Observable<RestResponse<T>>): Observable<RestResponse<T>> {
        return rawResponse$.pipe(
          map((rawResponse: RestResponse) => {
            if (!rawResponse.status) {
              throw new Error(rawResponse.message);
            }
            return rawResponse;
          })
        )
      }

      createOrder(data:CreateOrder):Observable<HttpResponse<CreateOrderResponse>> {
      return this.saveRecord('api/razor-pay/payments/create-order', data);
    }

    findByOrderId(orderId: string):Observable<HttpResponse<TrademarkOrderSummary>> {
      return this.getRecords(`api/razor-pay/payments/order-id/${orderId}`)      
      }

      verifySignature(response: RazorPaySignatureVerificationDTO) {
        return this.saveRecord('api/razor-pay/payments/verify-signature', response)

      }
    
    register(account: Account): Observable<HttpResponse<IUserProfile>> {
      return this.saveRecord('api/portal/register', account);  
    }

    login(data: any): Observable<HttpResponse<JwtToken>> {
      return this.saveRecord('api/authenticate', data);
    }

    loginAgentWithGoogle(credential: string): Observable<HttpResponse<JwtToken>> {
      return this.saveRecord('api/agent-portal/auth/google', { credential, acquisition: this.acquisition.forAgentSignup() });
    }

    getCurrentUser():Observable<HttpResponse<IUserProfile>>{
      return this.getRecords("api/current-user");
    }

    getDashboardStats():Observable<HttpResponse<DashboardStats>>{
      return this.getRecords("api/portal/dashboard/stats");
    }

    /**
     * The applicant confirming they've recorded their one-time eMudhra eSign video.
     * eMudhra verifies asynchronously with no callback to us, so this only moves the
     * profile to VIDEO_SUBMITTED and surfaces it to an admin to confirm.
     */
    reportEsignVideoSubmitted(esignSignerId?: string):Observable<HttpResponse<{ signerIdStatus: string }>>{
      return this.saveRecord("api/portal/esign/video-submitted", { esignSignerId: esignSignerId ?? null });
    }

    
    forgotPassword(data: any) {
      return this.saveRecord('api/portal/account/reset-password/init', data);
    }

    
    resetPassword(data: any): Observable<any> {
      return this.saveRecord('api/account/reset-password/finish', data);
    }

    getTrademarkForCurrentUser(withDocuments:boolean=false):Observable<HttpResponse<ITrademark[]>> {
      return this.getRecords(`api/trademarks/current-user?documents=${withDocuments}`)
    }

    submitOtp(data: { phoneNumber: string; otp: string; }) {
      return this.saveRecord('api/otp/submit',data)
    }

    getTrademarkDailyStats():Observable<HttpResponse<TrademarkStats>>{
      return this.getRecords("api/trademarks/daily-stats");
    }
  
}  
