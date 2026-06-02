import React, { useState, useMemo, useEffect } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Select from '@radix-ui/react-select';
import * as Checkbox from '@radix-ui/react-checkbox';
import * as Progress from '@radix-ui/react-progress';
import * as Label from '@radix-ui/react-label';
import { ChevronDown, X, Plus, Trash2, Baby, Check, Loader2, AlertCircle, Star } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

// ─── Types ────────────────────────────────────────────────────────────────────

interface ChildInfo {
  id: string;
  name: string;
  age: string;
  grade: string;
  allergies: string;
  specialNeeds: string;
  interests: string[];
}

interface GuestFormData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  preferredContact: string;
  gender: string;
  maritalStatus: string;
  visitDate: string;
  serviceTime: string;
  isFirstTime: string;
  partySize: string;
  hasChildren: string;
  children: ChildInfo[];
  kidsFirstTime: string;
  kidsSpecialRequests: string;
  heardAboutUs: string;
  accessibility: string[];
  prayerRequest: string;
  questions: string;
}

interface VIPGuestModalProps {
  isOpen: boolean;
  onClose: () => void;
  churchSlug?: string;
  locationId?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

const INITIAL_FORM: GuestFormData = {
  firstName: '', lastName: '', email: '', phone: '',
  preferredContact: '', gender: '', maritalStatus: '',
  visitDate: '', serviceTime: '', isFirstTime: '', partySize: '1', hasChildren: '',
  children: [], kidsFirstTime: '', kidsSpecialRequests: '',
  heardAboutUs: '', accessibility: [], prayerRequest: '', questions: '',
};

const GRADES = ['Kindergarten','First Grade','Second Grade','Third Grade','Fourth Grade',
  'Fifth Grade','Sixth Grade','Seventh Grade','Eighth Grade','Ninth Grade',
  'Tenth Grade','Eleventh Grade','Twelfth Grade'];

const INTERESTS = ['Sports','Music','Art','Science','Reading','Games','Crafts'];
const ACCESSIBILITY_OPTIONS = ['Wheelchair Access','Hearing Loop','Large Print','Quiet Room','Sign Language','Other'];
const HEARD_ABOUT_US = ['Friend/Family','Social Media','Google Search','Drove By','Event/Outreach','Other'];

function getMinistry(age: string): string {
  const n = parseInt(age);
  if (isNaN(n)) return '';
  if (n < 2) return 'Nursery (0–23 months)';
  if (n <= 4) return 'Preschool (2–4 yrs)';
  if (n <= 10) return 'Elementary (K–5th)';
  if (n <= 13) return 'Middle School (6–8th)';
  if (n <= 18) return 'High School (9–12th)';
  return 'Adult Ministry';
}

function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length === 0) return '';
  if (d.length <= 3) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0,3)}) ${d.slice(3)}`;
  return `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6,10)}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

const SelectItem = React.forwardRef<HTMLDivElement, Select.SelectItemProps>(
  ({ children, ...props }, ref) => (
    <Select.Item
      ref={ref}
      className="px-4 py-2.5 text-sm text-[#0f172a] hover:bg-[#f8fafc] cursor-pointer outline-none data-[highlighted]:bg-[#f8fafc] data-[state=checked]:font-semibold"
      {...props}
    >
      <Select.ItemText>{children}</Select.ItemText>
    </Select.Item>
  )
);
SelectItem.displayName = 'SelectItem';

const inputCls = "w-full border border-[#d1dae6] rounded-xl px-4 py-3 text-[#0f172a] text-sm focus:outline-none focus:border-[#0f172a] focus:ring-2 focus:ring-[#0f172a]/10 transition-all duration-200";
const labelCls = "block text-sm font-medium text-[#0f172a] mb-1.5";
const selectContentCls = "bg-white border border-[#d1dae6] rounded-xl shadow-xl z-[200] overflow-hidden";

