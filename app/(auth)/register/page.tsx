'use client';
// /register: role -> details -> [OTP modal] -> plan (paid) -> payment (paid) -> profile wizard
// Everything on one page. No redirects between steps.

import { useState, useRef, useEffect, useCallback, Suspense, FormEvent } from 'react';
import { useForm, FormProvider, type FieldValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

import AuthLayout from '@/components/auth/AuthLayout';
import { useAuth } from '@/hooks/useAuth';
import { useRegistrationStore } from '@/lib/store/registration.store';
import { useAuthStore } from '@/lib/store/auth.store';
import { api, setApiToken, ApiError } from '@/lib/api';
import { UserRole, UserStatus } from '@/lib/types';
import { upsertProfile, replaceAvailabilitySlots, type AvailabilitySlotPayload } from '@/lib/api/profile';
import { getStepsForRole } from '@/lib/registration';
import { STEP_COMPONENTS }  from '@/lib/registration/stepComponents';
import { sanitisePayload } from '@/lib/utils';
import { UpgradePrompt } from '@/components/dashboard/upgrade-prompt';
import { peekGuestDraft, peekResumableDraft, RESUME_WINDOW_MS, type GuestJobDraft } from '@/lib/store/guestJobDraft';
import { carryDraftLocationToAccount, draftReviewPath } from '@/lib/guestDraftResume';
import { TIER_META } from '@/lib/types/posting';

const FREE_ROLES = new Set<UserRole>([UserRole.PARTICIPANT]);

const ROLE_CARDS = [
  { value: UserRole.PARTICIPANT,    label: 'Participant or Representative', tagline: 'Find support for yourself or someone you represent', icon: 'bi-person-heart'        },
  { value: UserRole.SUPPORT_WORKER, label: 'Support Worker', tagline: 'Find suitable shifts and support opportunities', icon: 'bi-hand-thumbs-up-fill' },
  { value: UserRole.PROVIDER,       label: 'NDIS Provider',   tagline: 'Fill roster gaps, find service opportunities and advertise capacity', icon: 'bi-building-fill-check' },
  { value: UserRole.COORDINATOR,    label: 'Support Coordinator', tagline: 'Find workers or Providers for Participants', icon: 'bi-diagram-3-fill'      },
  { value: UserRole.PLAN_MANAGER,   label: 'Plan Manager',   tagline: 'I manage plan funding & budgets',       icon: 'bi-calculator-fill'     },
];

function getStrength(pw: string): { level: 0|1|2|3; label: string; color: string } {
  if (!pw.length) return { level: 0, label: '', color: 'transparent' };
  const score = [pw.length>=8,/[A-Z]/.test(pw),/[0-9]/.test(pw),/[^A-Za-z0-9]/.test(pw),pw.length>=10].filter(Boolean).length;
  if (score <= 2) return { level: 1, label: 'Weak',   color: '#ef4444' };
  if (score <= 3) return { level: 2, label: 'Fair',   color: '#f59e0b' };
  return             { level: 3, label: 'Strong', color: '#22c55e' };
}

const inp: React.CSSProperties = { width:'100%',height:'var(--auth-input-h)',padding:'0 14px',borderRadius:12,border:'1.5px solid transparent',fontSize:14.5,outline:'none',background:'color-mix(in srgb, var(--td-grey) 62%, var(--td-white))',boxSizing:'border-box',transition:'background 0.18s, border-color 0.18s, box-shadow 0.18s' };
const lbl: React.CSSProperties = { display:'block',fontSize:12,fontWeight:700,color:'var(--clr-text)',marginBottom:5,letterSpacing:-0.1 };
const hint: React.CSSProperties = { fontSize:10.5,color:'var(--clr-muted)',margin:'3px 0 0',lineHeight:1.3 };
const err: React.CSSProperties = { fontSize:10.5,color:'#ef4444',margin:'3px 0 0',lineHeight:1.3 };

// Macro journey shown in the step rail above the card. The plan/payment/wizard
// phases all sit after verification, so they collapse onto the last node.
const RAIL_STEPS = ['Your role', 'Your details', 'Verify'] as const;

// WizardStep: keyed per step so useForm remounts with correct schema each time
interface WizardStepProps {
  role: UserRole; stepIndex: number; totalSteps: number;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  onBack: () => void;
}
function WizardStep({ role, stepIndex, totalSteps, onSave, onBack }: WizardStepProps) {
  const store    = useRegistrationStore();
  const allSteps = getStepsForRole(role);
  const config   = allSteps[stepIndex];
  const StepComp = STEP_COMPONENTS[role]?.[stepIndex];
  const [saving, setSaving]     = useState(false);
  const [apiErr, setApiErr]     = useState<string|null>(null);
  const [upgradeMsg, setUpgradeMsg] = useState<string|null>(null);
  const isFinal = config?.isFinal ?? stepIndex === totalSteps - 1;

  const form = useForm({
    resolver:      zodResolver(config.schema),
    defaultValues: store.formData as Record<string,unknown>,
    mode:          'onBlur',
  });

  const onSubmit = async (data: FieldValues) => {
    setSaving(true); setApiErr(null); setUpgradeMsg(null);
    try { await onSave(data as Record<string,unknown>); }
    catch (err) {
      if (err instanceof ApiError && (err.code === 'SUBSCRIPTION_LIMIT' || err.code === 'SUBSCRIPTION_REQUIRED')) {
        setUpgradeMsg(err.message);
      } else {
        setApiErr(err instanceof Error ? err.message : 'Failed to save. Please try again.');
      }
    }
    finally { setSaving(false); }
  };

  if (!config || !StepComp) return null;

  const hasBlockingErrors = Object.keys(form.formState.errors).length > 0;

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
        <div style={{display:'flex',alignItems:'flex-start',gap:12,marginBottom:20}}>
          <div style={{width:40,height:40,borderRadius:10,background:'rgba(194,24,91,0.08)',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
            <i className={`bi ${config.icon}`} style={{color:'var(--clr-primary)',fontSize:18}} />
          </div>
          <div>
            <h2 style={{margin:0,fontSize:17,fontWeight: 600,fontFamily:'var(--font-display)',color:'var(--clr-text)',letterSpacing:-0.3}}>{config.title}</h2>
            <p style={{margin:'2px 0 0',fontSize:12,color:'var(--clr-muted)'}}>{config.description}</p>
          </div>
        </div>

        {upgradeMsg && <UpgradePrompt message={upgradeMsg} />}
        {apiErr && (
          <div style={{background:'#FFF0F0',border:'1px solid #FFCDD2',borderRadius:8,padding:'10px 14px',marginBottom:14,fontSize:13,color:'#C62828'}}>
            <i className="bi bi-exclamation-circle" style={{marginRight:6}} />{apiErr}
          </div>
        )}

        {!apiErr && hasBlockingErrors && (
          <div style={{background:'#FFF0F0',border:'1px solid #FFCDD2',borderRadius:8,padding:'10px 14px',marginBottom:14,fontSize:13,color:'#C62828'}}>
            <i className="bi bi-exclamation-circle" style={{marginRight:6}} />Some fields need attention — check the highlighted fields below.
          </div>
        )}

        <StepComp />

        <div style={{display:'flex',gap:10,marginTop:24}}>
          {stepIndex > 0 && (
            <button type="button" onClick={onBack}
              style={{height:42,padding:'0 18px',borderRadius:'var(--btn-radius)',border:'1.5px solid var(--clr-border)',background:'#fff',fontSize:13,fontWeight:600,cursor:'pointer',color:'var(--clr-text)',display:'flex',alignItems:'center',gap:6}}>
              <i className="bi bi-arrow-left" />Back
            </button>
          )}
          <button type="submit" disabled={saving} className="btn-shiftify"
            style={{flex:1,height:42,fontSize:14,fontWeight:700,opacity:saving?0.7:1,cursor:saving?'not-allowed':'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
            {saving && <span style={{width:15,height:15,border:'2px solid rgba(255,255,255,0.4)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin 0.7s linear infinite',flexShrink:0}} />}
            {isFinal ? 'Complete Setup' : 'Save & Continue'}
          </button>
        </div>

        {/* All steps mandatory during registration — no skip */}
      </form>
    </FormProvider>
  );
}

type Phase = 'role'|'workerGoal'|'details'|'plan'|'payment'|'wizard'|'goal';

// Provider PR-S03 — after verification the Provider picks the first thing they want to do.
const PROVIDER_GOALS = [
  { href: '/jobs/post',              icon: 'bi-people-fill',      title: 'Fill a staffing gap',            text: 'Post a Last Minute, Urgent, Short Notice or Routine staffing request.' },
  { href: '/jobs',                   icon: 'bi-search',           title: 'Find support opportunities',     text: 'Browse participant and coordinator requests you can respond to.' },
  { href: '/provider/post-service',  icon: 'bi-megaphone-fill',   title: 'Advertise services or capacity', text: 'Tell the marketplace what you can take on right now.' },
  { href: '/provider/sil-vacancy',   icon: 'bi-house-heart-fill', title: 'List a SIL, SDA or Home and Living vacancy', text: 'Advertise a housing vacancy.' },
] as const;
// Support Worker Window 2 — what the worker wants to do first. Kept so the dashboard can offer it once setup is done.
const WORKER_GOALS = [
  { key: 'FIND_WORK',  href: '/jobs',                  icon: 'bi-search',          title: 'Find support work',                            text: 'Browse Last Minute, Urgent, Short Notice and Routine requests near you.' },
  { key: 'VISIBLE',    href: '/profile/build?step=14', icon: 'bi-eye-fill',        title: 'Become visible to participants and organisations', text: 'Publish a profile so people can find and invite you.' },
  { key: 'LAST_MINUTE',      href: '/jobs?urgency=LAST_MINUTE',    icon: 'bi-lightning-fill',  title: 'Find Last Minute or urgent work',                    text: 'See requests that need support within hours.' },
  { key: 'PROFILE',    href: '/profile/build',         icon: 'bi-person-badge-fill', title: 'Create my Support Worker profile',           text: 'Set up your services, documents, rates and availability.' },
] as const;
// Support Coordinator SC-A02 — what the coordinator wants to do first.
const COORDINATOR_GOALS = [
  { key: 'FIND',        href: '/find',               icon: 'bi-search',            title: 'Find workers or providers for a participant', text: 'Search directly and invite suitable support.' },
  { key: 'POST_URGENT', href: '/jobs/post',          icon: 'bi-lightning-fill',    title: 'Post a Last Minute or Urgent request',              text: 'Ask for support within hours.' },
  { key: 'CONNECTIONS', href: '/participants',       icon: 'bi-people-fill',       title: 'Manage participant connections',              text: 'Connect participants and manage what you can do for them.' },
  { key: 'NEW_PARTICIPANT', href: '/participants/new', icon: 'bi-person-plus-fill', title: 'Help a new participant find support',        text: 'Add someone who is not yet on Shiftify.' },
  { key: 'PROMOTE',     href: '/profile',            icon: 'bi-megaphone-fill',    title: 'Promote my Support Coordination services',    text: 'Complete the professional profile participants see.' },
] as const;
type ProviderRegStatus = 'REGISTERED' | 'UNREGISTERED' | 'PENDING' | '';
interface ApiPlan {
  id: string; key?: string;
  name?: string; label?: string;       // backend sends `name`
  amountAud?: number|string;           // backend sends `amountAud`
  price?: number;                      // some adapters send `price`
  period?: string; features?: string[]; popular?: boolean;
  isAddOn?: boolean;
}
function planPrice(p: ApiPlan): number { return Number(p.amountAud ?? p.price ?? 0); }
function planLabel(p: ApiPlan): string { return p.label ?? p.name ?? p.key ?? ''; }

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterPageInner />
    </Suspense>
  );
}

function RegisterPageInner() {
  const router = useRouter();
  const { register: registerUser, loading: authLoading, error: authError, clearError, silentInit, activatePlan } = useAuth();
  const store = useRegistrationStore();

  const [phase,       setPhase]       = useState<Phase>('role');
  const [role,        setRole]        = useState<UserRole|null>(null);
  const [termsChecked, setTermsChecked] = useState(false);
  // Provider-only account fields (PR-S01)
  const [businessName, setBusinessName] = useState('');
  const [abn,          setAbn]          = useState('');
  const [regStatus,    setRegStatus]    = useState<ProviderRegStatus>('');
  const [ndisNumber,   setNdisNumber]   = useState('');
  const [conductChecked, setConductChecked] = useState(false);
  const [authRepChecked, setAuthRepChecked] = useState(false);
  // PR-S02: an existing Provider business with the same ABN is detected after verification.
  const [existingBusiness, setExistingBusiness] = useState(false);
  const [joinState, setJoinState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  async function requestJoin() {
    setJoinState('sending');
    try { await api.post('/provider-org/join-request', { abn: abn.replace(/\s/g, '') }); setJoinState('sent'); }
    catch { setJoinState('error'); }
  }

  // Homepage role cards (SW doc Window 1) link here with ?role=..., pre-selecting
  // the intent-selection screen (Window 2) below rather than skipping it.
  const searchParams = useSearchParams();
  // A request started before signing up is saved on this device: sign-up is for the role it was started as
  // (Participant, or Coordinator posting for someone), so that role is pre-selected and the request is named.
  const [savedRequest, setSavedRequest] = useState<GuestJobDraft | null>(null);
  useEffect(() => {
    const fromQuery = searchParams.get('role');
    const refFromLink = searchParams.get('ref');
    if (refFromLink) setReferralCode(refFromLink.toUpperCase());
    const d = peekGuestDraft();
    const fresh = d && d.savedAt && Date.now() - d.savedAt < RESUME_WINDOW_MS ? d : null;
    setSavedRequest(fresh);
    if (fromQuery && Object.values(UserRole).includes(fromQuery as UserRole)) {
      setRole(fromQuery as UserRole);
    } else if (fresh) {
      setRole(fresh.role === 'COORDINATOR' ? UserRole.COORDINATOR : UserRole.PARTICIPANT);
    }
  }, [searchParams]);

  // OTP
  const [showOtp,    setShowOtp]    = useState(false);
  const [workerGoal, setWorkerGoal] = useState<string>('');
  // Participant C-02 / C-03 — who the support is being arranged for.
  const [arrWho,  setArrWho]  = useState<'ME'|'SOMEONE_ELSE'>('ME');
  const [arrRel,  setArrRel]  = useState('');
  const [arrName, setArrName] = useState('');
  const [arrAge,  setArrAge]  = useState('');
  const [changingContact, setChangingContact] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [contactSaving, setContactSaving] = useState(false);
  const [otpDigits,  setOtpDigits]  = useState(['','','','','','']);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError,   setOtpError]   = useState<string|null>(null);
  const [otpResent,  setOtpResent]  = useState(false);
  const [devCode,    setDevCode]    = useState<string|null>(null);
  const otpRefs = useRef<(HTMLInputElement|null)[]>([]);

  // Details
  const [firstName,  setFirstName]  = useState('');
  const [lastName,   setLastName]   = useState('');
  const [email,      setEmail]      = useState('');
  const [phone,      setPhone]      = useState('');
  const [password,   setPassword]   = useState('');
  const [confirm,    setConfirm]    = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showPw,     setShowPw]     = useState(false);
  const [showCf,     setShowCf]     = useState(false);
  const [username,       setUsername]       = useState('');
  const [usernameStatus, setUsernameStatus] = useState<'idle'|'checking'|'available'|'taken'>('idle');
  const usernameTimer = useRef<ReturnType<typeof setTimeout>|null>(null);
  const [localError, setLocalError] = useState<string|null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({});
  const strength = getStrength(password);

  // Plan
  const [plans,        setPlans]        = useState<ApiPlan[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [plansError,   setPlansError]   = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<string|null>(null);
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);

  // Register submit
  const [submitting, setSubmitting] = useState(false);

  // Payment
  const [payLoading, setPayLoading] = useState(false);
  const [payError,   setPayError]   = useState<string|null>(null);
  const [cardName,   setCardName]   = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc,    setCardCvc]    = useState('');

  // Wizard
  const [wizardStep, setWizardStep] = useState(0);
  const profileSteps = role ? getStepsForRole(role) : [];

  function fetchPlans() {
    if (!role) return;
    setPlansLoading(true);
    setPlansError(false);
    api.get<{ plans: ApiPlan[] }>(`/subscriptions/plans?role=${role}`)
      .then(res => setPlans(res.plans ?? []))
      .catch(() => { setPlansError(true); setPlans([]); })
      .finally(() => setPlansLoading(false));
  }

  useEffect(() => {
    if (phase !== 'plan' || !role) return;
    fetchPlans();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, role]);

  // Progress
  // New order: role(0) → details(1) → wizard(2..N) → plan(N+1, paid) → payment(N+2, paid)
  const needsPlan    = role ? !FREE_ROLES.has(role) : false;
  const wizardOffset = 2; // role + details come first
  const totalSteps   = wizardOffset + profileSteps.length + (needsPlan ? 2 : 0);
  const currentIndex =
    phase === 'role'    ? 0 :
    phase === 'details' ? 1 :
    phase === 'wizard'  ? wizardOffset + wizardStep :
    phase === 'plan'    ? wizardOffset + profileSteps.length :
                          wizardOffset + profileSteps.length + 1; // payment
  const progressPct  = totalSteps > 1 ? Math.round((currentIndex / (totalSteps - 1)) * 100) : 100;
  const displayError = localError ?? authError;

  // Rail: role -> details -> verify. Anything past the OTP modal stays on node 3.
  const railIndex = phase === 'role' || phase === 'workerGoal' ? 0 : phase === 'details' && !showOtp ? 1 : 2;
  const isProvider = role === UserRole.PROVIDER;

  // The dashboard layout holds a Provider on profile/plan setup until ACTIVE, so remember the goal
  // and go where the account is allowed to go; the dashboard offers "Continue" once setup is done.
  function goToGoal(g: { title: string; href: string }) {
    try { localStorage.setItem('shiftify_provider_goal', JSON.stringify({ title: g.title, href: g.href })); } catch { /* ignore */ }
    router.replace(g.href);
  }

  function handleRoleNext() {
    if (!role) return;
    clearError(); setLocalError(null);
    setPhase(role === UserRole.SUPPORT_WORKER || role === UserRole.COORDINATOR ? 'workerGoal' : 'details');
  }

  function handleUsernameBlur() {
    const val = username.trim();
    if (!val || val.length < 3) return;
    if (usernameTimer.current) clearTimeout(usernameTimer.current);
    usernameTimer.current = setTimeout(async () => {
      setUsernameStatus('checking');
      try {
        const res = await api.get<{ available: boolean }>(`/auth/check-username?username=${encodeURIComponent(val)}`);
        setUsernameStatus(res.available ? 'available' : 'taken');
      } catch { setUsernameStatus('idle'); }
    }, 3000);
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setLocalError(null); clearError(); setFieldErrors({});

    // ── Client-side field validation ─────────────────────────────────────────
    const errs: Record<string,string> = {};
    if (!firstName.trim())    errs.firstName = 'First name is required.';
    if (!lastName.trim())     errs.lastName  = 'Last name is required.';
    if (!username.trim())     errs.username  = 'Username is required.';
    else if (username.trim().length < 3) errs.username = 'Username must be at least 3 characters.';
    else if (usernameStatus === 'taken') errs.username = 'That username is already taken. Please choose another.';

    const cleanPhone = phone.trim().replace(/\s+/g, '');
    if (!cleanPhone) {
      errs.phone = 'Phone number is required.';
    } else if (!/^(?:(?:\+?61|0)[23478]\d{8}|1300\d{6}|1800\d{6}|13\d{4})$/.test(cleanPhone)) {
      errs.phone = 'Please enter a valid Australian phone number (e.g. 0412 345 678, 02 9876 5432, or 1300 776 246).';
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }

    if (!password)            errs.password = 'Password is required.';
    else if (password.length < 8) errs.password = 'Password must be at least 8 characters.';
    if (password && password !== confirm) errs.confirm = 'Passwords do not match.';
    if (!termsChecked) errs.terms = 'You must agree to the Terms and Privacy Policy to continue.';

    if (role === UserRole.PROVIDER) {
      if (!email.trim()) errs.email = 'Work email is required.';
      if (!businessName.trim()) errs.businessName = 'Business or trading name is required.';
      const abnDigits = abn.replace(/\s/g, '');
      if (!/^\d{11}$/.test(abnDigits)) errs.abn = 'Enter your 11-digit ABN.';
      if (!regStatus) errs.regStatus = 'Choose your NDIS registration status.';
      if (regStatus === 'REGISTERED' && !ndisNumber.trim()) errs.ndisNumber = 'Enter your NDIS registration number.';
      if (!conductChecked) errs.conduct = 'You must accept the Provider Code of Conduct.';
      if (!authRepChecked) errs.authRep = 'Confirm you are authorised to represent this business.';
    }
    if (role === UserRole.SUPPORT_WORKER) {
      if (!email.trim()) errs.email = 'Email is required.';
    }
    if (role === UserRole.PARTICIPANT && arrWho === 'SOMEONE_ELSE') {
      if (!arrRel)           errs.arrRel  = 'Choose your relationship to the person.';
      if (!arrName.trim())   errs.arrName = "Enter the participant's preferred name.";
      if (!arrAge)           errs.arrAge  = "Choose the participant's age group.";
    }

    if (Object.keys(errs).length > 0) { setFieldErrors(errs); return; }

    setSubmitting(true);
    try {
      const res = await registerUser({ role: role!, name: `${firstName.trim()} ${lastName.trim()}`, password, email: email||undefined, phone: cleanPhone, username: username.trim(), ...(referralCode.trim() ? { referralCode: referralCode.trim() } : {}) });
      if (res._dev_code) {
        setDevCode(res._dev_code);
        sessionStorage.setItem('shiftify_dev_otp', res._dev_code);
      }
      if (role === UserRole.PARTICIPANT) {
        // Carried into the first request so the person is not asked again.
        try {
          if (arrWho === 'SOMEONE_ELSE') localStorage.setItem('shiftify_participant_arrangement', JSON.stringify({ name: arrName.trim(), ageGroup: arrAge, relationship: arrRel }));
          else localStorage.removeItem('shiftify_participant_arrangement');
        } catch { /* ignore */ }
      }
      setShowOtp(true);
    } catch (err) {
      // If backend returned field-level details, map them to inline errors
      if (err instanceof Error && 'details' in err && Array.isArray((err as any).details)) {
        const backendErrs: Record<string,string> = {};
        ((err as any).details as { path: string; message: string }[]).forEach(d => {
          if (d.path) backendErrs[d.path] = d.message;
        });
        if (Object.keys(backendErrs).length > 0) setFieldErrors(backendErrs);
      }
      // authError banner is already set by the store
    }
    finally { setSubmitting(false); }
  }

  function handleOtpDigit(idx: number, val: string) {
    const d = val.replace(/\D/g,'').slice(-1);
    const next = [...otpDigits]; next[idx] = d; setOtpDigits(next);
    if (d && idx < 5) otpRefs.current[idx+1]?.focus();
  }
  function handleOtpKey(idx: number, e: React.KeyboardEvent) {
    if (e.key==='Backspace' && !otpDigits[idx] && idx>0) otpRefs.current[idx-1]?.focus();
  }
  function handleOtpPaste(e: React.ClipboardEvent) {
    const digits = e.clipboardData.getData('text').replace(/\D/g,'').slice(0,6);
    if (digits.length===6) { setOtpDigits(digits.split('')); otpRefs.current[5]?.focus(); }
  }

  async function handleOtpVerify() {
    const code = otpDigits.join('');
    if (code.length < 6) { setOtpError('Enter all 6 digits.'); return; }
    setOtpError(null); setOtpLoading(true);
    try {
      await api.post('/auth/verify/confirm', { channel:'phone', code });
      // Mark phone verified in store immediately — silentInit() returns early when
      // accessToken is already set, so we update the flag directly.
      useAuthStore.getState().markPhoneVerified();
      // Activate free roles immediately after OTP; paid roles activate after payment
      if (FREE_ROLES.has(role!)) {
        await api.post('/subscriptions/activate', {});
        const current = useAuthStore.getState().user;
        if (current) useAuthStore.setState({ user: { ...current, status: UserStatus.ACTIVE } });
      } else if (role === UserRole.SUPPORT_WORKER) {
        // A Support Worker starts on the free account (10 once-only introductory Connect actions) — no plan screen before the dashboard.
        try {
          const r = await api.get<{ plans: ApiPlan[] }>('/subscriptions/plans?role=SUPPORT_WORKER');
          const free = (r.plans ?? []).find(pl => !pl.isAddOn && planPrice(pl) === 0);
          if (free) {
            await api.post('/subscriptions/activate', { planId: free.id });
            const current = useAuthStore.getState().user;
            if (current) useAuthStore.setState({ user: { ...current, status: UserStatus.ACTIVE } });
          }
        } catch { /* the Membership page can still activate the free account */ }
      }
      setShowOtp(false);

      // Provider: persist the business identity captured on the signup form (PR-S01/S02).
      if (role === UserRole.PROVIDER) {
        try {
          await upsertProfile(UserRole.PROVIDER, {
            businessName: businessName.trim(),
            abn: abn.replace(/\s/g, ''),
            ndisRegistered: regStatus === 'REGISTERED',
            ...(regStatus === 'REGISTERED' ? { ndisProviderNumber: ndisNumber.trim() } : {}),
            ...(regStatus === 'PENDING' ? { ndisAuditStatus: 'REGISTRATION_PENDING' } : {}),
          });
        } catch (e) {
          // A second account for the same ABN must not get its own business or its own introductory allowance.
          if (e instanceof ApiError && e.status === 409) setExistingBusiness(true);
        }
      }

      // Guest job-post draft saved before registering — send them back to finish
      // posting instead of the profile page. See [[guest-draft-job-post-design]].
      // Only a draft started for this account's role is carried over — a Support Worker or Provider
      // signing up on the same device never inherits someone's participant request.
      const draft = peekResumableDraft(role);
      if (draft) {
        // Carries the suburb they already typed into the posting form, so the post is not blocked on "Add your suburb".
        await carryDraftLocationToAccount(draft);
        router.replace(draftReviewPath(draft));
        return;
      }

      if (role === UserRole.PROVIDER) { setPhase('goal'); return; }
      if (role === UserRole.SUPPORT_WORKER) { router.replace('/profile/build'); return; }

      // Registration ends here — role/details/OTP only. Push straight to /profile
      // for every role (including Participant, who is already ACTIVE by this point
      // and would otherwise skip the dashboard-layout gate entirely). Remaining
      // profile fields, plan selection, and payment happen post-registration.
      router.replace('/profile');
    } catch (err: unknown) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired code.');
    } finally { setOtpLoading(false); }
  }

  // "Change email/mobile": fix a mistyped contact without starting again. A changed number or address is unverified until confirmed.
  async function handleChangeContact() {
    const cleanPhone = newPhone.trim().replace(/\s+/g, '');
    if (!/^(?:(?:\+?61|0)[23478]\d{8}|1300\d{6}|1800\d{6}|13\d{4})$/.test(cleanPhone)) { setOtpError('Please enter a valid Australian phone number.'); return; }
    if (newEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) { setOtpError('Please enter a valid email address.'); return; }
    setContactSaving(true); setOtpError(null);
    try {
      await api.patch('/users/me', { phone: cleanPhone, ...(newEmail.trim() ? { email: newEmail.trim() } : {}) });
      setPhone(cleanPhone); if (newEmail.trim()) setEmail(newEmail.trim());
      setChangingContact(false);
      await handleOtpResend();
    } catch (e) { setOtpError(e instanceof Error ? e.message : 'Could not update your details.'); }
    finally { setContactSaving(false); }
  }

  async function handleOtpResend() {
    setOtpResent(false); setOtpError(null);
    try {
      const res = await api.post<{ _dev_code?: string }>('/auth/verify/resend', { channel:'phone' });
      setOtpResent(true);
      if (res._dev_code) {
        setDevCode(res._dev_code);
        sessionStorage.setItem('shiftify_dev_otp', res._dev_code);
      }
    }
    catch { setOtpError('Could not resend. Please try again.'); }
  }

  function handlePlanNext() {
    if (!selectedPlan) return;
    setPhase('payment');
  }

  function validateCard(): string | null {
    if (!cardName.trim()) return 'Enter the name on the card.';
    const digits = cardNumber.replace(/\s/g, '');
    if (!/^\d{13,19}$/.test(digits)) return 'Enter a valid card number.';
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) return 'Expiry must be in MM/YY format.';
    if (!/^\d{3,4}$/.test(cardCvc.trim())) return 'Enter a valid CVC.';
    return null;
  }

  async function handlePayment() {
    setPayError(null);
    const cardErr = validateCard();
    if (cardErr) { setPayError(cardErr); return; }
    setPayLoading(true);
    try {
      await api.post('/subscriptions/activate', { planId: selectedPlan, addOnPlanIds: selectedAddOns });
      // Directly update store status to ACTIVE.
      // setApiToken(null)+silentInit() doesn't work here: silentInit returns early
      // when store.accessToken is already set, leaving status=PENDING and causing
      // the dashboard layout to redirect back to /setup/verify.
      const current = useAuthStore.getState().user;
      if (current) {
        useAuthStore.setState({ user: { ...current, status: UserStatus.ACTIVE } });
      }
      store.resetWizard(); // clear wizard draft
      router.replace('/dashboard'); // registration complete → go to dashboard
    } catch (err: unknown) {
      setPayError(err instanceof Error ? err.message : 'Payment failed. Please try again.');
    } finally { setPayLoading(false); }
  }

  const handleWizardSave = useCallback(async (data: Record<string,unknown>) => {
    store.mergeFormData(data);
    const merged = { ...store.formData, ...data, profileStep: wizardStep+1 } as Record<string, unknown>;
    const { availability, ...profileFields } = merged;
    const payload = sanitisePayload(profileFields);
    await upsertProfile(role!, payload);
    const stepSchema = getStepsForRole(role!)[wizardStep]?.schema as unknown as { shape?: Record<string, unknown> };
    if (stepSchema?.shape?.availability && Array.isArray(availability)) {
      await replaceAvailabilitySlots(availability as AvailabilitySlotPayload[]);
    }
    store.markStepSaved(wizardStep);
    store.setLastSaved();
    const total = getStepsForRole(role!).length;
    if (wizardStep >= total-1) {
      store.resetWizard();
      // Free roles go straight to dashboard; paid roles select a plan next
      if (FREE_ROLES.has(role!)) router.replace('/dashboard');
      else setPhase('plan');
    } else {
      setWizardStep(s => s+1);
    }
  }, [role, wizardStep, store, router]);

  function handleWizardBack() {
    if (wizardStep > 0) { setWizardStep(s => s-1); return; }
    setPhase('details'); // back to details from first wizard step
  }

  function handleWizardSkip() {
    const total = getStepsForRole(role!).length;
    if (wizardStep >= total-1) {
      store.resetWizard();
      // Free roles go straight to dashboard; paid roles still need to select a plan.
      if (FREE_ROLES.has(role!)) router.replace('/dashboard');
      else setPhase('plan');
    } else {
      setWizardStep(s => s+1);
    }
  }

  const selectedPlanData = plans.find(p => p.id === selectedPlan);

  const roleLabel = ROLE_CARDS.find(r => r.value === role)?.label ?? '';

  // The ink header carries the step title, so no phase repeats it in the body.
  const panelTitle =
    phase === 'role'    ? 'How will you use Shiftify?' :
    phase === 'workerGoal' ? (role === UserRole.COORDINATOR ? 'What would you like to do first?' : 'What would you like to do?') :
    phase === 'details' ? (role === UserRole.PROVIDER ? 'Create your Provider account' : role === UserRole.SUPPORT_WORKER ? 'Create account' : `${roleLabel} details`) :
    phase === 'goal'    ? 'What do you want to do first?' :
    phase === 'wizard'  ? (profileSteps[wizardStep]?.title ?? 'Your profile') :
    phase === 'plan'    ? 'Choose your plan' :
                          'Payment details';

  const goBack =
    phase === 'workerGoal' ? () => { setWorkerGoal(''); setPhase('role'); } :
    phase === 'details' ? () => { setPhase(role === UserRole.SUPPORT_WORKER || role === UserRole.COORDINATOR ? 'workerGoal' : 'role'); clearError(); setLocalError(null); } :
    phase === 'payment' ? () => setPhase('plan') :
    phase === 'wizard'  ? handleWizardBack :
                          null;

  return (
    <AuthLayout mode="register" variant="centered" maxWidth={880} flush>

      <header className="auth-panel-head">
        <div className="auth-panel-head-top">
          {goBack && (
            <button type="button" className="auth-back-ink" onClick={goBack} aria-label="Back to the previous step">
              <i className="bi bi-arrow-left" aria-hidden="true" />
            </button>
          )}
          <h1 className="auth-panel-title auth-panel-head-copy">{panelTitle}</h1>
          <span className="auth-panel-count">
            Step {railIndex + 1} <em>/ {RAIL_STEPS.length}</em>
          </span>
        </div>

        <ol className="auth-steps" aria-label="Registration progress">
          {RAIL_STEPS.map((label, i) => (
            <li
              key={label}
              className={`auth-step ${i < railIndex ? 'is-done' : i === railIndex ? 'is-current' : 'is-next'}`}
              aria-current={i === railIndex ? 'step' : undefined}
            >
              <span className="auth-step-bar" />
              <span className="auth-step-name">{label}</span>
            </li>
          ))}
        </ol>
      </header>

      <div className="auth-panel-body">

      {(phase === 'wizard' || phase === 'plan' || phase === 'payment') && (
        <div style={{marginBottom:18}}>
          <div style={{display:'flex',justifyContent:'space-between',marginBottom:7}}>
            <span style={{fontSize:11.5,fontWeight:700,color:'var(--clr-text)'}}>Step {currentIndex+1} of {totalSteps}</span>
          </div>
          <div style={{height:4,background:'var(--td-grey)',borderRadius:4,overflow:'hidden'}}>
            <div style={{height:'100%',width:`${progressPct}%`,background:'var(--clr-primary)',borderRadius:4,transition:'width 0.4s ease'}} />
          </div>
        </div>
      )}

      {/* ROLE */}
      {phase === 'role' && (
        <>
          {savedRequest && (
            <p className="auth-panel-intro" style={{ fontWeight: 600 }}>
              Your {TIER_META[savedRequest.tier].label} request is saved. Create your free account and you will come straight back to review and post it.
            </p>
          )}
          <p className="auth-panel-intro">Pick the option that describes you — you can change this later.</p>

          <div className="auth-role-grid" role="radiogroup" aria-label="Account type">
            {ROLE_CARDS.map(card => {
              const sel = role===card.value;
              return (
                <button key={card.value} type="button" role="radio" aria-checked={sel} onClick={() => setRole(card.value)}
                  className={`auth-role-card${sel ? ' is-sel' : ''}`}>
                  <span className="auth-role-card__icon"><i className={`bi ${card.icon}`} aria-hidden="true" /></span>
                  <span style={{flex:1,minWidth:0}}>
                    <span style={{display:'block',fontSize:15,fontWeight: 600,color:'var(--clr-text)',letterSpacing:-0.25}}>{card.label}</span>
                    <span style={{display:'block',fontSize:12,color:'var(--clr-muted)',marginTop:2,lineHeight:1.35}}>{card.tagline}</span>
                  </span>
                  <span className="auth-role-card__radio"><i className="bi bi-check-lg" aria-hidden="true" /></span>
                </button>
              );
            })}
          </div>

          <button type="button" disabled={!role} onClick={handleRoleNext} className="btn-shiftify"
            style={{width:'100%',height:'var(--auth-btn-h)',fontSize:15,fontWeight:700,marginTop:'clamp(14px, 2.2vh, 22px)',justifyContent:'center',opacity:role?1:0.45,cursor:role?'pointer':'not-allowed'}}>
            {role === UserRole.PROVIDER ? 'Continue as Provider' : 'Continue'}
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </button>
        </>
      )}

      {/* WORKER GOAL (Support Worker Window 2) */}
      {phase === 'workerGoal' && (
        <>
          <p className="auth-panel-intro">Tell us what you want to do first. You can do all of these later.</p>
          <div className="auth-role-grid" role="radiogroup" aria-label="What would you like to do?">
            {(role === UserRole.COORDINATOR ? COORDINATOR_GOALS : WORKER_GOALS).map(g => {
              const sel = workerGoal === g.key;
              return (
                <button key={g.key} type="button" role="radio" aria-checked={sel} onClick={() => setWorkerGoal(g.key)}
                  className={`auth-role-card${sel ? ' is-sel' : ''}`}>
                  <span className="auth-role-card__icon"><i className={`bi ${g.icon}`} aria-hidden="true" /></span>
                  <span style={{flex:1,minWidth:0}}>
                    <span style={{display:'block',fontSize:15,fontWeight: 600,color:'var(--clr-text)',letterSpacing:-0.25}}>{g.title}</span>
                    <span style={{display:'block',fontSize:12,color:'var(--clr-muted)',marginTop:2,lineHeight:1.35}}>{g.text}</span>
                  </span>
                  <span className="auth-role-card__radio"><i className="bi bi-check-lg" aria-hidden="true" /></span>
                </button>
              );
            })}
          </div>
          <button type="button" disabled={!workerGoal} className="btn-shiftify"
            onClick={() => {
              const g = (role === UserRole.COORDINATOR ? COORDINATOR_GOALS : WORKER_GOALS).find(x => x.key === workerGoal);
              if (g) { try { localStorage.setItem(role === UserRole.COORDINATOR ? 'shiftify_coordinator_goal' : 'shiftify_worker_goal', JSON.stringify({ title: g.title, href: g.href })); } catch { /* ignore */ } }
              setPhase('details');
            }}
            style={{width:'100%',height:'var(--auth-btn-h)',fontSize:15,fontWeight:700,marginTop:'clamp(14px, 2.2vh, 22px)',justifyContent:'center',opacity:workerGoal?1:0.45,cursor:workerGoal?'pointer':'not-allowed'}}>
            Continue
            <i className="bi bi-arrow-right" aria-hidden="true" />
          </button>
        </>
      )}

      {/* DETAILS */}
      {phase === 'details' && (
        <>
          <form onSubmit={handleRegister} noValidate className="auth-form">
            {role === UserRole.PARTICIPANT && (
              <div style={{marginBottom:12}}>
                <label style={lbl}>Who are you arranging support for?</label>
                <div style={{display:'flex',gap:16,marginBottom:6}}>
                  {([['ME','Myself'],['SOMEONE_ELSE','Someone else']] as const).map(([v,l]) => (
                    <label key={v} style={{display:'flex',alignItems:'center',gap:6,fontSize:14,cursor:'pointer'}}>
                      <input type="radio" name="arrWho" checked={arrWho===v} onChange={()=>setArrWho(v)} /> {l}
                    </label>
                  ))}
                </div>
                {arrWho === 'SOMEONE_ELSE' && (
                  <div style={{display:'grid',gap:10}}>
                    <div>
                      <label style={lbl}>Your relationship</label>
                      <select value={arrRel} onChange={e=>{setArrRel(e.target.value);setFieldErrors(p=>({...p,arrRel:''}));}} style={inp}>
                        <option value="">Select…</option>
                        <option value="Parent or family member">Parent or family member</option>
                        <option value="Nominee">Nominee</option>
                        <option value="Guardian">Guardian</option>
                        <option value="Support Coordinator">Support Coordinator</option>
                        <option value="Other authorised representative">Other authorised representative</option>
                      </select>
                      {fieldErrors.arrRel && <p style={err}>{fieldErrors.arrRel}</p>}
                    </div>
                    <div className="auth-form-row">
                      <div>
                        <label style={lbl}>Participant preferred name</label>
                        <input type="text" value={arrName} onChange={e=>{setArrName(e.target.value);setFieldErrors(p=>({...p,arrName:''}));}} placeholder="e.g. Alex" style={inp} />
                        {fieldErrors.arrName && <p style={err}>{fieldErrors.arrName}</p>}
                      </div>
                      <div>
                        <label style={lbl}>Participant age group</label>
                        <select value={arrAge} onChange={e=>{setArrAge(e.target.value);setFieldErrors(p=>({...p,arrAge:''}));}} style={inp}>
                          <option value="">Select…</option>
                          <option value="Child">Child</option>
                          <option value="Teen">Teen</option>
                          <option value="Adult">Adult</option>
                          <option value="Older adult">Older adult</option>
                        </select>
                        {fieldErrors.arrAge && <p style={err}>{fieldErrors.arrAge}</p>}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="auth-form-row">
              <div>
                <label style={lbl}>First Name</label>
                <input type="text" value={firstName} onChange={e=>{setFirstName(e.target.value);setFieldErrors(p=>({...p,firstName:''}));}} placeholder="Jane" style={{...inp,borderColor:fieldErrors.firstName?'#ef4444':undefined}} autoComplete="given-name" />
                {fieldErrors.firstName && <p style={err}>{fieldErrors.firstName}</p>}
              </div>
              <div>
                <label style={lbl}>Last Name</label>
                <input type="text" value={lastName} onChange={e=>{setLastName(e.target.value);setFieldErrors(p=>({...p,lastName:''}));}} placeholder="Smith" style={{...inp,borderColor:fieldErrors.lastName?'#ef4444':undefined}} autoComplete="family-name" />
                {fieldErrors.lastName && <p style={err}>{fieldErrors.lastName}</p>}
              </div>
            </div>

            <div className="auth-form-row">
              <div>
                <label style={lbl}>Username <span style={{color:'#ef4444'}}>*</span></label>
                <div style={{position:'relative'}}>
                  <input
                    type="text"
                    value={username}
                    onChange={e => { setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g,'')); setUsernameStatus('idle'); setFieldErrors(p=>({...p,username:''})); if (usernameTimer.current) clearTimeout(usernameTimer.current); }}
                    onBlur={handleUsernameBlur}
                    placeholder="e.g. jane.smith"
                    style={{...inp,paddingRight:76,borderColor:fieldErrors.username?'#ef4444':undefined}}
                    autoComplete="username"
                  />
                  {usernameStatus === 'checking' && <span style={{position:'absolute',right:11,top:'50%',transform:'translateY(-50%)',fontSize:10.5,color:'#64748b'}}>Checking…</span>}
                  {usernameStatus === 'available' && <span style={{position:'absolute',right:11,top:'50%',transform:'translateY(-50%)',fontSize:10.5,color:'#16a34a',fontWeight:700}}>✓ Available</span>}
                  {usernameStatus === 'taken'     && <span style={{position:'absolute',right:11,top:'50%',transform:'translateY(-50%)',fontSize:10.5,color:'#dc2626',fontWeight:700}}>✗ Taken</span>}
                </div>
                {fieldErrors.username
                  ? <p style={err}>{fieldErrors.username}</p>
                  : <p style={hint}>Lowercase letters, numbers, dots and underscores</p>}
              </div>
              <div>
                <label style={lbl}>Phone Number <span style={{color:'#ef4444'}}>*</span></label>
                <input type="tel" value={phone} onChange={e=>{setPhone(e.target.value);setFieldErrors(p=>({...p,phone:''}));}} placeholder="+61 4xx xxx xxx" style={{...inp,borderColor:fieldErrors.phone?'#ef4444':undefined}} autoComplete="tel" />
                {fieldErrors.phone && <p style={err}>{fieldErrors.phone}</p>}
              </div>
            </div>

            <div>
              {isProvider
                ? <label style={lbl}>Work email <span style={{color:'#ef4444'}}>*</span></label>
                : role === UserRole.SUPPORT_WORKER
                  ? <label style={lbl}>Email <span style={{color:'#ef4444'}}>*</span></label>
                  : <label style={lbl}>{role === UserRole.COORDINATOR ? 'Work email' : 'Email'} <span style={{fontWeight:400,color:'var(--clr-muted)'}}>(optional)</span></label>}
              <input type="email" value={email} onChange={e=>{setEmail(e.target.value);setFieldErrors(p=>({...p,email:''}));}} placeholder={isProvider ? 'you@yourbusiness.com.au' : 'you@example.com'} style={{...inp,borderColor:fieldErrors.email?'#ef4444':undefined}} autoComplete="email" />
              {fieldErrors.email && <p style={err}>{fieldErrors.email}</p>}
            </div>

            {isProvider && (
              <>
                <div className="auth-form-row">
                  <div>
                    <label style={lbl}>Business or trading name <span style={{color:'#ef4444'}}>*</span></label>
                    <input type="text" value={businessName} onChange={e=>{setBusinessName(e.target.value);setFieldErrors(p=>({...p,businessName:''}));}} placeholder="e.g. Care Partners Pty Ltd" style={{...inp,borderColor:fieldErrors.businessName?'#ef4444':undefined}} autoComplete="organization" />
                    {fieldErrors.businessName && <p style={err}>{fieldErrors.businessName}</p>}
                  </div>
                  <div>
                    <label style={lbl}>ABN <span style={{color:'#ef4444'}}>*</span></label>
                    <input type="text" inputMode="numeric" value={abn} onChange={e=>{setAbn(e.target.value.replace(/[^\d ]/g,''));setFieldErrors(p=>({...p,abn:''}));}} placeholder="11 digits" style={{...inp,borderColor:fieldErrors.abn?'#ef4444':undefined}} />
                    {fieldErrors.abn && <p style={err}>{fieldErrors.abn}</p>}
                  </div>
                </div>
                <div>
                  <label style={lbl}>NDIS registration <span style={{color:'#ef4444'}}>*</span></label>
                  <select value={regStatus} onChange={e=>{setRegStatus(e.target.value as ProviderRegStatus);setFieldErrors(p=>({...p,regStatus:''}));}} style={{...inp,borderColor:fieldErrors.regStatus?'#ef4444':undefined}}>
                    <option value="">Select…</option>
                    <option value="REGISTERED">NDIS Registered Provider</option>
                    <option value="UNREGISTERED">Not registered (plan-managed and self-managed work only)</option>
                    <option value="PENDING">Registration pending</option>
                  </select>
                  {fieldErrors.regStatus && <p style={err}>{fieldErrors.regStatus}</p>}
                </div>
                {regStatus === 'REGISTERED' && (
                  <div>
                    <label style={lbl}>NDIS registration number <span style={{color:'#ef4444'}}>*</span></label>
                    <input type="text" value={ndisNumber} onChange={e=>{setNdisNumber(e.target.value);setFieldErrors(p=>({...p,ndisNumber:''}));}} placeholder="e.g. 4050000000" style={{...inp,borderColor:fieldErrors.ndisNumber?'#ef4444':undefined}} />
                    {fieldErrors.ndisNumber && <p style={err}>{fieldErrors.ndisNumber}</p>}
                  </div>
                )}
              </>
            )}

            <div className="auth-form-row">
              <div>
                {/* Strength reads out in the label row and as a bar sitting on the
                    input's bottom edge, so typing never shifts the layout. */}
                <div style={{display:'flex',alignItems:'baseline',justifyContent:'space-between'}}>
                  <label style={lbl}>Password</label>
                  {password.length > 0 && (
                    <span style={{fontSize:10.5,fontWeight: 600,color:strength.color,marginBottom:5}}>{strength.label}</span>
                  )}
                </div>
                <div style={{position:'relative'}}>
                  <input type={showPw?'text':'password'} value={password} onChange={e=>{setPassword(e.target.value);setFieldErrors(p=>({...p,password:''}));}}
                    placeholder="Min. 8 characters" style={{...inp,paddingRight:40,borderColor:fieldErrors.password?'#ef4444':undefined}} autoComplete="new-password" />
                  <button type="button" onClick={() => setShowPw(v=>!v)} aria-label={showPw?'Hide password':'Show password'}
                    style={{position:'absolute',right:11,top:'50%',transform:'translateY(-50%)',background:'none',border:'none',cursor:'pointer',color:'var(--clr-muted)',fontSize:15,padding:0}}>
                    <i className={`bi ${showPw?'bi-eye-slash':'bi-eye'}`} />
                  </button>
                  {password.length > 0 && (
                    <div aria-hidden="true" style={{position:'absolute',left:10,right:10,bottom:2,height:3,display:'flex',gap:3,pointerEvents:'none'}}>
                      {[1,2,3].map(l => <div key={l} style={{flex:1,borderRadius:4,background:strength.level>=l?strength.color:'var(--clr-border)',transition:'background 0.2s'}} />)}
                    </div>
                  )}
                </div>
                {fieldErrors.password && <p style={err}>{fieldErrors.password}</p>}
              </div>
              <div>
                <label style={lbl}>Confirm Password</label>
                <div style={{position:'relative'}}>
                  <input type={showCf?'text':'password'} value={confirm} onChange={e=>{setConfirm(e.target.value);setFieldErrors(p=>({...p,confirm:''}));}}
                    placeholder="Repeat password" style={{...inp,paddingRight:40,borderColor:fieldErrors.confirm?'#ef4444':undefined}} autoComplete="new-password" />
                  <button type="button" onClick={() => setShowCf(v=>!v)} aria-label={showCf?'Hide password':'Show password'}
                    style={{position:'absolute',right:11,top:'50%',transform:'translateY(-50%)',background:'none',border:'none',cursor:'pointer',color:'var(--clr-muted)',fontSize:15,padding:0}}>
                    <i className={`bi ${showCf?'bi-eye-slash':'bi-eye'}`} />
                  </button>
                </div>
                {fieldErrors.confirm && <p style={err}>{fieldErrors.confirm}</p>}
              </div>
              <div>
                <label style={lbl}>Referral code (optional)</label>
                <input type="text" value={referralCode} onChange={e=>setReferralCode(e.target.value.toUpperCase())} placeholder="e.g. SHF-AB12CD" style={inp} autoComplete="off" />
              </div>
            </div>

            {displayError && (
              <div style={{background:'#FFF0F0',border:'1px solid #FFCDD2',borderRadius:10,padding:'8px 12px',fontSize:12.5,color:'#C62828',fontWeight:500}}>
                {displayError}
              </div>
            )}

            <label style={{display:'flex',alignItems:'center',gap:8,fontSize:11,color:'var(--clr-muted)',lineHeight:1.4,cursor:'pointer',marginTop:1}}>
              <input type="checkbox" checked={termsChecked}
                onChange={e => { setTermsChecked(e.target.checked); setFieldErrors(p=>({...p,terms:''})); }}
                style={{flexShrink:0,accentColor:'var(--clr-primary)'}} />
              <span>
                I agree to the{' '}
                <Link href="/terms" style={{color:'var(--clr-primary)',textDecoration:'none',fontWeight:700}}>Terms</Link>{' '}and{' '}
                <Link href="/privacy" style={{color:'var(--clr-primary)',textDecoration:'none',fontWeight:700}}>Privacy Policy</Link>.
              </span>
            </label>
            {fieldErrors.terms && <p style={{...err,margin:0}}>{fieldErrors.terms}</p>}

            {isProvider && (
              <>
                <label style={{display:'flex',alignItems:'center',gap:8,fontSize:11,color:'var(--clr-muted)',lineHeight:1.4,cursor:'pointer'}}>
                  <input type="checkbox" checked={conductChecked} onChange={e=>{setConductChecked(e.target.checked);setFieldErrors(p=>({...p,conduct:''}));}} style={{flexShrink:0,accentColor:'var(--clr-primary)'}} />
                  <span>I accept the Shiftify Provider Code of Conduct.</span>
                </label>
                {fieldErrors.conduct && <p style={{...err,margin:0}}>{fieldErrors.conduct}</p>}
                <label style={{display:'flex',alignItems:'center',gap:8,fontSize:11,color:'var(--clr-muted)',lineHeight:1.4,cursor:'pointer'}}>
                  <input type="checkbox" checked={authRepChecked} onChange={e=>{setAuthRepChecked(e.target.checked);setFieldErrors(p=>({...p,authRep:''}));}} style={{flexShrink:0,accentColor:'var(--clr-primary)'}} />
                  <span>I am authorised to represent this business on Shiftify.</span>
                </label>
                {fieldErrors.authRep && <p style={{...err,margin:0}}>{fieldErrors.authRep}</p>}
              </>
            )}

            <button type="submit" disabled={submitting} className="btn-shiftify"
              style={{width:'100%',height:'var(--auth-btn-h)',fontSize:15,fontWeight:700,marginTop:2,opacity:submitting?0.7:1,cursor:submitting?'not-allowed':'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
              {submitting && <span style={{width:15,height:15,border:'2px solid rgba(255,255,255,0.4)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin 0.7s linear infinite',flexShrink:0}} />}
              {submitting ? 'Creating account...' : isProvider ? 'Create Provider Account' : 'Create Account'}
            </button>
          </form>
        </>
      )}

      {/* GOAL (Provider only, PR-S03) */}
      {phase === 'goal' && (
        <>
          {existingBusiness && (
            <div className="rounded-md bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800" style={{ marginBottom: 14 }}>
              A Provider business with this ABN is already on Shiftify, so a second business and a second introductory allowance cannot be created.
              Ask that organisation&apos;s administrator to add you as an administrator (Organisation &amp; branches). Until they approve you, this account stays a draft.
              <div style={{ marginTop: 8 }}>
                {joinState === 'sent'
                  ? <strong>Request sent — the organisation&apos;s owner has been notified.</strong>
                  : <button type="button" onClick={requestJoin} disabled={joinState === 'sending'} style={{ fontWeight: 700, textDecoration: 'underline', background: 'none', border: 0, cursor: 'pointer', color: 'inherit', padding: 0 }}>
                      {joinState === 'sending' ? 'Sending…' : joinState === 'error' ? 'Could not send — try again' : 'Request to join this organisation'}
                    </button>}
              </div>
            </div>
          )}
          <p className="auth-panel-intro">Your account is verified. Pick where to start — you can do all of these later.</p>
          <div style={{display:'grid',gap:10}}>
            {PROVIDER_GOALS.map(g => (
              <button key={g.href} type="button" onClick={() => goToGoal(g)} className="auth-role-card" style={{textAlign:'left'}}>
                <span className="auth-role-card__icon"><i className={`bi ${g.icon}`} aria-hidden="true" /></span>
                <span style={{flex:1,minWidth:0}}>
                  <span style={{display:'block',fontSize:15,fontWeight: 600,color:'var(--clr-text)'}}>{g.title}</span>
                  <span style={{display:'block',fontSize:12,color:'var(--clr-muted)',marginTop:2}}>{g.text}</span>
                </span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => router.replace('/profile')} className="btn-shiftify"
            style={{width:'100%',height:'var(--auth-btn-h)',fontSize:14,fontWeight:700,marginTop:14,justifyContent:'center',background:'transparent',color:'var(--clr-text)',border:'1.5px solid var(--clr-border)'}}>
            Set up my business profile first
          </button>
        </>
      )}

      {/* PLAN */}
      {phase === 'plan' && (
        <>
          <p className="auth-panel-intro">All plans include a 14-day free trial. Cancel anytime.</p>

          {plansLoading && (
            <div style={{textAlign:'center',color:'var(--clr-muted)',padding:40,display:'flex',alignItems:'center',justifyContent:'center',gap:10}}>
              <div style={{width:18,height:18,border:'2px solid var(--clr-primary)',borderTopColor:'transparent',borderRadius:'50%',animation:'spin 0.8s linear infinite'}} />
              Loading plans...
            </div>
          )}

          {!plansLoading && plansError && (
            <div style={{textAlign:'center',padding:32,color:'var(--clr-muted)',fontSize:14}}>
              <i className="bi bi-exclamation-circle" style={{fontSize:32,color:'#f59e0b',display:'block',marginBottom:12}} />
              <p style={{marginBottom:16,fontWeight:600}}>Could not load plans.</p>
              <p style={{marginBottom:20,fontSize:13}}>Please check your connection and try again.</p>
              <button type="button" className="btn-shiftify" onClick={fetchPlans}
                style={{height:44,padding:'0 28px',fontSize:14,fontWeight:700}}>
                Retry
              </button>
            </div>
          )}

          {!plansLoading && !plansError && plans.length === 0 && (
            <div style={{textAlign:'center',padding:32,color:'var(--clr-muted)',fontSize:14}}>
              <i className="bi bi-info-circle" style={{fontSize:32,color:'#94a3b8',display:'block',marginBottom:12}} />
              <p style={{marginBottom:8,fontWeight:600}}>No plans available.</p>
              <p style={{fontSize:13}}>Contact support if this persists.</p>
            </div>
          )}

          {!plansLoading && plans.length > 0 && (
            <>
              <div style={{display:'flex',flexDirection:'column',gap:12}}>
                {plans.filter(p => !p.isAddOn).map(plan => {
                  const sel = selectedPlan===plan.id;
                  return (
                    <button key={plan.id} type="button" onClick={() => setSelectedPlan(plan.id)}
                      style={{display:'flex',alignItems:'center',gap:14,width:'100%',padding:16,borderRadius:'var(--card-radius)',border:sel?'2px solid var(--clr-primary)':'1.5px solid var(--clr-border)',background:sel?'rgba(194,24,91,0.04)':'#fff',cursor:'pointer',textAlign:'left',transition:'all 0.18s',position:'relative',overflow:'hidden'}}>
                      {plan.popular && (
                        <div style={{position:'absolute',top:10,right:12,background:'var(--clr-primary)',color:'#fff',fontSize:9,fontWeight: 600,borderRadius:100,padding:'2px 8px',textTransform:'uppercase',letterSpacing:0.5}}>Popular</div>
                      )}
                      <div style={{flex:1}}>
                        <div style={{fontSize:13,fontWeight:700,color:'var(--clr-text)',marginBottom:2}}>{planLabel(plan)}</div>
                        <div style={{fontFamily:'var(--font-display)',fontSize:24,fontWeight: 600,color:sel?'var(--clr-primary)':'var(--clr-text)',lineHeight:1}}>
                          ${planPrice(plan).toFixed(2)}<span style={{fontSize:12,fontWeight:500,color:'var(--clr-muted)'}}>{plan.period ?? '/mo'}</span>
                        </div>
                        {(plan.features?.length ?? 0) > 0 && (
                          <div style={{fontSize:11,color:'var(--clr-muted)',marginTop:4}}>{plan.features?.slice(0,2).join(' · ')}</div>
                        )}
                      </div>
                      <div style={{width:20,height:20,borderRadius:'50%',flexShrink:0,border:sel?'2px solid var(--clr-primary)':'2px solid var(--clr-border)',background:sel?'var(--clr-primary)':'#fff',display:'flex',alignItems:'center',justifyContent:'center'}}>
                        {sel && <i className="bi bi-check-lg" style={{color:'#fff',fontSize:11}} />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {plans.some(p => p.isAddOn) && (
                <div style={{marginTop:20}}>
                  <div style={{fontSize:11,fontWeight:700,color:'var(--clr-muted)',textTransform:'uppercase',letterSpacing:0.6,marginBottom:10}}>Optional add-ons</div>
                  <div style={{display:'flex',flexDirection:'column',gap:10}}>
                    {plans.filter(p => p.isAddOn).map(addOn => {
                      const checked = selectedAddOns.includes(addOn.id);
                      return (
                        <label key={addOn.id} style={{display:'flex',alignItems:'center',gap:12,width:'100%',padding:14,borderRadius:'var(--card-radius)',border:checked?'2px solid var(--clr-primary)':'1.5px solid var(--clr-border)',background:checked?'rgba(194,24,91,0.04)':'#fff',cursor:'pointer'}}>
                          <input type="checkbox" checked={checked} onChange={() => setSelectedAddOns(prev => checked ? prev.filter(id => id !== addOn.id) : [...prev, addOn.id])}
                            style={{width:18,height:18,accentColor:'var(--clr-primary)',flexShrink:0}} />
                          <div style={{flex:1}}>
                            <div style={{fontSize:13,fontWeight:700,color:'var(--clr-text)'}}>{planLabel(addOn)}</div>
                            {(addOn.features?.length ?? 0) > 0 && (
                              <div style={{fontSize:11,color:'var(--clr-muted)',marginTop:2}}>{addOn.features?.join(' · ')}</div>
                            )}
                          </div>
                          <div style={{fontFamily:'var(--font-display)',fontSize:14,fontWeight: 600,color:'var(--clr-primary)',flexShrink:0}}>
                            +${planPrice(addOn).toFixed(2)}{addOn.period ?? '/mo'}
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <button type="button" disabled={!selectedPlan} onClick={handlePlanNext} className="btn-shiftify"
                style={{width:'100%',height:46,fontSize:15,fontWeight:700,marginTop:20,opacity:selectedPlan?1:0.5,cursor:selectedPlan?'pointer':'not-allowed'}}>
                Continue to Payment
              </button>
            </>
          )}
        </>
      )}

      {/* PAYMENT */}
      {phase === 'payment' && (
        <>
          {selectedPlanData && (
            <p className="auth-panel-intro">
              {planLabel(selectedPlanData)} &mdash; ${planPrice(selectedPlanData).toFixed(2)}{selectedPlanData.period ?? '/mo'}
            </p>
          )}

          {/* Plan summary */}
          {selectedPlanData && (
            <div style={{background:'var(--clr-surface)',borderRadius:12,padding:'16px 20px',marginBottom:16}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
                <div>
                  <div style={{fontSize:14,fontWeight:700,color:'var(--clr-text)'}}>{planLabel(selectedPlanData)}</div>
                  <div style={{fontSize:12,color:'var(--clr-muted)',marginTop:2}}>Billed monthly — cancel anytime</div>
                </div>
                <div style={{textAlign:'right'}}>
                  <div style={{fontFamily:'var(--font-display)',fontSize:20,fontWeight: 600,color:'var(--clr-primary)'}}>
                    ${planPrice(selectedPlanData).toFixed(2)}
                  </div>
                  <div style={{fontSize:11,color:'var(--clr-muted)'}}>{selectedPlanData.period ?? '/mo'}</div>
                </div>
              </div>

              {selectedAddOns.length > 0 && (
                <div style={{marginTop:12,paddingTop:12,borderTop:'1px solid var(--clr-border)',display:'flex',flexDirection:'column',gap:6}}>
                  {plans.filter(p => selectedAddOns.includes(p.id)).map(a => (
                    <div key={a.id} style={{display:'flex',justifyContent:'space-between',fontSize:12}}>
                      <span style={{color:'var(--clr-text)'}}>+ {planLabel(a)}</span>
                      <span style={{color:'var(--clr-muted)'}}>${planPrice(a).toFixed(2)}{a.period ?? '/mo'}</span>
                    </div>
                  ))}
                  <div style={{display:'flex',justifyContent:'space-between',fontSize:13,fontWeight:700,marginTop:2}}>
                    <span style={{color:'var(--clr-text)'}}>Total</span>
                    <span style={{color:'var(--clr-primary)'}}>
                      ${(planPrice(selectedPlanData) + plans.filter(p => selectedAddOns.includes(p.id)).reduce((sum,a)=>sum+planPrice(a),0)).toFixed(2)}/mo
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Card details (mock — no real gateway yet) */}
          <div style={{display:'flex',flexDirection:'column',gap:12,marginBottom:16}}>
            <div>
              <label style={{fontSize:12,fontWeight:600,color:'var(--clr-muted)',display:'block',marginBottom:4}}>Name on card</label>
              <input type="text" value={cardName} onChange={e=>setCardName(e.target.value)} placeholder="Jane Smith"
                style={{width:'100%',height:44,borderRadius:10,border:'1.5px solid var(--clr-border)',padding:'0 12px',fontSize:14,outline:'none'}} />
            </div>
            <div>
              <label style={{fontSize:12,fontWeight:600,color:'var(--clr-muted)',display:'block',marginBottom:4}}>Card number</label>
              <input type="text" inputMode="numeric" value={cardNumber} onChange={e=>setCardNumber(e.target.value)} placeholder="4242 4242 4242 4242"
                style={{width:'100%',height:44,borderRadius:10,border:'1.5px solid var(--clr-border)',padding:'0 12px',fontSize:14,outline:'none'}} />
            </div>
            <div style={{display:'flex',gap:12}}>
              <div style={{flex:1}}>
                <label style={{fontSize:12,fontWeight:600,color:'var(--clr-muted)',display:'block',marginBottom:4}}>Expiry (MM/YY)</label>
                <input type="text" value={cardExpiry} onChange={e=>setCardExpiry(e.target.value)} placeholder="08/27"
                  style={{width:'100%',height:44,borderRadius:10,border:'1.5px solid var(--clr-border)',padding:'0 12px',fontSize:14,outline:'none'}} />
              </div>
              <div style={{flex:1}}>
                <label style={{fontSize:12,fontWeight:600,color:'var(--clr-muted)',display:'block',marginBottom:4}}>CVC</label>
                <input type="text" inputMode="numeric" value={cardCvc} onChange={e=>setCardCvc(e.target.value)} placeholder="123"
                  style={{width:'100%',height:44,borderRadius:10,border:'1.5px solid var(--clr-border)',padding:'0 12px',fontSize:14,outline:'none'}} />
              </div>
            </div>
          </div>

          {payError && (
            <div style={{background:'#FFF0F0',border:'1px solid #FFCDD2',borderRadius:10,padding:'10px 14px',fontSize:13,color:'#C62828',marginBottom:14}}>{payError}</div>
          )}

          <button type="button" disabled={payLoading} onClick={handlePayment} className="btn-shiftify"
            style={{width:'100%',height:46,fontSize:15,fontWeight:700,opacity:payLoading?0.7:1,cursor:payLoading?'not-allowed':'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
            {payLoading && <span style={{width:15,height:15,border:'2px solid rgba(255,255,255,0.4)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin 0.7s linear infinite',flexShrink:0}} />}
            {payLoading ? 'Activating…' : selectedPlanData ? `Activate ${planLabel(selectedPlanData)}` : 'Activate Plan'}
          </button>
        </>
      )}

      {/* WIZARD */}
      {phase === 'wizard' && role && profileSteps.length > 0 && (
        <>
          <WizardStep
            key={wizardStep}
            role={role}
            stepIndex={wizardStep}
            totalSteps={profileSteps.length}
            onSave={handleWizardSave}
            onBack={handleWizardBack}
          />
        </>
      )}

      </div>{/* /auth-panel-body */}

      <footer className="auth-panel-foot">
        <span><i className="bi bi-shield-lock-fill" aria-hidden="true" />Encrypted connection</span>
        <span>
          Already have an account? <Link href="/login">Log in</Link>
        </span>
      </footer>

      {/* OTP MODAL */}
      {showOtp && (
        <div className="td-auth" style={{position:'fixed',inset:0,zIndex:9999,display:'flex',alignItems:'center',justifyContent:'center',background:'rgba(20,24,28,0.55)',backdropFilter:'blur(4px)',padding:20}}>
          <div style={{background:'#fff',border:'1px solid var(--clr-border)',borderRadius:22,padding:'36px 32px',width:'100%',maxWidth:410}}>

            <div style={{width:60,height:60,borderRadius:18,background:'var(--td-pink)',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 20px'}}>
              <i className="bi bi-phone-fill" style={{color:'#fff',fontSize:26}} />
            </div>
            <h2 style={{fontFamily:'var(--font-display)',fontSize:22,fontWeight: 600,color:'var(--clr-text)',textAlign:'center',marginBottom:6,letterSpacing:-0.4}}>{role === UserRole.SUPPORT_WORKER ? 'Verify your account' : 'Verify your phone'}</h2>
            <p style={{fontSize:13,color:'var(--clr-muted)',textAlign:'center',marginBottom:24,lineHeight:1.5}}>
              {role === UserRole.SUPPORT_WORKER ? 'Enter the verification code we sent you. ' : ''}We sent a 6-digit code to <strong>{phone}</strong>
            </p>

            {devCode && (
              <div style={{background:'#E8F5E9',border:'1px solid #A5D6A7',borderRadius:10,padding:'10px 14px',fontSize:13,color:'#2E7D32',marginBottom:20,textAlign:'center'}}>
                <span style={{fontWeight:700}}>Dev OTP: </span>
                <span style={{fontFamily:'monospace',fontWeight:700,letterSpacing:3}}>{devCode}</span>
              </div>
            )}

            <div style={{display:'flex',gap:10,justifyContent:'center',marginBottom:20}} onPaste={handleOtpPaste}>
              {otpDigits.map((d,i) => (
                <input key={i} ref={el => { otpRefs.current[i]=el; }} type="text" inputMode="numeric" maxLength={1} value={d}
                  onChange={e=>handleOtpDigit(i,e.target.value)} onKeyDown={e=>handleOtpKey(i,e)}
                  style={{width:46,height:54,textAlign:'center',fontSize:22,fontWeight:700,fontFamily:'monospace',borderRadius:10,border:d?'2px solid var(--clr-primary)':'1.5px solid var(--clr-border)',outline:'none',background:'#fff',color:'var(--clr-text)',transition:'border 0.15s'}} />
              ))}
            </div>

            {otpError && (
              <div style={{background:'#FFF0F0',border:'1px solid #FFCDD2',borderRadius:10,padding:'10px 14px',fontSize:13,color:'#C62828',marginBottom:16,textAlign:'center'}}>{otpError}</div>
            )}
            {otpResent && (
              <div style={{background:'#E8F5E9',border:'1px solid #A5D6A7',borderRadius:10,padding:'10px 14px',fontSize:13,color:'#2E7D32',marginBottom:16,textAlign:'center'}}>Code resent &mdash; check your phone.</div>
            )}

            <button type="button" disabled={otpLoading||otpDigits.join('').length<6} onClick={handleOtpVerify}
              className="btn-shiftify"
              style={{width:'100%',height:46,fontSize:15,fontWeight:700,opacity:(otpLoading||otpDigits.join('').length<6)?0.55:1,cursor:(otpLoading||otpDigits.join('').length<6)?'not-allowed':'pointer',display:'flex',alignItems:'center',justifyContent:'center',gap:8}}>
              {otpLoading && <span style={{width:15,height:15,border:'2px solid rgba(255,255,255,0.4)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin 0.7s linear infinite',flexShrink:0}} />}
              {otpLoading ? 'Verifying...' : role === UserRole.SUPPORT_WORKER ? 'Verify and continue' : 'Verify Phone'}
            </button>
            <div style={{textAlign:'center',marginTop:16,fontSize:13,color:'var(--clr-muted)'}}>
              Didn&apos;t receive it?{' '}
              <button type="button" onClick={handleOtpResend}
                style={{background:"none",border:"none",cursor:"pointer",color:"var(--clr-primary)",fontWeight:700,fontSize:13,padding:0}}>
                Resend code
              </button>
              {' · '}
              <button type="button" onClick={() => { setChangingContact(v => !v); setNewPhone(phone); setNewEmail(email); setOtpError(null); }}
                style={{background:"none",border:"none",cursor:"pointer",color:"var(--clr-primary)",fontWeight:700,fontSize:13,padding:0}}>
                Change email/mobile
              </button>
            </div>
            {changingContact && (
              <div style={{marginTop:14,display:'grid',gap:8}}>
                <input type="tel" value={newPhone} onChange={e=>setNewPhone(e.target.value)} placeholder="Mobile" style={{...inp}} aria-label="Mobile number" />
                <input type="email" value={newEmail} onChange={e=>setNewEmail(e.target.value)} placeholder="Email" style={{...inp}} aria-label="Email address" />
                <button type="button" disabled={contactSaving} onClick={handleChangeContact} className="btn-shiftify"
                  style={{width:'100%',height:42,fontSize:14,fontWeight:700,justifyContent:'center'}}>
                  {contactSaving ? 'Saving…' : 'Save and resend code'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

    </AuthLayout>
  );
}
