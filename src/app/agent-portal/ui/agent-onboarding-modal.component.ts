import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, finalize, forkJoin, of, switchMap, takeUntil } from 'rxjs';
import { AgentHomeDirectoryEntry, AgentHomePortfolioPreview, AgentRegistration } from '../../../models/agent.model';
import { SubscriptionPlan, plansForPortfolio } from '../../../models/billing.model';
import { AuthService } from '../../../models/auth.services';
import { Login } from '../../../models/login';
import { LoadingService } from '../../common/loading.service';
import { AgentDataService } from '../../shared/services/agent-data.service';
import { BillingService } from '../../shared/services/billing.service';
import { DataService } from '../../shared/services/data.service';
import { GoogleSignInService } from '../../shared/services/google-sign-in.service';
import { LocalStorageService } from '../../shared/services/local-storage.service';
import { ScriptLoaderService } from '../../shared/services/script-loader.service';
import { WindowRefService } from '../../shared/services/window-ref.service';
import { ReCaptchaV3Service } from 'ng-recaptcha-2';
import { ToastrService } from 'ngx-toastr';
import { isValidAgentPhoneNumber } from './agent-phone-number';

@Component({
  selector: 'app-agent-onboarding-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div *ngIf="open" class="agent-onboarding-modal" role="presentation" (click)="requestClose()" (keydown.escape)="requestClose()">
      <section class="agent-onboarding-dialog" [class.wide]="stage() !== 'account'" role="dialog" aria-modal="true" aria-labelledby="agent-onboarding-title" (click)="$event.stopPropagation()">
        <button type="button" class="close" aria-label="Close onboarding" (click)="requestClose()" [disabled]="submitting()"><span class="material-symbols-outlined">close</span></button>
        <ng-container [ngSwitch]="stage()">
          <div *ngSwitchCase="'account'" class="content">
            <header class="heading"><span class="emblem material-symbols-outlined">balance</span><ng-container *ngIf="mode() === 'sign-up'; else signInTitle"><ng-container *ngIf="preview; else generalTitle"><span class="sync"><span class="material-symbols-outlined">bolt</span>Portfolio selected and ready to connect</span><h2 id="agent-onboarding-title">Create your account</h2><p>After sign-up, we’ll link {{ preview.totalMarks | number }} marks from {{ preview.displayName }} automatically.</p></ng-container><ng-template #generalTitle><h2 id="agent-onboarding-title">Create your account</h2><p>Set up your practice workspace now, then add your trademark portfolio when you’re ready.</p></ng-template></ng-container><ng-template #signInTitle><h2 id="agent-onboarding-title">Sign in to continue</h2><p>Access your trademark portfolio, alerts, and practice workspace.</p></ng-template></header>
            <div *ngIf="googleSignIn.configured" class="google"><div #googleButton></div><span>or continue with email</span></div>
            <form *ngIf="mode() === 'sign-up'; else signInForm" class="form" (ngSubmit)="submitRegistration()" novalidate>
              <label>Your name <span class="field"><span class="material-symbols-outlined">person</span><input name="name" [(ngModel)]="formData.firstName" autocomplete="name" placeholder="e.g. Adv. Ishan Bassi" [disabled]="submitting()" /></span></label>
              <label>Email address <span class="field"><span class="material-symbols-outlined">mail</span><input name="email" type="email" [(ngModel)]="formData.email" autocomplete="email" placeholder="you@firm.com" [disabled]="submitting()" /></span></label>
              <label>Mobile number (optional) <span class="field"><span class="material-symbols-outlined">phone</span><input name="phoneNumber" type="tel" inputmode="tel" maxlength="20" [(ngModel)]="formData.phoneNumber" autocomplete="tel" placeholder="+91 98765 43210" [disabled]="submitting()" /></span></label>
              <label>Password <span class="field"><span class="material-symbols-outlined">lock</span><input name="password" [type]="passwordVisible ? 'text' : 'password'" [(ngModel)]="formData.password" autocomplete="new-password" placeholder="At least 6 characters" [disabled]="submitting()" /><button type="button" (click)="passwordVisible = !passwordVisible" [disabled]="submitting()"><span class="material-symbols-outlined">{{ passwordVisible ? 'visibility_off' : 'visibility' }}</span></button></span></label>
              <p *ngIf="error()" class="error" role="alert">{{ error() }}</p><button class="primary" type="submit" [disabled]="submitting()">{{ submitting() ? 'Setting up your workspace…' : 'Create account and continue' }} <span class="material-symbols-outlined">{{ submitting() ? 'progress_activity' : 'arrow_forward' }}</span></button>
            </form>
            <ng-template #signInForm><form class="form" (ngSubmit)="submitSignIn()" novalidate><label>Email address <span class="field"><span class="material-symbols-outlined">mail</span><input name="signInEmail" type="email" [(ngModel)]="signInData.username" autocomplete="email" placeholder="you@firm.com" [disabled]="submitting()" /></span></label><label>Password <span class="field"><span class="material-symbols-outlined">lock</span><input name="signInPassword" [type]="signInPasswordVisible ? 'text' : 'password'" [(ngModel)]="signInData.password" autocomplete="current-password" placeholder="Your password" [disabled]="submitting()" /><button type="button" (click)="signInPasswordVisible = !signInPasswordVisible" [disabled]="submitting()"><span class="material-symbols-outlined">{{ signInPasswordVisible ? 'visibility_off' : 'visibility' }}</span></button></span></label><p *ngIf="error()" class="error" role="alert">{{ error() }}</p><button class="primary" type="submit" [disabled]="submitting()">{{ submitting() ? 'Signing you in…' : 'Sign in' }} <span class="material-symbols-outlined">arrow_forward</span></button></form></ng-template>
            <p class="switch" *ngIf="mode() === 'sign-up'; else newAccount">Already have an account? <button type="button" (click)="showSignIn()">Sign in</button></p><ng-template #newAccount><p class="switch">New to the portal? <button type="button" (click)="showSignUp()">Create an account</button></p></ng-template>
          </div>
          <div *ngSwitchCase="'portfolio'" class="step portfolio-step">
            <header class="portfolio-header">
              <div class="portfolio-progress">
                <span class="step-label"><span class="material-symbols-outlined">sync</span> Step 2 of 3 · Import &amp; sync portfolio</span>
                <ol class="stepper" aria-label="Onboarding progress">
                  <li class="complete"><span class="material-symbols-outlined">check</span><span>Account</span></li>
                  <li class="active"><b>2</b><span>Import marks</span></li>
                  <li><b>3</b><span>Select plan</span></li>
                </ol>
              </div>
            </header>
            <div class="portfolio-intro"><h2>Connect your trademark portfolio</h2><p>Choose how you’d like to import your marks. We’ll guide you through the next step for the option you select.</p></div>
            <div class="methods import-methods" role="radiogroup" aria-label="Portfolio import method">
              <section class="method-card registry-card" [class.selected]="portfolioMethod() === 'registry'" (click)="portfolioMethod.set('registry')">
                <span class="method-badge"><span class="material-symbols-outlined">bolt</span> Recommended · registry sync</span>
                <span class="method-heading"><span class="method-icon material-symbols-outlined">policy</span><span><strong>Find marks in the registry</strong><small><span class="status-dot"></span> Official register search</small></span><span class="radio-indicator" aria-hidden="true"></span></span>
                <p class="method-copy">Search by firm or agent name, then select every matching variation you manage.</p>
                <div class="registry-search" (click)="$event.stopPropagation()">
                  <span class="material-symbols-outlined" aria-hidden="true">manage_search</span>
                  <input type="search" [ngModel]="registryQuery" (ngModelChange)="onRegistryQueryChange($event)" (keydown.enter)="searchRegistry()" placeholder="Search agent or firm name" autocomplete="off" aria-autocomplete="list" [attr.aria-expanded]="registrySuggestions().length > 0" aria-label="Search the official registry" />
                  <button type="button" class="registry-search-button" (click)="searchRegistry()" [disabled]="registrySearching()" aria-label="Search registry"><span class="material-symbols-outlined">{{ registrySearching() ? 'progress_activity' : 'search' }}</span></button>
                  <div class="registry-suggestion-list" *ngIf="registrySuggestions().length" role="listbox" aria-label="Matching registry agents">
                    <button type="button" *ngFor="let agent of registrySuggestions()" [class.selected]="isRegistryAgentSelected(agent)" [attr.aria-selected]="isRegistryAgentSelected(agent)" (click)="toggleRegistryAgent(agent)">
                      <span><strong>{{ agent.displayName }}</strong><small>{{ agent.markCount | number }} registry marks</small></span><span class="material-symbols-outlined">{{ isRegistryAgentSelected(agent) ? 'check_box' : 'check_box_outline_blank' }}</span>
                    </button>
                    <div class="registry-suggestion-action" *ngIf="registrySelections().length"><span>{{ registrySelections().length }} name {{ registrySelections().length === 1 ? 'variation' : 'variations' }} selected</span><button type="button" (click)="confirmRegistrySelection()">Continue</button></div>
                  </div>
                </div>
                <p class="registry-search-error" *ngIf="registrySearchError()" role="alert">{{ registrySearchError() }}</p>
                <div class="registry-selected" *ngIf="registrySelections().length; else registryPreview">
                  <span class="material-symbols-outlined" aria-hidden="true">layers</span><span><strong>{{ registryClaimCount() }} name {{ registryClaimCount() === 1 ? 'variation' : 'variations' }} selected</strong><small>{{ registrySelectedTrademarkCount() | number }} potential trademarks found</small></span><span class="summary-state"><span class="material-symbols-outlined">check_circle</span> Ready</span>
                </div>
                <ng-template #registryPreview><span class="registry-summary" *ngIf="preview; else readyForSearch"><span class="material-symbols-outlined">layers</span><span><strong>{{ preview.totalMarks | number }} marks ready</strong><small>{{ preview.displayName }}</small></span><span class="summary-state"><span class="material-symbols-outlined">check_circle</span> Selected</span></span><ng-template #readyForSearch><span class="registry-summary"><span class="material-symbols-outlined">public</span><span><strong>Official registry search</strong><small>Choose one or more matching names</small></span><span class="summary-state">Public source</span></span></ng-template></ng-template>
              </section>
              <button type="button" class="method-card upload-card" [class.selected]="portfolioMethod() === 'upload'" [attr.aria-checked]="portfolioMethod() === 'upload'" role="radio" (click)="selectPortfolioMethod('upload')">
                <span class="method-badge neutral"><span class="material-symbols-outlined">table_view</span> Custom spreadsheets</span>
                <span class="method-heading"><span class="method-icon material-symbols-outlined">upload_file</span><span><strong>Upload a spreadsheet</strong><small>Excel, CSV, or IP docket export</small></span><span class="radio-indicator" aria-hidden="true"></span></span>
                <span class="method-copy">Bring in an existing workbook. We’ll map your columns and help you review the import before it is added to your portfolio.</span>
                <span class="upload-zone"><span class="upload-icon material-symbols-outlined">cloud_upload</span><span><strong>Choose a spreadsheet</strong><small>Supports .xlsx, .xls, and .csv files</small></span></span>
                <span class="schema-hint">Typical columns: application no., mark, class, filing date, renewal, status</span>
              </button>
            </div>
            <div class="manual-option"><span class="manual-icon material-symbols-outlined">edit_note</span><span><strong>Prefer manual entry or setting up later?</strong><small>You can add individual trademark applications directly from the dashboard.</small></span><button type="button" class="text" (click)="skipPortfolioSetup()">Skip for now</button></div>
            <style>
              .portfolio-progress{padding-right:42px}.stepper{flex:0 0 auto}.stepper li{min-width:0;white-space:nowrap}.stepper li+li:before{flex:0 0 20px}.stepper b,.stepper .material-symbols-outlined{flex:0 0 20px}.registry-card{background:#fff;border:1px solid #e2e7ff;border-radius:14px;box-sizing:border-box;color:#131b2e;cursor:pointer;display:flex;flex-direction:column;gap:14px;min-height:330px;padding:27px 22px 18px;position:relative;text-align:left}.registry-card.selected{background:#f2f3ff;border:2px solid #3525cd;box-shadow:0 10px 24px rgba(53,37,205,.12);padding:26px 21px 17px}.registry-card .method-heading,.registry-card .method-copy{display:flex}.registry-card .method-copy{margin:0}.registry-search{align-items:center;background:#fff;border:1px solid #c7c4d8;border-radius:10px;display:flex;gap:7px;margin-top:auto;padding:4px 5px 4px 10px;position:relative}.registry-search>.material-symbols-outlined{color:#006c4a;font-size:19px;margin:0}.registry-search input{background:transparent;border:0;color:#131b2e;font:600 12px/18px 'Plus Jakarta Sans',sans-serif;min-width:0;outline:0;padding:8px 0;width:100%}.registry-search input::placeholder{color:#777587}.registry-search:focus-within{border-color:#3525cd;box-shadow:0 0 0 3px rgba(79,70,229,.15)}.registry-search-button{align-items:center;background:#3525cd!important;border:0!important;border-radius:7px!important;color:#fff!important;display:inline-flex;height:30px!important;justify-content:center;min-height:30px!important;padding:0!important;width:30px}.registry-search-button .material-symbols-outlined{color:inherit!important;font-size:17px!important;margin:0!important}.registry-suggestion-list{background:#fff;border:1px solid #c7c4d8;border-radius:10px;box-shadow:0 12px 24px rgba(19,27,46,.16);left:0;max-height:190px;overflow:auto;padding:4px;position:absolute;right:0;top:calc(100% + 5px);z-index:4}.registry-suggestion-list button{align-items:center;background:transparent;border:0;border-radius:7px;color:#131b2e;display:flex;gap:8px;justify-content:space-between;min-height:0;padding:8px;text-align:left;width:100%}.registry-suggestion-list button:hover,.registry-suggestion-list button.selected{background:#e2dfff}.registry-suggestion-list strong{font:700 11px/15px 'Plus Jakarta Sans',sans-serif}.registry-suggestion-list small{color:#57566a;font:400 10px/14px 'Plus Jakarta Sans',sans-serif;margin:1px 0 0}.registry-suggestion-list .material-symbols-outlined{color:#3525cd;font-size:18px;margin:0}.registry-suggestion-action{align-items:center;background:#f2f3ff;border-top:1px solid #d9d8e7;display:flex;font:600 10px/14px 'Plus Jakarta Sans',sans-serif;gap:8px;justify-content:space-between;margin:4px -4px -4px;padding:8px 9px;position:sticky;bottom:-4px}.registry-suggestion-action button{background:#3525cd;border:0;border-radius:7px;color:#fff;cursor:pointer;font:700 11px/1 'Plus Jakarta Sans',sans-serif;padding:8px 10px;width:auto}.registry-suggestion-action button:hover{background:#2619aa}.registry-search-error{color:#b3261e;font:600 10px/14px 'Plus Jakarta Sans',sans-serif;margin:-7px 0 0}.registry-selected{align-items:center;background:#fff;border:1px solid #e2e7ff;border-radius:10px;display:flex;gap:8px;padding:10px}.registry-selected>.material-symbols-outlined{color:#006c4a;font-size:20px;margin:0}.registry-selected>span:nth-child(2){display:grid;gap:1px;min-width:0}.registry-selected strong{font:700 11px/15px 'Plus Jakarta Sans',sans-serif}.registry-selected small{color:#777587;font:400 10px/14px 'Plus Jakarta Sans',sans-serif;margin:0}.registry-selected .summary-state{margin-left:auto}@media(max-width:700px){.portfolio-progress{padding-right:32px}.registry-card{min-height:0}.stepper{gap:7px}.stepper li+li:before{width:12px}} 
            </style>
            <style>
              .stepper .material-symbols-outlined{font-family:'Material Symbols Outlined'!important;font-size:13px!important;font-weight:normal!important;font-variation-settings:'FILL' 0,'wght' 500,'GRAD' 0,'opsz' 20;line-height:20px!important}
              .import-methods .method-icon,.import-methods .upload-icon{align-items:center;display:inline-flex!important;justify-content:center;margin:0!important}
              .import-methods .method-icon{flex:0 0 40px}
            </style>
            <footer class="portfolio-footer"><button type="button" class="text" (click)="skipPortfolioSetup()">Skip portfolio setup</button><button type="button" class="primary" (click)="continuePortfolioSetup()" [disabled]="submitting()">{{ submitting() ? 'Connecting portfolio…' : 'View plans' }} <span class="material-symbols-outlined">arrow_forward</span></button></footer>
          </div>
          <div *ngSwitchCase="'trial'" class="step trial-step">
            <span class="step-label">Step 3 of 3 · Start your trial</span>
            <h2>Your workspace is ready</h2>
            <p>Choose a plan for your portfolio and try it for 14 days.</p>
            <div class="billing" role="group" aria-label="Billing interval">
              <button type="button" [class.selected]="trialBilling() === 'annual'" (click)="trialBilling.set('annual')">Annual <span *ngIf="trialAnnualSavingPercent()">save {{ trialAnnualSavingPercent() }}%</span></button>
              <button type="button" [class.selected]="trialBilling() === 'monthly'" (click)="trialBilling.set('monthly')">Monthly</button>
            </div>
            <fieldset *ngIf="availableTrialPlans().length > 1" class="trial-plan-picker">
              <legend>Portfolio capacity</legend>
              <div class="trial-plan-grid">
                <label *ngFor="let option of availableTrialPlans()" class="trial-plan-card"
                  [class.trial-plan-card--selected]="trialPlan()?.code === option.code">
                  <input type="radio" name="trial-plan" [checked]="trialPlan()?.code === option.code"
                    (change)="preferredTrialCapacity.set(option.entitlements?.PORTFOLIO_SIZE?.limit ?? null)" />
                  <span class="trial-plan-card__name">{{ option.name }}</span>
                  <span class="trial-plan-card__capacity">{{ option.entitlements?.PORTFOLIO_SIZE?.limit == null ? 'Unlimited trademarks' : 'Up to ' + (option.entitlements?.PORTFOLIO_SIZE?.limit | number) + ' trademarks' }}</span>
                  <span class="trial-plan-card__price">{{ rupees(option.monthlyEquivalentPaise) }} <small>/ month</small></span>
                  <span class="trial-plan-card__billing">{{ option.billingInterval === 'ANNUAL' ? 'Billed annually' : 'Billed monthly' }}</span>
                </label>
              </div>
            </fieldset>
            <section *ngIf="trialPlan() as plan" class="trial" aria-labelledby="trial-plan-title">
              <div class="trial-plan-head">
                <div>
                  <div class="trial-plan-name"><strong id="trial-plan-title">{{ plan.name }}</strong><span>14-day trial</span></div>
                  <p>Trademark monitoring, deadline reminders and client reports.</p>
                </div>
                <div class="trial-price" aria-live="polite">
                  <div><strong>{{ trialPlanPriceLabel() }}</strong></div>
                  <small>{{ trialPlanBillingDetail() }}</small>
                </div>
              </div>
              <div class="trial-notice"><span class="material-symbols-outlined" aria-hidden="true">verified_user</span><p>Razorpay will ask you for a ₹5 autopay authorisation. The subscription price is charged after the trial unless you cancel first.</p></div>
              <div class="trial-features">
                <h3>Included in your trial</h3>
                <ul>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>{{ plan.entitlements?.PORTFOLIO_SIZE?.limit == null ? 'Unlimited trademarks' : 'Up to ' + (plan.entitlements?.PORTFOLIO_SIZE?.limit | number) + ' trademarks' }}</strong></li>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>Weekly Trade Marks Journal alerts</strong></li>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>Similar new-filing alerts</strong></li>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>Competitor and agent monitor</strong></li>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>Daily hearing cause lists</strong></li>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>Indian trademark search</strong></li>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>Branded search reports</strong></li>
                  <li><span class="material-symbols-outlined" aria-hidden="true">check_circle</span><strong>Portfolio exports</strong></li>
                </ul>
              </div>
            </section>
            <p class="trial-checkout-error" *ngIf="trialCheckoutError()" role="alert">{{ trialCheckoutError() }}</p>
            <style>
              .trial-plan-picker{border:0;margin:20px 0 0;padding:0;min-width:0}.trial-plan-picker legend{color:#17162d;font:700 14px/20px 'Plus Jakarta Sans',sans-serif;margin-bottom:10px}.trial-plan-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.trial-plan-card{position:relative;display:flex;flex-direction:column;gap:5px;min-width:0;padding:15px;border:1px solid #e2e7ff;border-radius:12px;background:#fff;color:#17162d;cursor:pointer}.trial-plan-card--selected{border:2px solid #3525cd;padding:14px;box-shadow:0 7px 18px rgba(53,37,205,.11)}.trial-plan-card:focus-within{outline:3px solid #aaa5ff;outline-offset:2px}.trial-plan-card input{position:absolute;opacity:0;inline-size:1px;block-size:1px}.trial-plan-card__name{font:720 15px/20px 'Plus Jakarta Sans',sans-serif}.trial-plan-card--selected .trial-plan-card__name{color:#3525cd}.trial-plan-card__capacity,.trial-plan-card__billing{color:#57566a;font:500 11px/16px 'Plus Jakarta Sans',sans-serif}.trial-plan-card__price{margin-top:5px;font:780 19px/24px 'Plus Jakarta Sans',sans-serif}.trial-plan-card__price small{color:#57566a;font:500 11px/16px 'Plus Jakarta Sans',sans-serif}@media(max-width:700px){.trial-plan-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:380px){.trial-plan-grid{grid-template-columns:1fr}}
              .trial-step .trial-plan-head{align-items:flex-start;display:flex;gap:24px;justify-content:space-between}.trial-step .trial-plan-name{align-items:center;display:flex;flex-wrap:wrap;gap:8px}.trial-step .trial-plan-name>strong{font:800 19px/26px 'Plus Jakarta Sans',sans-serif}.trial-step .trial-plan-name>span{background:#3525cd;border-radius:999px;color:#fff;font:700 10px/15px 'Plus Jakarta Sans',sans-serif;padding:4px 8px}.trial-step .trial-plan-head p{color:#57566a;font:400 12px/18px 'Plus Jakarta Sans',sans-serif;margin:5px 0 0;max-width:450px}.trial-step .trial-price{flex:0 0 auto;text-align:right}.trial-step .trial-price>div{align-items:baseline;display:flex;gap:8px;justify-content:flex-end}.trial-step .trial-price s{color:#777587;font:600 12px/18px 'Plus Jakarta Sans',sans-serif}.trial-step .trial-price strong{color:#3525cd;font:800 32px/36px 'Plus Jakarta Sans',sans-serif;letter-spacing:-.03em}.trial-step .trial-price small{color:#57566a;display:block;font:600 10px/15px 'Plus Jakarta Sans',sans-serif;max-width:230px}.trial-step .trial-notice{align-items:flex-start;background:#fff;border-radius:10px;display:flex;gap:9px;margin:20px 0;padding:11px 13px}.trial-step .trial-notice .material-symbols-outlined,.trial-step .trial-features .material-symbols-outlined{color:#006c4a;font-size:19px;flex:0 0 auto;margin:0}.trial-step .trial-notice p{color:#464555;font:400 12px/18px 'Plus Jakarta Sans',sans-serif;margin:0}.trial-step .trial-notice p strong{color:#006c4a;font:700 12px/18px 'Plus Jakarta Sans',sans-serif}.trial-step .trial-features h3{color:#777587;font:700 10px/15px 'Plus Jakarta Sans',sans-serif;letter-spacing:.07em;margin:0 0 11px;text-transform:uppercase}.trial-step .trial-features ul{display:grid;gap:10px 24px;grid-template-columns:repeat(2,minmax(0,1fr));list-style:none;margin:0;padding:0}.trial-step .trial-features li{align-items:flex-start;color:#131b2e;display:flex;font:600 12px/17px 'Plus Jakarta Sans',sans-serif;gap:7px}.trial-step .trial-features li strong{font:600 12px/17px 'Plus Jakarta Sans',sans-serif}@media(max-width:700px){.trial-step .trial-plan-head{flex-direction:column}.trial-step .trial-price{text-align:left}.trial-step .trial-price>div{justify-content:flex-start}.trial-step .trial-features ul{grid-template-columns:1fr}}
            </style>
            <footer><button type="button" class="text" (click)="stage.set('portfolio')">Back to step 2</button><button type="button" class="primary" (click)="startProTrial()" [disabled]="submitting() || trialPlanLoading() || !trialPlan()">{{ submitting() ? 'Opening secure autopay…' : trialPlanLoading() ? 'Loading plan…' : 'Start 14-day trial' }} <span class="material-symbols-outlined">arrow_forward</span></button></footer>
          </div>
        </ng-container>
      </section>
    </div>`,
  styles: [`
    .agent-onboarding-modal{align-items:center;background:rgba(19,27,46,.62);backdrop-filter:blur(10px);display:flex;inset:0;justify-content:center;padding:24px;position:fixed;z-index:1000}.agent-onboarding-dialog{background:#fff;border-radius:18px;box-shadow:0 24px 70px rgba(8,13,31,.35);max-height:calc(100vh - 48px);max-width:540px;overflow:auto;position:relative;width:100%}.agent-onboarding-dialog.wide{max-width:900px}.agent-onboarding-dialog:before{background:linear-gradient(90deg,#3525cd,#4f46e5,#006c4a);content:'';height:5px;inset:0 0 auto;position:absolute}.close{background:transparent;border:0;border-radius:50%;color:#57566a;cursor:pointer;padding:7px;position:absolute;right:16px;top:15px;z-index:1}.close:hover{background:#f2f3ff}.close:focus-visible,.primary:focus-visible,.text:focus-visible,.method-card:focus-visible{outline:3px solid rgba(79,70,229,.35);outline-offset:3px}.content,.step{padding:34px 36px 30px}.heading{margin:0 auto 24px;max-width:390px;text-align:center}.emblem{align-items:center;background:#3525cd;border-radius:10px;color:#fff;display:inline-flex;font-size:22px;height:38px;justify-content:center;width:38px}.sync,.step-label{background:#85f8c4;border-radius:999px;color:#005137;display:inline-flex;font:700 11px/16px 'Plus Jakarta Sans',sans-serif;gap:5px;margin:15px 0 13px;padding:5px 10px}.heading h2,.step h2{color:#131b2e;font:800 24px/31px 'Plus Jakarta Sans',sans-serif;letter-spacing:-.025em;margin:0}.heading>p:last-child,.step>p{color:#57566a;font:400 14px/21px 'Plus Jakarta Sans',sans-serif;margin:7px 0 0}.google>div{min-height:44px}.google>span{align-items:center;color:#777587;display:flex;font:700 10px/14px sans-serif;gap:12px;letter-spacing:.05em;margin:19px 0;text-transform:uppercase}.google>span:before,.google>span:after{background:#e2e7ff;content:'';flex:1;height:1px}.form{display:grid;gap:14px}.form label{color:#131b2e;font:700 12px/16px 'Plus Jakarta Sans',sans-serif}.field{display:block;margin-top:6px;position:relative}.field>.material-symbols-outlined{color:#777587;font-size:18px;left:12px;position:absolute;top:14px}.field input{background:#f2f3ff;border:1px solid transparent;border-radius:10px;box-sizing:border-box;color:#131b2e;font:400 14px/20px 'Plus Jakarta Sans',sans-serif;min-height:46px;outline:0;padding:12px 40px;width:100%}.field input:focus{background:#fff;border-color:#4f46e5;box-shadow:0 0 0 3px rgba(79,70,229,.15)}.field button{background:transparent;border:0;color:#57566a;cursor:pointer;position:absolute;right:8px;top:9px}.error{color:#b3261e;font:600 12px/18px sans-serif;margin:0}.primary{align-items:center;background:#3525cd;border:0;border-radius:11px;box-shadow:0 10px 20px rgba(53,37,205,.22);color:#fff;cursor:pointer;display:inline-flex;font:700 14px/20px 'Plus Jakarta Sans',sans-serif;gap:8px;justify-content:center;min-height:49px;padding:12px 18px}.primary:disabled{cursor:not-allowed;opacity:.68}.switch{text-align:center;color:#57566a;font:400 13px/20px sans-serif;margin:20px 0 0}.switch button,.text{background:transparent;border:0;color:#3525cd;cursor:pointer;font-weight:700;text-decoration:underline;text-underline-offset:3px}.methods{display:grid;gap:16px;grid-template-columns:repeat(2,minmax(0,1fr));margin-top:24px}.methods button{background:#fff;border:1px solid #e2e7ff;border-radius:14px;color:#131b2e;cursor:pointer;min-height:160px;padding:20px;text-align:left}.methods button.selected{background:#f2f3ff;border-color:#4f46e5}.methods .material-symbols-outlined,.methods strong,.methods small{display:block}.methods .material-symbols-outlined{color:#3525cd;font-size:24px;margin-bottom:12px}.methods strong{font:700 14px/20px 'Plus Jakarta Sans',sans-serif}.methods small{color:#57566a;font:400 12px/18px sans-serif;margin-top:5px}.step footer{align-items:center;display:flex;gap:16px;justify-content:space-between;margin-top:22px}.billing{background:#f2f3ff;border-radius:12px;display:flex;margin:24px auto 18px;padding:4px;width:fit-content}.billing button{background:transparent;border:0;border-radius:9px;color:#57566a;cursor:pointer;font-weight:700;padding:8px 12px}.billing button.selected{background:#fff;box-shadow:0 2px 7px rgba(32,39,79,.12);color:#3525cd}.billing span{background:#85f8c4;border-radius:999px;color:#005137;font-size:9px;margin-left:4px;padding:3px 6px}.trial{background:#f2f3ff;border-radius:14px;padding:22px}.trial strong{font:800 19px/26px 'Plus Jakarta Sans',sans-serif}.trial p{color:#57566a;margin:5px 0 0}.portfolio-step{padding:0}.portfolio-header{border-bottom:1px solid #e2e7ff;padding:26px 36px 18px}.portfolio-progress{align-items:center;display:flex;gap:18px;justify-content:space-between;padding-right:36px}.portfolio-progress .step-label{background:#e2dfff;color:#0f0069;margin:0}.step-label .material-symbols-outlined{color:#3525cd;font-size:15px;margin:0}.stepper{align-items:center;display:flex;gap:10px;list-style:none;margin:0;padding:0}.stepper li{align-items:center;color:#777587;display:flex;font:700 11px/16px 'Plus Jakarta Sans',sans-serif;gap:5px}.stepper li+li:before{background:#dae2fd;content:'';height:2px;margin-right:3px;width:20px}.stepper b,.stepper .material-symbols-outlined{align-items:center;background:#dae2fd;border-radius:50%;color:#57566a;display:inline-flex;font:700 11px/20px 'Plus Jakarta Sans',sans-serif;height:20px;justify-content:center;margin:0;width:20px}.stepper .complete,.stepper .complete .material-symbols-outlined{color:#005137}.stepper .complete .material-symbols-outlined{background:#85f8c4;font-size:13px}.stepper .active{color:#3525cd}.stepper .active b{background:#3525cd;box-shadow:0 0 0 4px #e2dfff;color:#fff}.portfolio-intro{padding:22px 36px 0}.portfolio-intro p{color:#57566a;font:400 14px/21px 'Plus Jakarta Sans',sans-serif;margin:7px 0 0;max-width:68ch}.import-methods{gap:20px;margin:26px 36px 0}.import-methods .method-card{box-sizing:border-box;display:flex;flex-direction:column;gap:16px;min-height:330px;padding:27px 22px 18px;position:relative;text-align:left}.import-methods .method-card.selected{background:#f2f3ff;border:2px solid #3525cd;box-shadow:0 10px 24px rgba(53,37,205,.12);padding:26px 21px 17px}.method-badge{align-items:center;background:#3525cd;border-radius:999px;color:#fff;display:inline-flex;font:700 10px/15px 'Plus Jakarta Sans',sans-serif;gap:4px;left:18px;padding:4px 9px;position:absolute;top:-12px}.method-badge .material-symbols-outlined{color:inherit;font-size:13px;margin:0}.method-badge.neutral{background:#dae2fd;color:#464555}.method-heading{align-items:flex-start;display:flex;gap:10px;padding-top:5px}.method-icon{align-items:center;background:#e2dfff;border-radius:10px;color:#3525cd;display:inline-flex;flex:0 0 auto;font-size:22px;height:40px;justify-content:center;width:40px}.upload-card .method-icon{background:#dae2fd;color:#464555}.method-heading>span:nth-child(2){display:grid;gap:2px;min-width:0}.method-heading strong{font:700 15px/20px 'Plus Jakarta Sans',sans-serif}.method-heading small{color:#006c4a;font:700 11px/16px 'Plus Jakarta Sans',sans-serif;margin:0}.upload-card .method-heading small{color:#777587}.status-dot{background:#006c4a;border-radius:50%;display:inline-block;height:7px;margin-right:4px;width:7px}.radio-indicator{border:2px solid #c7c4d8;border-radius:50%;height:20px;margin-left:auto;width:20px}.selected .radio-indicator{background:#3525cd;border-color:#3525cd;box-shadow:inset 0 0 0 4px #f2f3ff}.method-copy{color:#57566a;font:400 12px/18px 'Plus Jakarta Sans',sans-serif}.registry-summary,.upload-zone{align-items:center;background:#fff;border:1px solid #e2e7ff;border-radius:10px;display:flex;gap:8px;margin-top:auto;padding:10px}.registry-summary>.material-symbols-outlined{color:#006c4a;font-size:20px;margin:0}.registry-summary>span:nth-child(2){display:grid;gap:1px;min-width:0}.registry-summary strong,.registry-summary small{display:block}.registry-summary strong{font:700 11px/15px 'Plus Jakarta Sans',sans-serif}.registry-summary small{color:#777587;font:400 10px/14px 'Plus Jakarta Sans',sans-serif;margin:0}.summary-state{align-items:center;background:#85f8c4;border-radius:5px;color:#005137;display:inline-flex;font:700 9px/14px 'Plus Jakarta Sans',sans-serif;gap:2px;margin-left:auto;padding:3px 5px;text-transform:uppercase;white-space:nowrap}.summary-state .material-symbols-outlined{color:inherit;font-size:12px;margin:0}.method-link{align-items:center;color:#3525cd;display:flex;font:700 11px/16px 'Plus Jakarta Sans',sans-serif;gap:4px}.method-link .material-symbols-outlined{color:inherit;font-size:15px;margin:0}.upload-zone{justify-content:center;min-height:87px;text-align:center}.upload-icon{align-items:center;background:#fff;border-radius:50%;box-shadow:0 2px 7px rgba(32,39,79,.12);color:#3525cd;display:inline-flex;font-size:24px;height:42px;justify-content:center;margin:0;width:42px}.upload-zone>span:last-child{display:grid;gap:1px}.upload-zone strong{font:700 12px/17px 'Plus Jakarta Sans',sans-serif}.upload-zone small,.schema-hint{color:#777587;font:400 10px/14px 'Plus Jakarta Sans',sans-serif;margin:0}.schema-hint{border-top:1px solid #e2e7ff;padding-top:10px}.manual-option{align-items:center;background:#f2f3ff;border:1px solid #e2e7ff;border-radius:10px;display:flex;gap:10px;margin:20px 36px 0;padding:11px 13px}.manual-icon{align-items:center;background:#dae2fd;border-radius:8px;color:#57566a;display:inline-flex;font-size:18px;height:32px;justify-content:center;width:32px}.manual-option>span:nth-child(2){display:grid;gap:2px;min-width:0}.manual-option strong{font:700 12px/16px 'Plus Jakarta Sans',sans-serif}.manual-option small{color:#57566a;font:400 11px/15px 'Plus Jakarta Sans',sans-serif}.manual-option .text{font:700 11px/16px 'Plus Jakarta Sans',sans-serif;margin-left:auto;white-space:nowrap}.portfolio-footer{border-top:1px solid #e2e7ff;margin-top:20px!important;padding:18px 36px 22px}@media(max-width:700px){.portfolio-header{padding:24px 20px 16px}.portfolio-progress{align-items:flex-start;flex-direction:column;gap:14px;padding-right:32px}.portfolio-intro{padding:20px 20px 0}.import-methods{margin:25px 20px 0}.manual-option{align-items:flex-start;margin:18px 20px 0}.portfolio-footer{padding:16px 20px 20px}.stepper li span:last-child{display:none}}@media(max-width:600px){.agent-onboarding-modal{align-items:flex-end;padding:0}.agent-onboarding-dialog{border-radius:18px 18px 0 0;max-height:calc(100vh - 16px)}.content,.step{padding:30px 20px 24px}.portfolio-step{padding:0}.methods{grid-template-columns:1fr}.import-methods .method-card{min-height:0}.step footer{align-items:stretch;flex-direction:column-reverse}.portfolio-footer{flex-direction:column-reverse}.primary{width:100%}.manual-option .text{margin-left:0}.manual-option{flex-wrap:wrap}.manual-option>span:nth-child(2){flex:1 1 180px}}`],
})
export class AgentOnboardingModalComponent implements OnChanges, OnDestroy {
  @Input() open = false;
  @Input() initialMode: 'sign-up' | 'sign-in' = 'sign-up';
  @Input() preview: AgentHomePortfolioPreview | null = null;
  @Input() selectedAgentNames: string[] = [];
  @Output() closed = new EventEmitter<void>();
  @ViewChild('googleButton') private googleButton?: ElementRef<HTMLElement>;

  readonly agentData = inject(AgentDataService); private readonly billing = inject(BillingService); private readonly scripts = inject(ScriptLoaderService); private readonly winRef = inject(WindowRefService); private readonly dataService = inject(DataService); private readonly storage = inject(LocalStorageService); private readonly loading = inject(LoadingService); private readonly auth = inject(AuthService); readonly googleSignIn = inject(GoogleSignInService); private readonly recaptcha = inject(ReCaptchaV3Service); private readonly toastr = inject(ToastrService); private readonly router = inject(Router);
  readonly stage = signal<'account' | 'portfolio' | 'trial'>('account'); readonly mode = signal<'sign-up' | 'sign-in'>('sign-up'); readonly portfolioMethod = signal<'registry' | 'upload'>('registry'); readonly trialBilling = signal<'annual' | 'monthly'>('monthly'); readonly submitting = signal(false); readonly error = signal('');
  readonly registrySuggestions = signal<AgentHomeDirectoryEntry[]>([]); readonly registrySelections = signal<AgentHomeDirectoryEntry[]>([]); readonly registrySearching = signal(false); readonly registrySearchError = signal('');
  readonly trialPlans = signal<SubscriptionPlan[]>([]); readonly trialPlanLoading = signal(false); readonly trialCheckoutError = signal('');
  readonly trialPortfolioCount = computed(() => this.billing.state()?.portfolioMarkCount ?? this.registrySelectedTrademarkCount());
  readonly preferredTrialCapacity = signal<number | null | undefined>(undefined);
  readonly availableTrialPlans = computed(() => plansForPortfolio(
    this.trialPlans(), this.trialPortfolioCount(), this.trialBilling() === 'annual' ? 'ANNUAL' : 'MONTHLY',
  ));
  readonly trialPlan = computed(() => {
    const plans = this.availableTrialPlans();
    return plans.find(plan => plan.entitlements?.PORTFOLIO_SIZE?.limit === this.preferredTrialCapacity()) ?? plans[0] ?? null;
  });
  private readonly registrySearch$ = new Subject<string>(); private readonly destroyed$ = new Subject<void>();
  formData: AgentRegistration = this.emptyForm(); signInData = new Login(); passwordVisible = false; signInPasswordVisible = false;

  registryQuery = '';

  constructor() {
    this.registrySearch$.pipe(debounceTime(250), distinctUntilChanged(), switchMap(query => {
      if (query.trim().length < 2) return of<AgentHomeDirectoryEntry[]>([]);
      this.registrySearching.set(true); this.registrySearchError.set('');
      return this.agentData.searchPublicAgentPreview(query.trim());
    }), takeUntil(this.destroyed$)).subscribe({
      next: results => { this.registrySuggestions.set(results); this.registrySearching.set(false); },
      error: () => { this.registrySearchError.set('We could not search the register right now. Please try again.'); this.registrySuggestions.set([]); this.registrySearching.set(false); },
    });
  }

  ngOnChanges(changes: SimpleChanges): void { if (changes['open']?.currentValue && !changes['open'].previousValue) { this.reset(this.initialMode); setTimeout(() => this.renderGoogleButton()); } }
  ngOnDestroy(): void { this.destroyed$.next(); this.destroyed$.complete(); }
  requestClose(): void {
    if (this.submitting()) return;
    const accountCreated = this.stage() !== 'account';
    this.reset();
    if (accountCreated) return this.go(['/agent-portal/dashboard']);
    this.closed.emit();
  }
  showSignIn(): void { this.mode.set('sign-in'); this.error.set(''); setTimeout(() => this.renderGoogleButton()); }
  showSignUp(): void { this.mode.set('sign-up'); this.error.set(''); setTimeout(() => this.renderGoogleButton()); }
  submitRegistration(): void { this.error.set(''); if (!this.formData.firstName.trim() || !this.formData.email || !this.formData.password) return this.error.set('Complete your name, email, and password to continue.'); if (!isValidAgentPhoneNumber(this.formData.phoneNumber)) return this.error.set('Enter a valid phone number with 7 to 15 digits, using at most 20 characters.'); if (this.formData.password.length < 6) return this.error.set('Your password must be at least 6 characters.'); this.formData.firstName = this.formData.firstName.trim(); this.formData.phoneNumber = this.formData.phoneNumber?.trim() || undefined; this.submitting.set(true); this.loading.show(); this.recaptcha.execute('agent_register').subscribe({next: token => { this.formData.captchaResponse = token; this.agentData.registerAgent(this.formData).pipe(finalize(() => this.loading.hide())).subscribe({next: () => this.loginAndStartPortfolioSetup(), error: err => this.fail(err?.error?.detail || 'Registration failed. Please try again.')}); }, error: () => this.fail('CAPTCHA verification failed. Please try again.')}); }
  submitSignIn(): void { this.error.set(''); this.signInData.username = this.signInData.username?.trim(); if (!this.signInData.username || !this.signInData.password) return this.error.set('Enter your email and password to sign in.'); this.submitting.set(true); this.loading.show(); this.dataService.login(this.signInData.forRequest()).subscribe({next: response => this.completeSignIn(response), error: err => this.fail(err?.error?.detail?.includes('Bad Credentials') ? 'Incorrect email or password.' : err?.error?.detail || 'Could not sign you in. Please try again.')}); }
  /** Advances only from the footer. Selecting an import method must never skip Step 2. */
  continuePortfolioSetup(): void {
    // A spreadsheet or a deferred portfolio has no verified mark count yet, so it always moves to
    // plan selection. The eventual import can determine eligibility from the actual saved marks.
    if (this.portfolioMethod() === 'upload') return this.advanceAfterRegistrySync();
    const claims = this.registryClaimNames();
    if (!claims.length) return this.advanceAfterRegistrySync();

    this.submitting.set(true);
    forkJoin(claims.map(agentName => this.agentData.claimTrademarks({agentName, claimAllUnderName: true}))).subscribe({
      next: () => this.advanceAfterRegistrySync(),
      error: () => {
        this.submitting.set(false);
        this.toastr.error('Your account is ready, but we could not add those trademarks. You can retry from your portfolio.');
        this.go(['/agent-portal/dashboard']);
      },
    });
  }
  onRegistryQueryChange(query: string): void { this.registryQuery = query; if (query.trim().length < 2) { this.registrySearch$.next(''); this.registrySuggestions.set([]); this.registrySearchError.set(''); this.registrySearching.set(false); return; } this.registrySearch$.next(query); }
  searchRegistry(): void { const query = this.registryQuery.trim(); if (query.length < 2) { this.registrySearchError.set('Type at least two characters to search the register.'); return; } this.registrySearch$.next(query); }
  isRegistryAgentSelected(entry: AgentHomeDirectoryEntry): boolean { return this.registrySelections().some(selected => selected.agentName === entry.agentName); }
  selectPortfolioMethod(method: 'registry' | 'upload'): void { this.portfolioMethod.set(method); }
  toggleRegistryAgent(entry: AgentHomeDirectoryEntry): void { const selections = this.registrySelections(); this.registrySelections.set(this.isRegistryAgentSelected(entry) ? selections.filter(selected => selected.agentName !== entry.agentName) : [...selections, entry]); this.portfolioMethod.set('registry'); }
  confirmRegistrySelection(): void { this.registrySuggestions.set([]); this.registrySearchError.set(''); }
  skipPortfolioSetup(): void { this.go(['/agent-portal/dashboard']); }
  startProTrial(): void {
    const plan = this.trialPlan();
    if (!plan) return this.trialCheckoutError.set('The selected plan is not available yet. Please wait a moment and try again.');
    this.submitting.set(true); this.trialCheckoutError.set('');
    void this.scripts.load('https://checkout.razorpay.com/v1/checkout.js').then(() => {
      this.billing.startSubscription(plan.code).subscribe({ next: session => this.openRazorpay(session), error: err => this.failTrialCheckout(this.messageOf(err, 'Could not start secure checkout. Please try again.')) });
    }).catch(() => this.failTrialCheckout('The payment window could not load. Check that checkout.razorpay.com is not blocked, then try again.'));
  }
  trialAnnualSavingPercent(): number {
    const limit = this.trialPlan()?.entitlements?.PORTFOLIO_SIZE?.limit;
    if (!this.trialPlan()) return 0;
    const monthly = this.trialPlans().find(plan => plan.billingInterval === 'MONTHLY' && plan.entitlements?.PORTFOLIO_SIZE?.limit === limit);
    const annual = this.trialPlans().find(plan => plan.billingInterval === 'ANNUAL' && plan.entitlements?.PORTFOLIO_SIZE?.limit === limit);
    return monthly && annual && monthly.amountPaise > 0 ? Math.max(0, Math.round((1 - annual.amountPaise / (monthly.amountPaise * 12)) * 100)) : 0;
  }
  trialPlanPriceLabel(): string { const plan = this.trialPlan(); if (!plan) return this.trialPlanLoading() ? 'Loading…' : 'Plan unavailable'; return `${this.rupees(plan.amountPaise)}${plan.billingInterval === 'ANNUAL' ? '/year' : '/month'}`; }
  trialPlanBillingDetail(): string { const plan = this.trialPlan(); if (!plan) return 'Your exact billing amount will appear here.'; return plan.billingInterval === 'ANNUAL' ? `Billed annually after 14 days at ${this.rupees(plan.amountPaise)} (${this.rupees(plan.monthlyEquivalentPaise)}/mo)` : `14 days free, then ${this.rupees(plan.amountPaise)}/month billed monthly`; }
  private loginAndStartPortfolioSetup(): void { const login = new Login(); login.username = this.formData.email; login.password = this.formData.password; this.dataService.login(login.forRequest()).subscribe({next: response => { const token = response.body?.id_token; if (!token) return this.fail('Your account was created, but sign-in could not be completed. Please sign in to continue.'); this.storeToken(token); this.submitting.set(false); this.stage.set('portfolio'); }, error: () => this.fail('Your account was created, but sign-in failed. Please sign in to continue.')}); }
  private completeSignIn(response: any): void { const token = response.body?.id_token; if (!token) return this.fail('Could not sign you in. Please try again.'); this.storeToken(token); this.loading.hide(); this.submitting.set(false); if (this.auth.hasRole(['ROLE_AGENT'])) this.go(['/agent-portal/dashboard']); else this.error.set('This is the agent portal. Your account signs in on the main site.'); }
  private renderGoogleButton(): void { if (!this.googleButton?.nativeElement || !this.googleSignIn.configured) return; void this.googleSignIn.renderButton(this.googleButton.nativeElement, credential => this.mode() === 'sign-in' ? this.signInWithGoogle(credential) : this.registerWithGoogle(credential)).catch(() => this.error.set('Google sign-in could not be loaded. Please use email registration.')); }
  private registerWithGoogle(credential: string): void { this.submitting.set(true); this.loading.show(); this.dataService.loginAgentWithGoogle(credential).subscribe({next: response => { this.loading.hide(); const token = response.body?.id_token; if (!token) return this.fail('Google sign-in could not be completed.'); this.storeToken(token); if (!this.auth.hasRole(['ROLE_AGENT'])) return this.fail('This Google account is not linked to an agent portal account.'); this.submitting.set(false); this.stage.set('portfolio'); }, error: err => this.fail(err?.error?.detail || 'Google sign-in could not be completed.')}); }
  private signInWithGoogle(credential: string): void { this.submitting.set(true); this.loading.show(); this.dataService.loginAgentWithGoogle(credential).subscribe({next: response => this.completeSignIn(response), error: err => this.fail(err?.error?.detail || 'Google sign-in could not be completed.')}); }
  private storeToken(token: string): void { this.storage.storeAuthenticationToken(token); const {id, authorities} = this.auth.decodeToken(token); this.storage.setObject('user', {id, authorities}); }
  private go(commands: string[], extras?: object): void { this.closed.emit(); void this.router.navigate(commands, extras); }
  private fail(message: string): void { this.loading.hide(); this.submitting.set(false); this.error.set(message); }
  /** The API owns eligibility. It counts the claims that just committed before choosing a route. */
  private advanceAfterRegistrySync(): void {
    this.billing.loadState().pipe(finalize(() => this.submitting.set(false))).subscribe({
      next: state => {
        if (state.freeUnlimitedAccess || state.entitled) return this.go(['/agent-portal/dashboard']);
        if (!state.proTrialEligible) return this.go(['/agent-portal/billing']);
        this.showTrial();
      },
      error: () => {
        this.toastr.error('Could not check your billing status. Please try again from Billing.');
        this.go(['/agent-portal/billing']);
      },
    });
  }
  showTrial(): void { this.stage.set('trial'); this.trialCheckoutError.set(''); this.loadTrialPlans(); if (typeof document !== 'undefined') void this.scripts.load('https://checkout.razorpay.com/v1/checkout.js').catch(() => undefined); }
  private loadTrialPlans(): void { if (this.trialPlans().length || this.trialPlanLoading()) return; this.trialPlanLoading.set(true); this.billing.getPlans().pipe(finalize(() => this.trialPlanLoading.set(false))).subscribe({ next: plans => { this.trialPlans.set(plans); if (!plans.some(plan => plan.billingInterval === 'MONTHLY') || !plans.some(plan => plan.billingInterval === 'ANNUAL')) this.trialCheckoutError.set('Plans are not available right now. Please try again later.'); }, error: () => this.trialCheckoutError.set('Could not load the current plan prices. Please try again.') }); }
  private openRazorpay(session: { razorpaySubscriptionId: string; razorpayKeyId: string; planName: string; prefill: { name: string | null; email: string | null; contact: string | null } | null }): void { const Razorpay = this.winRef.nativeWindow?.Razorpay; if (!Razorpay) return this.failTrialCheckout('The payment window could not load. Please try again.'); const checkout = new Razorpay({ key: session.razorpayKeyId, subscription_id: session.razorpaySubscriptionId, name: 'Trademarx', description: session.planName, image: '/assets/images/trademarx.svg', prefill: { name: session.prefill?.name ?? '', email: session.prefill?.email ?? '', contact: session.prefill?.contact ?? '' }, theme: { color: '#3525cd' }, handler: (result: { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }) => this.confirmTrialCheckout(result), modal: { ondismiss: () => { this.submitting.set(false); } } }); checkout.on('payment.failed', (response: any) => this.failTrialCheckout(response?.error?.description || "That payment didn't go through. You haven't been charged.")); checkout.open(); }
  private confirmTrialCheckout(result: { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string }): void { this.billing.verify(result).subscribe({ next: () => { this.toastr.success('Autopay is authorised. Your 14-day trial is ready.'); this.go(['/agent-portal/dashboard']); }, error: () => this.failTrialCheckout("Razorpay received your approval, but we're still confirming it. Check the dashboard in a moment; you do not need to pay again.") }); }
  private failTrialCheckout(message: string): void { this.submitting.set(false); this.trialCheckoutError.set(message); }
  rupees(paise: number): string { const rupees = paise / 100; return '₹' + rupees.toLocaleString('en-IN', { minimumFractionDigits: rupees % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 }); }
  private messageOf(err: any, fallback: string): string { const detail = err?.error?.detail; return typeof detail === 'string' && detail.trim() ? detail : fallback; }
  registryClaimCount(): number { return this.registryClaimNames().length; }
  registrySelectedTrademarkCount(): number { const selected = this.registrySelections(); return selected.length ? selected.reduce((total, entry) => total + entry.markCount, 0) : this.preview?.totalMarks ?? 0; }
  private registryClaimNames(): string[] { return [...new Set([...this.selectedAgentNames, ...this.registrySelections().map(entry => entry.agentName), ...(this.preview ? [this.preview.agentName] : [])])]; }
  private reset(mode: 'sign-up' | 'sign-in' = 'sign-up'): void { this.stage.set('account'); this.mode.set(mode); this.portfolioMethod.set('registry'); this.trialBilling.set('monthly'); this.preferredTrialCapacity.set(undefined); this.submitting.set(false); this.error.set(''); this.trialPlans.set([]); this.trialPlanLoading.set(false); this.trialCheckoutError.set(''); this.registryQuery = ''; this.registrySuggestions.set([]); this.registrySelections.set([]); this.registrySearching.set(false); this.registrySearchError.set(''); this.formData = this.emptyForm(); this.signInData = new Login(); this.passwordVisible = false; this.signInPasswordVisible = false; }
  private emptyForm(): AgentRegistration { return {firstName: '', lastName: '', email: '', password: '', captchaResponse: ''}; }
}
