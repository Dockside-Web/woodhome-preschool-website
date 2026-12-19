import {
  Component,
  OnInit,
  OnDestroy,
  NgZone,
  Inject,
  PLATFORM_ID,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  ReactiveFormsModule,
  FormGroup,
  FormControl,
  Validators,
} from '@angular/forms';
import { Subscription } from 'rxjs';

import { contactInfo } from '../../data/info';

declare global {
  interface Window {
    turnstileFinished: () => void;
    turnstile: {
      render: (selector: string, options: object) => void;
      reset: (selector?: string) => void;
    };
  }
}

let turnstileScriptLoaded = false;

@Component({
  selector: 'app-contact-base',
  standalone: true,
  imports: [ReactiveFormsModule],
  templateUrl: './contact.base.component.html',
  styleUrls: ['./contact.base.component.css'],
})
export class BaseContactComponent implements OnInit, OnDestroy {
  contactInfo = contactInfo;

  contactForm = new FormGroup({
    firstName: new FormControl('', Validators.required),
    lastName: new FormControl('', Validators.required),
    email: new FormControl('', [Validators.required, Validators.email]),
    phone: new FormControl('', Validators.required),
    // Helper controls for the three dropdowns (not submitted to Basin)
    dobMonth: new FormControl(''),
    dobDay: new FormControl(''),
    dobYear: new FormControl(''),
    // Hidden control holding the combined YYYY-MM-DD value (submitted to Basin)
    childDob: new FormControl('', Validators.required),
    program: new FormControl('', Validators.required),
    pottyTrained: new FormControl('', Validators.required),
    message: new FormControl('', Validators.required),
  });

  months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ].map((label, i) => ({ label, value: String(i + 1) }));

  days = Array.from({ length: 31 }, (_, i) => i + 1);

  years = Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i);

  private turnstileVerified = false;
  private dobSubscription = new Subscription();

  constructor(
    private ngZone: NgZone,
    @Inject(PLATFORM_ID) private platformId: object,
  ) {}

  ngOnInit() {
    const { dobMonth, dobDay, dobYear } = this.contactForm.controls;
    [dobMonth, dobDay, dobYear].forEach((control) =>
      this.dobSubscription.add(
        control.valueChanges.subscribe(() => this.syncDob()),
      ),
    );

    if (!isPlatformBrowser(this.platformId)) return;

    window.turnstileFinished = () => {
      this.ngZone.run(() => {
        this.turnstileVerified = true;
      });
    };

    if (
      !turnstileScriptLoaded &&
      !document.querySelector('script[src*="turnstile"]')
    ) {
      turnstileScriptLoaded = true;
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    } else {
      this.renderTurnstile();
    }
  }

  private renderTurnstile() {
    const render = () => {
      if (window.turnstile) {
        window.turnstile.render('.cf-turnstile', {
          sitekey: '0x4AAAAAADBUdaxCoaxaoWDk',
          callback: () => {
            this.ngZone.run(() => {
              this.turnstileVerified = true;
            });
          },
          theme: 'light',
        });
      } else {
        setTimeout(() => render(), 100);
      }
    };
    render();
  }

  ngOnDestroy() {
    this.dobSubscription.unsubscribe();
    if (!isPlatformBrowser(this.platformId)) return;
    delete (window as any).turnstileFinished;
  }

  /**
   * Combines the three dropdowns into one YYYY-MM-DD value.
   * Leaves it empty for impossible dates (e.g. Feb 31) and future dates.
   */
  private syncDob() {
    const { dobMonth, dobDay, dobYear } = this.contactForm.getRawValue();
    let value = '';

    if (dobMonth && dobDay && dobYear) {
      const y = +dobYear;
      const m = +dobMonth;
      const d = +dobDay;
      const date = new Date(y, m - 1, d);
      const isRealDate =
        date.getFullYear() === y &&
        date.getMonth() === m - 1 &&
        date.getDate() === d;

      if (isRealDate && date <= new Date()) {
        value = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }

    this.contactForm.controls.childDob.setValue(value, { emitEvent: false });
  }

  get emailInvalid() {
    const email = this.contactForm.controls.email;
    return email.touched && email.hasError('email');
  }

  get dobInvalid() {
    const { dobMonth, dobDay, dobYear, childDob } = this.contactForm.controls;
    return (
      !!dobMonth.value && !!dobDay.value && !!dobYear.value && !childDob.value
    );
  }

  get isFormValid() {
    return this.contactForm.valid && this.turnstileVerified;
  }

  onSubmit() {
    if (!this.isFormValid) return;
    (
      document.querySelector('form[name="contact"]') as HTMLFormElement
    ).submit();
  }
}