function FieldSelect({ label, value, onChange, options, placeholder, required }: {
  label: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[] | string[];
  placeholder?: string; required?: boolean;
}) {
  const normalized = (options as (string | { value: string; label: string })[]).map(o =>
    typeof o === 'string' ? { value: o, label: o } : o
  );
  return (
    <div>
      <label className={labelCls}>{label}{required && <span className="text-red-500 ml-0.5">*</span>}</label>
      <Select.Root value={value} onValueChange={onChange}>
        <Select.Trigger className={`${inputCls} flex items-center justify-between cursor-pointer`}>
          <Select.Value placeholder={placeholder || `Select ${label.toLowerCase()}`} />
          <Select.Icon><ChevronDown className="w-4 h-4 text-[#4a4949]" /></Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content className={selectContentCls} position="popper" sideOffset={4}>
            <Select.Viewport className="p-1">
              {normalized.map(o => (
                <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function VIPGuestModal({ isOpen, onClose, churchSlug, locationId }: VIPGuestModalProps) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<GuestFormData>(INITIAL_FORM);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [validationError, setValidationError] = useState('');

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);
  const withKids = form.hasChildren === 'yes';
  const totalSteps = withKids ? 4 : 3;
  const displayStep = (step === 4 && !withKids) ? 3 : step;
  const progress = status === 'success' ? 100 : (displayStep / totalSteps) * 100;

  const stepLabels = withKids
    ? ['Your Info', 'Visit Plan', 'Kids Ministry', 'Final Details']
    : ['Your Info', 'Visit Plan', 'Final Details'];

  useEffect(() => {
    if (!isOpen) { setForm(INITIAL_FORM); setStep(1); setStatus('idle'); setErrorMsg(''); setValidationError(''); }
  }, [isOpen]);

  const set = (field: keyof GuestFormData, value: string) =>
    setForm(prev => ({ ...prev, [field]: value }));

  const toggleArray = (field: 'accessibility' | 'interests', value: string) =>
    setForm(prev => {
      const arr = prev[field] as string[];
      return { ...prev, [field]: arr.includes(value) ? arr.filter(v => v !== value) : [...arr, value] };
    });

  const addChild = () => setForm(prev => ({
    ...prev,
    children: [...prev.children, { id: crypto.randomUUID(), name: '', age: '', grade: '', allergies: '', specialNeeds: '', interests: [] }],
  }));

  const removeChild = (id: string) => setForm(prev => ({ ...prev, children: prev.children.filter(c => c.id !== id) }));

  const updateChild = (id: string, field: keyof ChildInfo, value: string | string[]) =>
    setForm(prev => ({ ...prev, children: prev.children.map(c => c.id === id ? { ...c, [field]: value } : c) }));

  const toggleChildInterest = (childId: string, interest: string) => {
    const child = form.children.find(c => c.id === childId);
    if (!child) return;
    const updated = child.interests.includes(interest)
      ? child.interests.filter(i => i !== interest)
      : [...child.interests, interest];
    updateChild(childId, 'interests', updated);
  };

  const validate = (): string | null => {
    if (step === 1) {
      if (!form.firstName || !form.lastName || !form.email || !form.phone || !form.preferredContact || !form.gender)
        return 'Please fill in all required fields.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'Please enter a valid email address.';
    }
    if (step === 2) {
      if (!form.visitDate || !form.serviceTime || !form.isFirstTime || !form.partySize || !form.hasChildren)
        return 'Please fill in all required fields.';
    }
    if (step === 3 && withKids) {
      if (form.children.length === 0) return 'Please add at least one child.';
      for (const c of form.children) {
        if (!c.name || !c.age) return 'Please provide name and age for each child.';
      }
    }
    return null;
  };

  const next = () => {
    const err = validate();
    if (err) { setValidationError(err); return; }
    setValidationError('');
    setStep(prev => (prev === 2 && !withKids) ? 4 : prev + 1);
  };

  const back = () => {
    setValidationError('');
    setStep(prev => (prev === 4 && !withKids) ? 2 : prev - 1);
  };

  const submit = async () => {
    setStatus('loading');
    setErrorMsg('');
    try {
      const res = await fetch('/api/vip-guest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, churchSlug, locationId }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Submission failed.');
      }
      setStatus('success');
      setTimeout(() => { onClose(); }, 4500);
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
      setStatus('error');
    }
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Dialog.Root open={isOpen} onOpenChange={onClose}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <Dialog.Content
            className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl max-h-[90vh] overflow-hidden flex flex-col"
            aria-describedby="vip-modal-desc"
          >
            {/* ── Header ─────────────────────────────────────────────── */}
            <div className="bg-[#0f172a] px-6 pt-6 pb-5 rounded-t-3xl flex-shrink-0">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Star className="w-4 h-4 text-[#86efac]" />
                    <span className="text-[#86efac] text-xs font-semibold uppercase tracking-wider">VIP Guest Registration</span>
                  </div>
                  <Dialog.Title className="text-white text-xl font-bold">
                    {status === 'success' ? "You're on the list!" : stepLabels[displayStep - 1]}
                  </Dialog.Title>
                  <Dialog.Description id="vip-modal-desc" className="sr-only">
                    Multi-step VIP guest registration form for Honor Church
                  </Dialog.Description>
                </div>
                <Dialog.Close asChild>
                  <button className="text-white/50 hover:text-white transition-colors p-1 rounded-lg hover:bg-white/10 flex-shrink-0 ml-4">
                    <X className="w-5 h-5" />
                  </button>
                </Dialog.Close>
              </div>

              {/* Step pills */}
              {status !== 'success' && (
                <div className="flex items-center gap-2 mb-3">
                  {stepLabels.map((label, i) => (
                    <div key={label} className="flex items-center gap-2">
                      <div className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                        i + 1 === displayStep
                          ? 'bg-[#86efac] text-[#0f172a]'
                          : i + 1 < displayStep
                          ? 'bg-white/20 text-white'
                          : 'bg-white/10 text-white/40'
                      }`}>
                        {i + 1 < displayStep ? <Check className="w-3 h-3" /> : <span>{i + 1}</span>}
                        <span className="hidden sm:inline">{label}</span>
                      </div>
                      {i < stepLabels.length - 1 && <div className="w-4 h-px bg-white/20" />}
                    </div>
                  ))}
                </div>
              )}

              {/* Progress bar */}
              <div className="h-1.5 bg-white/20 rounded-full overflow-hidden">
                <motion.div
                  className="h-full bg-[#86efac] rounded-full"
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.4, ease: 'easeOut' }}
                />
              </div>
            </div>

            {/* ── Body ───────────────────────────────────────────────── */}
            <div className="flex-1 overflow-y-auto">
              <AnimatePresence mode="wait">
                <motion.div
                  key={status === 'success' ? 'success' : step}
                  initial={{ x: 40, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: -40, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="p-6 space-y-5"
                >

                  {/* ── SUCCESS STATE ───────────────────────────────── */}
                  {status === 'success' && (
                    <div className="text-center py-8">
                      <div className="relative inline-flex items-center justify-center mb-6">
                        <div className="absolute inset-0 rounded-full bg-[#86efac]/20 animate-ping" />
                        <div className="relative w-20 h-20 rounded-full bg-[#86efac] flex items-center justify-center">
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                          >
                            <Check className="w-10 h-10 text-[#0f172a]" strokeWidth={3} />
                          </motion.div>
                        </div>
                      </div>
                      <h3 className="text-2xl font-black text-[#0f172a] mb-2">
                        You're on the VIP list, {form.firstName}!
                      </h3>
                      <p className="text-[#4a4949] mb-6">
                        We'll see you <strong>{form.serviceTime}</strong> on <strong>{new Date(form.visitDate + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</strong>.
                      </p>
                      {form.children.length > 0 && (
                        <div className="bg-[#f8fafc] border border-[#d1dae6] rounded-2xl p-4 text-left mb-4">
                          <p className="text-xs font-semibold uppercase tracking-wider text-[#4a4949] mb-3">Kids Ministry Assignments</p>
                          <div className="space-y-2">
                            {form.children.map(child => (
                              <div key={child.id} className="flex items-center justify-between">
                                <span className="text-sm text-[#0f172a] font-medium">{child.name}</span>
                                <span className="inline-flex items-center bg-[#86efac] text-[#0f172a] rounded-full px-3 py-1 text-xs font-semibold">
                                  {getMinistry(child.age)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      <p className="text-sm text-[#4a4949]">Check your email for confirmation details. See you Sunday! 🎉</p>
                    </div>
                  )}

                  {/* ── STEP 1: Your Information ─────────────────────── */}
                  {status !== 'success' && step === 1 && (
                    <div className="space-y-4">
                      <p className="text-sm text-[#4a4949]">Let's start with the basics so we can personalize your experience.</p>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className={labelCls}>First Name <span className="text-red-500">*</span></label>
                          <input className={inputCls} type="text" placeholder="Jane" value={form.firstName}
                            onChange={e => set('firstName', e.target.value)} />
                        </div>
                        <div>
                          <label className={labelCls}>Last Name <span className="text-red-500">*</span></label>
                          <input className={inputCls} type="text" placeholder="Smith" value={form.lastName}
                            onChange={e => set('lastName', e.target.value)} />
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Email Address <span className="text-red-500">*</span></label>
                        <input className={inputCls} type="email" placeholder="jane@example.com" value={form.email}
                          onChange={e => set('email', e.target.value)} />
                      </div>
                      <div>
                        <label className={labelCls}>Phone Number <span className="text-red-500">*</span></label>
                        <input className={inputCls} type="tel" placeholder="(623) 555-0100" value={form.phone}
                          onChange={e => set('phone', formatPhone(e.target.value))} maxLength={14} />
                      </div>
                      <FieldSelect label="Preferred Contact Method" value={form.preferredContact}
                        onChange={v => set('preferredContact', v)}
                        options={['Email','Phone Call','Either is fine']} required />
                      <div className="grid grid-cols-2 gap-4">
                        <FieldSelect label="Gender" value={form.gender}
                          onChange={v => set('gender', v)} options={['Male','Female']} required />
                        <FieldSelect label="Marital Status" value={form.maritalStatus}
                          onChange={v => set('maritalStatus', v)}
                          options={['Married','Single','Divorced','Widowed']} />
                      </div>
                    </div>
                  )}

                  {/* ── STEP 2: Plan Your Visit ──────────────────────── */}
                  {status !== 'success' && step === 2 && (
                    <div className="space-y-4">
                      <p className="text-sm text-[#4a4949]">Tell us about your visit so we can prepare everything in advance.</p>
                      <div>
                        <label className={labelCls}>Visit Date <span className="text-red-500">*</span></label>
                        <input className={inputCls} type="date" min={today} value={form.visitDate}
                          onChange={e => set('visitDate', e.target.value)} />
                      </div>
                      <FieldSelect label="Service Time" value={form.serviceTime}
                        onChange={v => set('serviceTime', v)}
                        options={[
                          { value: '9:00 AM', label: 'Morning Service — 9:00 AM' },
                          { value: '11:00 AM', label: 'Main Service — 11:00 AM' },
                        ]} required />
                      <FieldSelect label="Is this your first time at Honor?" value={form.isFirstTime}
                        onChange={v => set('isFirstTime', v)}
                        options={[
                          { value: 'yes', label: 'Yes, first time!' },
                          { value: 'no', label: "No, I've visited before" },
                        ]} required />
                      <div>
                        <label className={labelCls}>Party Size <span className="text-red-500">*</span></label>
                        <input className={inputCls} type="number" min={1} max={20} value={form.partySize}
                          onChange={e => set('partySize', e.target.value)} />
                      </div>
                      <FieldSelect label="Will children be attending?" value={form.hasChildren}
                        onChange={v => set('hasChildren', v)}
                        options={[
                          { value: 'yes', label: "Yes — I want to plan their experience!" },
                          { value: 'no', label: 'No children attending' },
                        ]} required />
                    </div>
                  )}

                  {/* ── STEP 3: Kids Ministry ────────────────────────── */}
                  {status !== 'success' && step === 3 && withKids && (
                    <div className="space-y-5">
                      <p className="text-sm text-[#4a4949]">Our kids ministry team will be ready for each child when you arrive.</p>

                      <AnimatePresence>
                        {form.children.length === 0 && (
                          <motion.button
                            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                            onClick={addChild} type="button"
                            className="w-full border-2 border-dashed border-[#d1dae6] rounded-2xl p-8 flex flex-col items-center gap-3 text-[#4a4949] hover:border-[#0f172a] hover:text-[#0f172a] transition-colors"
                          >
                            <Baby className="w-8 h-8" />
                            <span className="font-medium">Add your first child</span>
                            <span className="text-xs">Tap to add child information</span>
                          </motion.button>
                        )}

                        {form.children.map((child, idx) => (
                          <motion.div
                            key={child.id}
                            layout
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.25 }}
                            className="bg-[#f8fafc] border border-[#d1dae6] rounded-2xl p-5 space-y-4"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[#0f172a] text-sm">Child {idx + 1}</span>
                              <div className="flex items-center gap-2">
                                {child.age && (
                                  <span className="inline-flex items-center bg-[#86efac] text-[#0f172a] rounded-full px-3 py-1 text-xs font-semibold">
                                    {getMinistry(child.age)}
                                  </span>
                                )}
                                <button onClick={() => removeChild(child.id)} type="button"
                                  className="p-1.5 rounded-lg text-[#4a4949] hover:text-red-500 hover:bg-red-50 transition-colors">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div>
                                <label className={labelCls}>Child's Name <span className="text-red-500">*</span></label>
                                <input className={inputCls} type="text" placeholder="First name" value={child.name}
                                  onChange={e => updateChild(child.id, 'name', e.target.value)} />
                              </div>
                              <div>
                                <label className={labelCls}>Age <span className="text-red-500">*</span></label>
                                <input className={inputCls} type="number" min={0} max={18} placeholder="0–18" value={child.age}
                                  onChange={e => updateChild(child.id, 'age', e.target.value)} />
                              </div>
                            </div>

                            <div>
                              <label className={labelCls}>Grade (Optional)</label>
                              <Select.Root value={child.grade} onValueChange={v => updateChild(child.id, 'grade', v)}>
                                <Select.Trigger className={`${inputCls} flex items-center justify-between cursor-pointer`}>
                                  <Select.Value placeholder="Select grade" />
                                  <Select.Icon><ChevronDown className="w-4 h-4 text-[#4a4949]" /></Select.Icon>
                                </Select.Trigger>
                                <Select.Portal>
                                  <Select.Content className={selectContentCls} position="popper" sideOffset={4}>
                                    <Select.Viewport className="p-1">
                                      {GRADES.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                                    </Select.Viewport>
                                  </Select.Content>
                                </Select.Portal>
                              </Select.Root>
                            </div>

                            <div>
                              <label className={labelCls}>Allergies (Optional)</label>
                              <textarea className={`${inputCls} resize-none h-16`} placeholder="List any food or environmental allergies..."
                                value={child.allergies} onChange={e => updateChild(child.id, 'allergies', e.target.value)} />
                            </div>

                            <div>
                              <label className={labelCls}>Special Needs / Accommodations (Optional)</label>
                              <textarea className={`${inputCls} resize-none h-16`} placeholder="Any special needs or accommodations we should know about..."
                                value={child.specialNeeds} onChange={e => updateChild(child.id, 'specialNeeds', e.target.value)} />
                            </div>

                            <div>
                              <label className={labelCls}>Interests (Optional)</label>
                              <div className="flex flex-wrap gap-2">
                                {INTERESTS.map(interest => (
                                  <button key={interest} type="button"
                                    onClick={() => toggleChildInterest(child.id, interest)}
                                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                                      child.interests.includes(interest)
                                        ? 'bg-[#0f172a] text-white border-[#0f172a]'
                                        : 'bg-white text-[#4a4949] border-[#d1dae6] hover:border-[#0f172a]'
                                    }`}>
                                    {interest}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        ))}
                      </AnimatePresence>

                      {form.children.length > 0 && (
                        <button onClick={addChild} type="button"
                          className="w-full border-2 border-dashed border-[#d1dae6] rounded-2xl py-4 flex items-center justify-center gap-2 text-[#4a4949] hover:border-[#0f172a] hover:text-[#0f172a] transition-colors text-sm font-medium">
                          <Plus className="w-4 h-4" />
                          Add Another Child
                        </button>
                      )}

                      <FieldSelect label="Is this their first time at Honor Kids?" value={form.kidsFirstTime}
                        onChange={v => set('kidsFirstTime', v)}
                        options={[
                          { value: 'yes', label: 'Yes, first time!' },
                          { value: 'no', label: "No, they've been here before" },
                        ]} />

                      <div>
                        <label className={labelCls}>Special Requests for Kids Ministry (Optional)</label>
                        <textarea className={`${inputCls} resize-none h-20`}
                          placeholder="Any special requests or things our team should know..."
                          value={form.kidsSpecialRequests}
                          onChange={e => set('kidsSpecialRequests', e.target.value)} />
                      </div>
                    </div>
                  )}

                  {/* ── STEP 4: Final Details ────────────────────────── */}
                  {status !== 'success' && step === 4 && (
                    <div className="space-y-5">
                      <p className="text-sm text-[#4a4949]">Almost done! A few optional questions to help us serve you better.</p>

                      <FieldSelect label="How did you hear about us?" value={form.heardAboutUs}
                        onChange={v => set('heardAboutUs', v)} options={HEARD_ABOUT_US} />

                      <div>
                        <label className={labelCls}>Accessibility Needs (select all that apply)</label>
                        <div className="grid grid-cols-2 gap-2">
                          {ACCESSIBILITY_OPTIONS.map(opt => (
                            <label key={opt} className="flex items-center gap-3 p-3 rounded-xl border border-[#d1dae6] cursor-pointer hover:border-[#0f172a] transition-colors">
                              <Checkbox.Root
                                checked={form.accessibility.includes(opt)}
                                onCheckedChange={() => toggleArray('accessibility', opt)}
                                className="w-5 h-5 rounded border-2 border-[#d1dae6] data-[state=checked]:bg-[#0f172a] data-[state=checked]:border-[#0f172a] flex items-center justify-center flex-shrink-0"
                              >
                                <Checkbox.Indicator>
                                  <Check className="w-3 h-3 text-white" />
                                </Checkbox.Indicator>
                              </Checkbox.Root>
                              <span className="text-sm text-[#0f172a]">{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className={labelCls}>Prayer Request (Optional)</label>
                        <textarea className={`${inputCls} resize-none h-24`}
                          placeholder="Share anything you'd like our pastoral care team to pray about..."
                          value={form.prayerRequest}
                          onChange={e => set('prayerRequest', e.target.value)} />
                      </div>

                      <div>
                        <label className={labelCls}>Questions for Our Team (Optional)</label>
                        <textarea className={`${inputCls} resize-none h-20`}
                          placeholder="Any questions before you arrive?"
                          value={form.questions}
                          onChange={e => set('questions', e.target.value)} />
                      </div>
                    </div>
                  )}

                  {/* ── Validation Error ─────────────────────────────── */}
                  {validationError && (
                    <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4">
                      <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                      <p className="text-red-700 text-sm">{validationError}</p>
                    </div>
                  )}

                  {/* ── Submission Error ─────────────────────────────── */}
                  {status === 'error' && errorMsg && (
                    <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4">
                      <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-red-700 text-sm font-medium">Registration failed</p>
                        <p className="text-red-600 text-sm mt-0.5">{errorMsg}</p>
                      </div>
                    </div>
                  )}

                </motion.div>
              </AnimatePresence>
            </div>

            {/* ── Footer ─────────────────────────────────────────────── */}
            {status !== 'success' && (
              <div className="flex items-center justify-between p-6 border-t border-[#d1dae6] bg-white flex-shrink-0 rounded-b-3xl">
                <button
                  onClick={step === 1 ? onClose : back}
                  type="button"
                  className="border border-[#d1dae6] text-[#0f172a] rounded-full px-7 py-3 font-semibold text-sm hover:border-[#0f172a] transition-colors"
                >
                  {step === 1 ? 'Cancel' : 'Back'}
                </button>

                {step < 4 ? (
                  <button onClick={next} type="button"
                    className="bg-[#0f172a] text-white rounded-full px-8 py-3 font-semibold text-sm hover:bg-[#273c6c] transition-colors">
                    Continue
                  </button>
                ) : (
                  <button
                    onClick={submit}
                    disabled={status === 'loading'}
                    type="button"
                    className="bg-[#86efac] text-[#0f172a] rounded-full px-8 py-3 font-bold text-sm hover:bg-[#9ef2bd] transition-colors disabled:opacity-60 flex items-center gap-2"
                  >
                    {status === 'loading' ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Preparing your experience...</>
                    ) : (
                      <>Register as VIP Guest <Star className="w-4 h-4" /></>
                    )}
                  </button>
                )}
              </div>
            )}

          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
