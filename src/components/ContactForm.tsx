import { useState } from 'react';

export default function ContactForm() {
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('submitting');
    // TODO: Wire to Supabase Edge Function → GoHighLevel
    // For now, simulate a successful submission
    await new Promise((res) => setTimeout(res, 1000));
    setStatus('success');
  };

  if (status === 'success') {
    return (
      <div className="text-center py-12">
        <div className="text-4xl mb-4">✓</div>
        <h4 className="text-xl font-bold text-[#0F172B] mb-2">Message Sent!</h4>
        <p className="text-[#45556C]">We'll get back to you within 24 hours.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-sm font-medium text-[#0F172B] mb-1">
            Full Name <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="fullName"
            required
            placeholder="John Doe"
            value={formData.fullName}
            onChange={handleChange}
            className="w-full border border-[#D1DAE6] rounded-lg px-4 py-3 text-sm text-[#0F172B] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#155DFC] focus:border-transparent"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-[#0F172B] mb-1">
            Email Address <span className="text-red-500">*</span>
          </label>
          <input
            type="email"
            name="email"
            required
            placeholder="john@example.com"
            value={formData.email}
            onChange={handleChange}
            className="w-full border border-[#D1DAE6] rounded-lg px-4 py-3 text-sm text-[#0F172B] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#155DFC] focus:border-transparent"
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium text-[#0F172B] mb-1">
          Phone Number
        </label>
        <input
          type="tel"
          name="phone"
          placeholder="(623) 555-1234"
          value={formData.phone}
          onChange={handleChange}
          className="w-full border border-[#D1DAE6] rounded-lg px-4 py-3 text-sm text-[#0F172B] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#155DFC] focus:border-transparent"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-[#0F172B] mb-1">
          Subject <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          name="subject"
          required
          placeholder="How can we help?"
          value={formData.subject}
          onChange={handleChange}
          className="w-full border border-[#D1DAE6] rounded-lg px-4 py-3 text-sm text-[#0F172B] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#155DFC] focus:border-transparent"
        />
      </div>
      <div>
        <label className="block text-sm font-medium text-[#0F172B] mb-1">
          Message <span className="text-red-500">*</span>
        </label>
        <textarea
          name="message"
          required
          rows={4}
          placeholder="Tell us more..."
          value={formData.message}
          onChange={handleChange}
          className="w-full border border-[#D1DAE6] rounded-lg px-4 py-3 text-sm text-[#0F172B] placeholder-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#155DFC] focus:border-transparent resize-none"
        />
      </div>
      <button
        type="submit"
        disabled={status === 'submitting'}
        className="w-full bg-[#0F172A] text-white font-medium text-sm py-3 rounded-lg hover:bg-[#1A2332] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {status === 'submitting' ? 'Sending...' : 'Send Message'}
      </button>
    </form>
  );
}
